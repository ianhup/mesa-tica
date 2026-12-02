// Story A1: browse the menu and see if the restaurant is open (plan Test Plan).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb } from './helpers.js';
import { formatColones } from '../public/js/format.js';

const CODES = ['M1', 'M2', 'M3', 'M4', 'S1', 'S2', 'S3', 'S4', 'T1', 'D1', 'D2', 'D3'];
const DISH_KEYS = [
  'code', 'name', 'description', 'price', 'available', 'soldOut',
  'ingredients', 'tags', 'containsNuts', 'stock', 'endDate', 'photo',
].sort();

// Costa Rica is UTC-6 all year.
const AT_0959 = '2026-11-30T15:59:00Z'; // Monday 09:59
const AT_1000 = '2026-11-30T16:00:00Z'; // Monday 10:00
const AT_2059 = '2026-12-01T02:59:00Z'; // Monday 20:59
const AT_2100 = '2026-12-01T03:00:00Z'; // Monday 21:00

const EXPECTED = {
  [AT_0959]: { open: false, closesAt: null, nextOpening: { day: 'today', time: '10:00', at: '2026-11-30T16:00:00.000Z' } },
  [AT_1000]: { open: true, closesAt: '21:00', nextOpening: null },
  [AT_2059]: { open: true, closesAt: '21:00', nextOpening: null },
  [AT_2100]: { open: false, closesAt: null, nextOpening: { day: 'tomorrow', time: '10:00', at: '2026-12-01T16:00:00.000Z' } },
};

const dataDir = makeDataDir();
runSetup(dataDir);
const servers = [];

async function serve(now, env) {
  const s = await startServer({ dataDir, now, env });
  servers.push(s);
  return s;
}
const getMenu = async (s) => {
  const res = await fetch(s.baseUrl + '/api/menu');
  assert.equal(res.status, 200);
  return res.json();
};
const status = ({ open, closesAt, nextOpening }) => ({ open, closesAt, nextOpening });

let openServer;
before(async () => {
  openServer = await serve('2026-11-30T17:30:00Z');
});
after(() => Promise.all(servers.map((s) => s.close())));

test('FR-A1-01 GET /api/menu returns the 12 dishes in menu order in the contract shape', async () => {
  const menu = await getMenu(openServer);
  assert.deepStrictEqual(menu.restaurant, { name: 'Mesa Tica' });
  assert.deepStrictEqual(menu.dishes.map((d) => d.code), CODES);
  for (const d of menu.dishes) assert.deepStrictEqual(Object.keys(d).sort(), DISH_KEYS, d.code);
  assert.deepStrictEqual(menu.dishes[0], {
    code: 'M1', name: 'Chicken casado',
    description: 'Rice, beans, chicken, salad and plantain.',
    price: 4500, available: true, soldOut: false,
    ingredients: ['rice', 'beans', 'chicken', 'salad', 'plantain'],
    tags: ['gluten free', 'nut free'], containsNuts: false,
    stock: 40, endDate: null, photo: null,
  });
});

test('FR-A1-02 formatColones gives whole colones with comma groups', () => {
  assert.equal(formatColones(4500), '₡4,500');
  assert.equal(formatColones(1000), '₡1,000');
  assert.equal(formatColones(999999), '₡999,999');
  assert.equal(formatColones(500), '₡500');
});

test('FR-A1-02 the API price is the whole seed price with nothing added', async () => {
  const prices = Object.fromEntries((await getMenu(openServer)).dishes.map((d) => [d.code, d.price]));
  assert.deepStrictEqual(prices, {
    M1: 4500, M2: 4000, M3: 5000, M4: 5500, S1: 1500, S2: 1400,
    S3: 2500, S4: 1200, T1: 2200, D1: 1300, D2: 1000, D3: 1500,
  });
});

test('FR-A1-03 FR-A1-05 a dish marked sold out or with stock 0 is listed with soldOut: true', async () => {
  let dishes = (await getMenu(openServer)).dishes;
  const m3 = dishes.find((d) => d.code === 'M3');
  assert.equal(m3.available, false);
  assert.equal(m3.soldOut, true);
  assert.equal(dishes.filter((d) => d.soldOut).length, 1, 'only M3 is sold out in the seed');

  const db = openDb(dataDir);
  try {
    db.prepare("UPDATE Dish SET stock = 0 WHERE code = 'M1'").run();
    dishes = (await getMenu(openServer)).dishes;
    const m1 = dishes.find((d) => d.code === 'M1');
    assert.equal(m1.available, true);
    assert.equal(m1.stock, 0);
    assert.equal(m1.soldOut, true);
  } finally {
    db.prepare("UPDATE Dish SET stock = 40 WHERE code = 'M1'").run();
    db.close();
  }
});

test('FR-A1-06 FR-A1-08 open from 10:00 inclusive to 21:00 exclusive, Costa Rica time', async () => {
  for (const [now, want] of Object.entries(EXPECTED)) {
    assert.deepStrictEqual(status(await getMenu(await serve(now))), want, now);
  }
});

test('FR-A1-09 next opening is today, tomorrow, or a weekday name', async () => {
  assert.deepStrictEqual(status(await getMenu(await serve(AT_0959))).nextOpening.day, 'today');
  const s = await serve(AT_2100);
  assert.deepStrictEqual(status(await getMenu(s)).nextOpening.day, 'tomorrow');

  const db = openDb(dataDir);
  const hours = db.prepare('SELECT weeklyHours FROM Restaurant').get().weeklyHours;
  try {
    const noTuesday = JSON.parse(hours).filter((h) => h.day !== 'Tuesday');
    db.prepare('UPDATE Restaurant SET weeklyHours = ?').run(JSON.stringify(noTuesday));
    assert.deepStrictEqual((await getMenu(s)).nextOpening, {
      day: 'Wednesday', time: '10:00', at: '2026-12-02T16:00:00.000Z',
    });
  } finally {
    db.prepare('UPDATE Restaurant SET weeklyHours = ?').run(hours);
    db.close();
  }
});

test('FR-A1-07 the same answers with the server started under TZ=Asia/Tokyo', async () => {
  for (const [now, want] of Object.entries(EXPECTED)) {
    assert.deepStrictEqual(status(await getMenu(await serve(now, { TZ: 'Asia/Tokyo' }))), want, now);
  }
});

test('FR-A1-10 the closed menu still returns every dish', async () => {
  const menu = await getMenu(await serve(AT_2100));
  assert.equal(menu.open, false);
  assert.deepStrictEqual(menu.dishes.map((d) => d.code), CODES);
});
