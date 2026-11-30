import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb as openTestDb } from './helpers.js';
import { openDb, migrate } from '../src/db.js';

const TAGS = new Set(['vegan', 'vegetarian', 'gluten free', 'spicy', 'nut free']);

function freshDb() {
  const db = openDb(makeDataDir());
  migrate(db);
  return db;
}

const insertDish = (db, code, tags, containsNuts) =>
  db
    .prepare(
      `INSERT INTO Dish (code, name, description, price, available, ingredients, tags, containsNuts, stock)
       VALUES (?, 'Test dish', 'A dish.', 1000, 1, '[]', ?, ?, 5)`,
    )
    .run(code, JSON.stringify(tags), containsNuts);

test('FR-A4-09 the DB refuses a dish with containsNuts = 1 and a "nut free" tag', () => {
  const db = freshDb();
  try {
    assert.throws(() => insertDish(db, 'X1', ['vegan', 'nut free'], 1), /CHECK constraint failed/);
    insertDish(db, 'X2', ['vegan'], 1);
    assert.throws(
      () => db.prepare(`UPDATE Dish SET tags = '["nut free"]' WHERE code = 'X2'`).run(),
      /CHECK constraint failed/,
    );
    insertDish(db, 'X3', ['nut free'], 0);
    assert.throws(
      () => db.prepare(`UPDATE Dish SET containsNuts = 1 WHERE code = 'X3'`).run(),
      /CHECK constraint failed/,
    );
  } finally {
    db.close();
  }
});

test('FR-A4-03 every seed dish has tags only from vegan, vegetarian, gluten free, spicy, nut free', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openTestDb(dataDir);
  try {
    const rows = db.prepare('SELECT code, tags FROM Dish').all();
    assert.equal(rows.length, 12);
    for (const { code, tags } of rows) {
      for (const tag of JSON.parse(tags)) assert.ok(TAGS.has(tag), `${code} has tag ${tag}`);
    }
  } finally {
    db.close();
  }
});
