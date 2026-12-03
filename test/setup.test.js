import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb, startServer, placeOrder } from './helpers.js';
import { RestaurantStore } from '../src/data/restaurant-store.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const RESTAURANT = {
  id: 1,
  name: 'Mesa Tica',
  timeZone: 'America/Costa_Rica',
  weeklyHours: DAYS.map((day) => ({ day, opens: '10:00', closes: '21:00' })),
  collectionInstructions:
    'Collect at the Mesa Tica pickup counter. Show your order number and pay at collection.',
  contact: 'demo-contact@example.invalid (Demo contact, not monitored)',
};

const dish = (code, name, description, price, available, ingredients, tags, containsNuts, stock, endDate = null) => ({
  code, name, description, price, available, ingredients, tags, containsNuts, stock, endDate, version: 1,
});

// data-model.md, Seed data, in rowid order.
const MENU = [
  dish('M1', 'Chicken casado', 'Rice, beans, chicken, salad and plantain.', 4500, true, ['rice', 'beans', 'chicken', 'salad', 'plantain'], ['gluten free', 'nut free'], false, 40),
  dish('M2', 'Vegetarian casado', 'Rice, beans, vegetables, salad and plantain.', 4000, true, ['rice', 'beans', 'vegetables', 'salad', 'plantain'], ['vegetarian', 'gluten free', 'nut free'], false, 30),
  dish('M3', 'Fish casado', 'Rice, beans, fish and salad.', 5000, false, ['rice', 'beans', 'fish', 'salad'], ['gluten free', 'nut free'], false, 20),
  dish('M4', 'Cordon bleu', 'Breaded fillet filled with ham and cheese, with fries.', 5500, true, ['chicken', 'ham', 'cheese', 'breadcrumbs', 'potato'], ['nut free'], false, 15),
  dish('S1', 'Beef empanada', 'Corn pastry filled with seasoned beef.', 1500, true, ['corn dough', 'beef', 'onion', 'chili'], ['gluten free', 'spicy', 'nut free'], false, 3),
  dish('S2', 'Cheese empanada', 'Corn pastry filled with cheese.', 1400, true, ['corn dough', 'cheese'], ['vegetarian', 'gluten free', 'nut free'], false, 25),
  dish('S3', 'Garden salad', 'Lettuce, tomato and cucumber.', 2500, true, ['lettuce', 'tomato', 'cucumber', 'lime'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], false, 20),
  dish('S4', 'Plantain side', 'Sweet fried plantain.', 1200, true, ['ripe plantain', 'oil'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], false, 30),
  dish('T1', 'Tres leches', 'Sponge cake soaked in three milks.', 2200, true, ['flour', 'eggs', 'milk', 'cream', 'sugar'], ['vegetarian', 'nut free'], false, 12),
  dish('D1', 'Horchata', 'Rice drink, 350 mL.', 1300, true, ['rice', 'milk', 'cinnamon', 'almonds'], ['vegetarian', 'gluten free'], true, 30),
  dish('D2', 'Iced tea', 'Unsweetened tea, 350 mL.', 1000, true, ['black tea', 'water', 'lime'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], false, 50),
  dish('D3', 'Piña natural', 'Fresh pineapple drink, 350 mL.', 1500, true, ['piña', 'water'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], false, 20, '2026-12-31'),
];

test('setup migrates to version 3 and seeds the restaurant and the 12 dishes', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
    const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map((t) => t.name);
    for (const t of ['Employee', 'Session', 'RefusedSignIn', 'StatusChange', 'ProblemNote', 'DishChange']) {
      assert.ok(tables.includes(t), `table ${t} exists`);
    }
    const store = new RestaurantStore(db);
    assert.deepStrictEqual(store.readRestaurant(), RESTAURANT);
    assert.deepStrictEqual(store.readMenu(), MENU);
    assert.deepStrictEqual(db.prepare('SELECT DISTINCT version FROM Dish').all().map((r) => r.version), [1]);
  } finally {
    db.close();
  }
});

test('setup run a second time changes nothing', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  let db = openDb(dataDir);
  db.prepare("UPDATE Dish SET price = 9999 WHERE code = 'M1'").run();
  db.close();

  runSetup(dataDir);
  db = openDb(dataDir);
  try {
    const store = new RestaurantStore(db);
    const menu = store.readMenu();
    assert.equal(menu.length, 12);
    assert.equal(menu[0].price, 9999);
    assert.deepStrictEqual(store.readRestaurant(), RESTAURANT);
    assert.equal(db.prepare('SELECT count(*) AS n FROM Restaurant').get().n, 1);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
    assert.deepStrictEqual(menu.map((d) => d.version), Array(12).fill(1));
  } finally {
    db.close();
  }
});

// Puts a set-up file back at migration step 2: no DishChange, no Dish.version.
function backToStep2(dataDir) {
  const db = openDb(dataDir);
  db.exec('DROP TABLE IF EXISTS DishChange; PRAGMA user_version = 2;');
  if (db.prepare("SELECT 1 FROM pragma_table_info('Dish') WHERE name = 'version'").get()) db.exec('ALTER TABLE Dish DROP COLUMN version');
  db.close();
}

test('migration step 3 keeps a step-2 file\'s orders and dishes', async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  backToStep2(dataDir);
  const server = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
  let order;
  try {
    order = await placeOrder(server, [{ dishCode: 'M1', quantity: 2 }]);
  } finally {
    await server.close();
  }
  let db = openDb(dataDir);
  const rows = (sql) => db.prepare(sql).all().map((r) => ({ ...r }));
  const before = { orders: rows('SELECT * FROM "Order"'), lines: rows('SELECT * FROM OrderLine'), dishes: rows('SELECT * FROM Dish ORDER BY rowid') };
  db.close();
  runSetup(dataDir);
  db = openDb(dataDir);
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
    assert.equal(before.orders[0].number, order.number);
    assert.equal(before.dishes[0].stock, 38);
    assert.deepStrictEqual(rows('SELECT * FROM "Order"'), before.orders);
    assert.deepStrictEqual(rows('SELECT * FROM OrderLine'), before.lines);
    assert.deepStrictEqual(rows('SELECT * FROM Dish ORDER BY rowid'), before.dishes.map((d) => ({ ...d, version: 1 })));
  } finally {
    db.close();
  }
});
