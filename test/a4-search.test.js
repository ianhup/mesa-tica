import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb as openTestDb } from './helpers.js';
import { openDb, migrate } from '../src/db.js';
import { normalize, FILTER_TAGS, filterMenu } from '../public/js/menu-filter.js';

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

// --- Story A4: menu-filter.js against the seed menu from GET /api/menu (research R11) ---

let server;
let DISHES;
before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
  DISHES = (await (await fetch(server.baseUrl + '/api/menu')).json()).dishes;
});
after(() => server?.close());

const codes = (query, tags = []) => filterMenu(DISHES, query, tags).map((d) => d.code);

test('FR-A4-01 FR-A4-02 SC-004 "chicken" gives exactly M1 and M4, ignoring case, outer spaces, and as a part word', () => {
  for (const q of ['chicken', 'CHICKEN', 'Chicken', '  chicken ', 'chick']) {
    assert.deepStrictEqual(codes(q), ['M1', 'M4'], JSON.stringify(q));
  }
});

test('FR-A4-02 accents are ignored: "pina" and "PIÑA" give D3', () => {
  assert.equal(normalize(' PIÑA '), 'pina');
  assert.deepStrictEqual(codes('pina'), ['D3']);
  assert.deepStrictEqual(codes('PIÑA'), ['D3']);
});

test('FR-A4-04 SC-005 for all 32 subsets of the five tags, a dish shows only if it has every picked tag', () => {
  for (let mask = 0; mask < 32; mask++) {
    const picked = FILTER_TAGS.filter((_, i) => mask & (1 << i));
    const shown = new Set(codes('', picked));
    for (const d of DISHES) {
      const hasAll = picked.every((t) => d.tags.includes(t));
      assert.equal(shown.has(d.code), hasAll, `${d.code} with ${JSON.stringify(picked)}`);
    }
  }
});

test('FR-A4-05 "casado" with vegetarian gives only M2', () => {
  assert.deepStrictEqual(codes('casado', ['vegetarian']), ['M2']);
});

test('FR-A4-06 a search with no match gives an empty list', () => {
  assert.deepStrictEqual(codes('pizza'), []);
});

test('FR-A4-07 "fish" still gives M3, sold out', () => {
  const found = filterMenu(DISHES, 'fish', []);
  assert.deepStrictEqual(found.map((d) => d.code), ['M3']);
  assert.equal(found[0].soldOut, true);
});

test('FR-A4-08 FILTER_TAGS is the five tags of FR-A4-03 and holds no "contains nuts"', () => {
  assert.deepStrictEqual(FILTER_TAGS, ['vegan', 'vegetarian', 'gluten free', 'spicy', 'nut free']);
  assert.ok(!FILTER_TAGS.some((t) => normalize(t).includes('nuts')));
});

test('FR-A4-01 an empty search with no tags gives every dish', () => {
  assert.equal(DISHES.length, 12);
  assert.deepStrictEqual(codes(''), DISHES.map((d) => d.code));
  assert.deepStrictEqual(codes('   '), DISHES.map((d) => d.code));
});
