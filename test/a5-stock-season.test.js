import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir } from './helpers.js';
import { openDb, migrate } from '../src/db.js';

function freshDbWithDish() {
  const db = openDb(makeDataDir());
  migrate(db);
  db.prepare(
    `INSERT INTO Dish (code, name, description, price, available, ingredients, tags, containsNuts, stock)
     VALUES ('X1', 'Test dish', 'A dish.', 1000, 1, '[]', '[]', 0, 5)`,
  ).run();
  return db;
}

test('FR-A5-01 every Dish has a stock count and stock = -1 is refused', () => {
  const db = freshDbWithDish();
  try {
    const stock = db.prepare('PRAGMA table_info(Dish)').all().find((c) => c.name === 'stock');
    assert.ok(stock, 'Dish has a stock column');
    assert.equal(stock.notnull, 1);
    assert.throws(
      () =>
        db.prepare(
          `INSERT INTO Dish (code, name, description, price, available, ingredients, tags, containsNuts)
           VALUES ('X2', 'No stock', 'A dish.', 1000, 1, '[]', '[]', 0)`,
        ).run(),
      /NOT NULL constraint failed/,
    );
    assert.throws(
      () => db.prepare(`UPDATE Dish SET stock = -1 WHERE code = 'X1'`).run(),
      /CHECK constraint failed/,
    );
    db.prepare(`UPDATE Dish SET stock = 0 WHERE code = 'X1'`).run();
    assert.equal(db.prepare(`SELECT stock FROM Dish WHERE code = 'X1'`).get().stock, 0);
  } finally {
    db.close();
  }
});

test("FR-A5-06 a Dish accepts endDate NULL and '2026-11-30'", () => {
  const db = freshDbWithDish();
  try {
    const read = () => db.prepare(`SELECT endDate FROM Dish WHERE code = 'X1'`).get().endDate;
    assert.equal(read(), null);
    db.prepare(`UPDATE Dish SET endDate = '2026-11-30' WHERE code = 'X1'`).run();
    assert.equal(read(), '2026-11-30');
    db.prepare(`UPDATE Dish SET endDate = NULL WHERE code = 'X1'`).run();
    assert.equal(read(), null);
  } finally {
    db.close();
  }
});
