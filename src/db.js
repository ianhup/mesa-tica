// One SQLite file and its migrations (research R5, R6).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDb(dataDir = process.env.DATA_DIR || './data') {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'mesa.sqlite'));
  // busy_timeout first, so the journal_mode switch waits for another process instead of failing.
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return db;
}

// openDb for the staff commands, which never make a database (contracts/staff-commands.md).
// An empty file counts as none: SQLite would treat it as a new database. Nothing may be
// created before this check.
export function openStaffDb() {
  const set = process.env.DATA_DIR;
  const dataDir = set || './data';
  const file = path.resolve(dataDir, 'mesa.sqlite');
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size === 0) {
    console.error(`No database at ${file}${set ? '' : ' (DATA_DIR is not set)'}. Nothing changed.`);
    process.exit(1);
  }
  if (!set) console.error(`DATA_DIR is not set; using ${file}.`);
  return openDb(dataDir);
}

// Each step runs once, in its own transaction, above PRAGMA user_version.
// Later features append steps; never edit a step that has shipped.
const MIGRATIONS = [
  `
  CREATE TABLE Restaurant (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    timeZone TEXT NOT NULL,
    weeklyHours TEXT NOT NULL,
    collectionInstructions TEXT NOT NULL,
    contact TEXT NOT NULL
  ) STRICT;

  CREATE TABLE Dish (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price > 0),
    available INTEGER NOT NULL CHECK (available IN (0, 1)),
    ingredients TEXT NOT NULL DEFAULT '[]',
    tags TEXT NOT NULL DEFAULT '[]',
    containsNuts INTEGER NOT NULL DEFAULT 0 CHECK (containsNuts IN (0, 1)),
    stock INTEGER NOT NULL CHECK (stock >= 0),
    endDate TEXT,
    CHECK (NOT (containsNuts = 1 AND tags LIKE '%"nut free"%'))
  ) STRICT;

  CREATE TABLE "Order" (
    number INTEGER PRIMARY KEY AUTOINCREMENT,
    submissionId TEXT NOT NULL UNIQUE,
    trackingToken TEXT NOT NULL UNIQUE,
    submittedAt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Received'
      CHECK (status IN ('Received', 'Preparing', 'Ready', 'Collected', 'Cancelled')),
    version INTEGER NOT NULL DEFAULT 1,
    total INTEGER NOT NULL,
    cancellationReason TEXT,
    customerConfirmedAt TEXT
  ) STRICT;

  CREATE TABLE OrderLine (
    id INTEGER PRIMARY KEY,
    orderNumber INTEGER NOT NULL REFERENCES "Order"(number),
    dishName TEXT NOT NULL,
    price INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99)
  ) STRICT;
  `,
  // 002 step 2: staff accounts, sessions, refused sign-ins, status history, problem notes.
  `
  CREATE TABLE Employee (
    username TEXT PRIMARY KEY CHECK (username <> '' AND username NOT GLOB '*[^a-z]*'),
    displayName TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    onStaff INTEGER NOT NULL DEFAULT 1 CHECK (onStaff IN (0, 1))
  ) STRICT;

  CREATE TABLE Session (
    id TEXT PRIMARY KEY,
    employeeId TEXT NOT NULL REFERENCES Employee(username),
    startedAt TEXT NOT NULL,
    endsAt TEXT NOT NULL
  ) STRICT;

  CREATE TABLE RefusedSignIn (
    address TEXT NOT NULL,
    at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX RefusedSignInByAddress ON RefusedSignIn (address, at);

  CREATE TABLE StatusChange (
    id INTEGER PRIMARY KEY,
    orderNumber INTEGER NOT NULL REFERENCES "Order"(number),
    fromStatus TEXT NOT NULL
      CHECK (fromStatus IN ('Received', 'Preparing', 'Ready', 'Collected', 'Cancelled')),
    toStatus TEXT NOT NULL
      CHECK (toStatus IN ('Received', 'Preparing', 'Ready', 'Collected', 'Cancelled')),
    employeeId TEXT NOT NULL REFERENCES Employee(username),
    changedAt TEXT NOT NULL,
    reason TEXT,
    CHECK ((toStatus = 'Cancelled') = (reason IS NOT NULL))
  ) STRICT;

  CREATE TABLE ProblemNote (
    id INTEGER PRIMARY KEY,
    orderNumber INTEGER NOT NULL UNIQUE REFERENCES "Order"(number),
    text TEXT NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 200),
    sentAt TEXT NOT NULL,
    handled INTEGER NOT NULL DEFAULT 0 CHECK (handled IN (0, 1)),
    handledBy TEXT REFERENCES Employee(username),
    handledAt TEXT,
    CHECK ((handled = 0 AND handledBy IS NULL AND handledAt IS NULL)
        OR (handled = 1 AND handledBy IS NOT NULL AND handledAt IS NOT NULL))
  ) STRICT;
  `,
  // 004 step 3: the dish version and its history (004 data-model.md).
  `
  ALTER TABLE Dish ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

  CREATE TABLE DishChange (
    id         INTEGER PRIMARY KEY,
    dishCode   TEXT NOT NULL REFERENCES Dish(code),
    field      TEXT NOT NULL CHECK (field IN ('added', 'name', 'description', 'ingredients', 'price',
                                              'tags', 'containsNuts', 'available', 'stock', 'endDate')),
    oldValue   TEXT,
    newValue   TEXT,
    employeeId TEXT NOT NULL REFERENCES Employee(username),
    changedAt  TEXT NOT NULL,
    version    INTEGER NOT NULL,
    UNIQUE (dishCode, version, field)
  );
  `,
  // 004 step 4: dish photos, and 'photo' in the DishChange CHECK (004 data-model.md "Migration
  // step 4"). SQLite can't change a CHECK in place, so DishChange is rebuilt with every id kept.
  `
  CREATE TABLE DishPhoto (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    type  TEXT NOT NULL CHECK (type IN ('image/jpeg', 'image/png', 'image/webp')),
    bytes BLOB NOT NULL CHECK (length(bytes) BETWEEN 1 AND 1048576)
  );

  ALTER TABLE Dish ADD COLUMN photoId INTEGER REFERENCES DishPhoto(id);

  CREATE TABLE DishChange_new (
    id         INTEGER PRIMARY KEY,
    dishCode   TEXT NOT NULL REFERENCES Dish(code),
    field      TEXT NOT NULL CHECK (field IN ('added', 'name', 'description', 'ingredients', 'price',
                                              'tags', 'containsNuts', 'available', 'stock', 'endDate',
                                              'photo')),
    oldValue   TEXT,
    newValue   TEXT,
    employeeId TEXT NOT NULL REFERENCES Employee(username),
    changedAt  TEXT NOT NULL,
    version    INTEGER NOT NULL,
    UNIQUE (dishCode, version, field)
  );
  INSERT INTO DishChange_new (id, dishCode, field, oldValue, newValue, employeeId, changedAt, version)
    SELECT id, dishCode, field, oldValue, newValue, employeeId, changedAt, version FROM DishChange;
  DROP TABLE DishChange;
  ALTER TABLE DishChange_new RENAME TO DishChange;
  `,
];

// to: the last step to run (all of them unless a test builds an older file).
export function migrate(db, to = MIGRATIONS.length) {
  const from = db.prepare('PRAGMA user_version').get().user_version;
  for (let step = from; step < to; step++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(MIGRATIONS[step]);
      db.exec(`PRAGMA user_version = ${step + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}
