// Story M5, history and conflicts (plan Test Plan, data-model.md "DishChange").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb } from './helpers.js';

// --- The DishChange table (data-model.md, Migration step 3) ---

const FIELDS = ['added', 'name', 'description', 'ingredients', 'price', 'tags', 'containsNuts', 'available', 'stock', 'endDate'];

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  const insert = db.prepare(
    `INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version)
     VALUES (?, ?, ?, ?, ?, '2026-11-29T17:10:00.000Z', ?)`,
  );
  return { db, add: (dishCode, field, version, employee = 'luis', oldValue = '1', newValue = '2') => insert.run(dishCode, field, oldValue, newValue, employee, version) };
}

test('DishChange refuses an unknown field and takes each of the ten allowed ones', () => {
  const { db, add } = schemaDb();
  try {
    assert.throws(() => add('M1', 'colour', 2), /CHECK constraint failed/);
    FIELDS.forEach((field, i) => add('M1', field, i + 2));
    assert.equal(db.prepare('SELECT count(*) AS n FROM DishChange').get().n, 10);
  } finally {
    db.close();
  }
});

test('DishChange refuses an unknown dish or employee', () => {
  const { db, add } = schemaDb();
  try {
    assert.throws(() => add('X9', 'price', 2), /FOREIGN KEY constraint failed/);
    assert.throws(() => add('M1', 'price', 2, 'nobody'), /FOREIGN KEY constraint failed/);
  } finally {
    db.close();
  }
});

test('FR-M5-08 DishChange refuses a second row for the same dish, version and field', () => {
  const { db, add } = schemaDb();
  try {
    add('M1', 'price', 2);
    assert.throws(() => add('M1', 'price', 2, 'elena'), /UNIQUE constraint failed/);
    add('M1', 'description', 2);
  } finally {
    db.close();
  }
});

test('FR-M5-02 an added row has no old or new value', () => {
  const { db, add } = schemaDb();
  try {
    add('M1', 'added', 1, 'luis', null, null);
    const row = db.prepare("SELECT oldValue, newValue FROM DishChange WHERE field = 'added'").get();
    assert.deepStrictEqual({ ...row }, { oldValue: null, newValue: null });
  } finally {
    db.close();
  }
});

test('Dish.version can\'t be NULL', () => {
  const { db } = schemaDb();
  try {
    assert.throws(() => db.prepare("UPDATE Dish SET version = NULL WHERE code = 'M1'").run(), /NOT NULL constraint failed/);
  } finally {
    db.close();
  }
});
