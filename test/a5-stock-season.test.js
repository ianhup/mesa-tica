import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb as openTestDb } from './helpers.js';
import { openDb, migrate } from '../src/db.js';
import { filterMenu } from '../public/js/menu-filter.js';
import { stockLabel } from '../public/js/format.js';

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

// --- Story A5: seasons through GET /api/menu, and the low-stock label ---

async function menuAt(dataDir, now) {
  const server = await startServer({ dataDir, now });
  try {
    return (await (await fetch(server.baseUrl + '/api/menu')).json()).dishes;
  } finally {
    await server.close();
  }
}

test('FR-A5-07 D3 ending 2026-11-30 shows through 30 Nov Costa Rica time and is gone, from search too, on 1 Dec', async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openTestDb(dataDir);
  db.prepare(`UPDATE Dish SET endDate = '2026-11-30' WHERE code = 'D3'`).run();
  db.close();
  for (const now of ['2026-11-30T16:00:00Z', '2026-12-01T05:59:00Z']) {
    const dishes = await menuAt(dataDir, now);
    assert.ok(dishes.some((d) => d.code === 'D3'), `D3 on the menu at ${now}`);
    assert.deepStrictEqual(filterMenu(dishes, 'pina', []).map((d) => d.code), ['D3'], now);
  }
  const dishes = await menuAt(dataDir, '2026-12-01T06:00:00Z');
  assert.ok(!dishes.some((d) => d.code === 'D3'), 'D3 gone on 1 Dec');
  assert.equal(dishes.length, 11);
  assert.deepStrictEqual(filterMenu(dishes, 'pina', []), []);
});

test('FR-A5-06 the seed D3 shows with endDate "2026-12-31"', async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const d3 = (await menuAt(dataDir, '2026-11-30T17:30:00Z')).find((d) => d.code === 'D3');
  assert.equal(d3?.endDate, '2026-12-31');
});

test('FR-A5-10 stockLabel gives "Only 1 left" to "Only 5 left" for 1 to 5, and nothing for 0 or 6 and above', () => {
  for (let n = 1; n <= 5; n++) assert.equal(stockLabel(n), `Only ${n} left`);
  for (const n of [0, 6, 7, 40, 999]) assert.equal(stockLabel(n), '', String(n));
});
