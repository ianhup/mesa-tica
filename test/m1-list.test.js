// Story M1, the list and access (plan Test Plan, contracts/menu-admin-api.md "GET /api/staff/menu").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, assertStaffOnly, setDish, readDish } from './helpers.js';

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica
const DISH_KEYS = ['code', 'name', 'description', 'ingredients', 'price', 'tags', 'containsNuts', 'available', 'stock', 'endDate', 'photo', 'version', 'soldOut', 'soldOutWhy', 'ended'];

// A fresh server at MOMENT and luis's cookie for one test.
async function admin(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookie = await signIn(server, 'luis');
    const list = async (c = cookie) => {
      const res = await staffFetch(server, '/api/staff/menu', { cookie: c });
      assert.equal(res.status, 200);
      return res.json();
    };
    await fn({ server, cookie, list });
  } finally {
    await server.close();
  }
}

const byCode = (body, code) => body.dishes.find((d) => d.code === code);

test('FR-M1-01 a cookie from the board\'s sign-in works on GET /api/staff/menu', async () => {
  await admin(async ({ server }) => {
    const cookie = await signIn(server, 'luis');
    const res = await staffFetch(server, '/api/staff/menu', { cookie });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray((await res.json()).dishes));
  });
});

test('FR-M1-02 SC-002 GET /api/staff/menu gives nothing without a live sign-in', async () => {
  await admin(async ({ server }) => {
    await assertStaffOnly(server, { path: '/api/staff/menu' });
  });
});

test('FR-M1-02 an 8-hour-old sign-in and a removed employee get 401 with no dishes', async () => {
  await admin(async ({ server, cookie }) => {
    const elena = await signIn(server, 'elena');
    const db = openDb(server.dataDir);
    db.prepare("UPDATE Employee SET onStaff = 0 WHERE username = 'elena'").run();
    db.close();
    let res = await staffFetch(server, '/api/staff/menu', { cookie: elena });
    assert.equal(res.status, 401);
    assert.equal(await res.text(), '{"reason":"signed_out"}');

    await server.clock.advance(8 * 3600 * 1000);
    res = await staffFetch(server, '/api/staff/menu', { cookie });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.deepStrictEqual(body, { reason: 'signed_out' });
    assert.equal('dishes' in body, false);
  });
});

test('FR-M1-03 luis and elena get the same list', async () => {
  await admin(async ({ server, list }) => {
    const elena = await signIn(server, 'elena');
    const [a, b] = [await list(), await list(elena)];
    assert.deepStrictEqual(b.dishes, a.dishes);
    assert.equal(b.today, a.today);
  });
});

test('FR-M1-02 GET /staff/menu serves the page with 001\'s headers and no dish data, signed out', async () => {
  await admin(async ({ server }) => {
    const res = await fetch(`${server.baseUrl}/staff/menu`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/html/);
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    const html = await res.text();
    assert.match(html, /menu-admin-page\.js/);
    for (const name of ['Chicken casado', 'Horchata', 'Piña natural']) assert.equal(html.includes(name), false, name);
  });
});

test('FR-M1-05 every dish is listed, sold out and ended too, in name order', async () => {
  await admin(async ({ server, list }) => {
    setDish(server, 'S1', { stock: 0 });
    setDish(server, 'D3', { endDate: '2026-11-27' });
    let body = await list();
    assert.equal(body.dishes.length, 12);
    for (const code of ['M3', 'S1', 'D3']) assert.ok(byCode(body, code), code);
    const sorted = (names) => [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    let names = body.dishes.map((d) => d.name);
    assert.deepStrictEqual(names, sorted(names));
    assert.equal(names[0], 'Beef empanada');

    setDish(server, 'M1', { name: 'Chícken casado' });
    setDish(server, 'S2', { name: 'cheese empanada' });
    body = await list();
    names = body.dishes.map((d) => d.name);
    assert.deepStrictEqual(names, sorted(names));
    assert.deepStrictEqual(names.slice(0, 4), ['Beef empanada', 'cheese empanada', 'Chícken casado', 'Cordon bleu']);
  });
});

test('FR-M1-06 each dish has the contract\'s keys, the stored values and why it is sold out', async () => {
  await admin(async ({ server, list }) => {
    setDish(server, 'S1', { stock: 0 });
    setDish(server, 'T1', { available: false, stock: 0 });
    const body = await list();
    for (const d of body.dishes) {
      assert.deepStrictEqual(Object.keys(d), DISH_KEYS, d.code);
      const row = readDish(server, d.code);
      assert.deepStrictEqual(
        { code: d.code, name: d.name, description: d.description, ingredients: d.ingredients, price: d.price, tags: d.tags, containsNuts: d.containsNuts, available: d.available, stock: d.stock, endDate: d.endDate, version: d.version },
        { code: row.code, name: row.name, description: row.description, ingredients: JSON.parse(row.ingredients), price: row.price, tags: JSON.parse(row.tags), containsNuts: row.containsNuts === 1, available: row.available === 1, stock: row.stock, endDate: row.endDate, version: row.version },
      );
      assert.equal(d.soldOut, !d.available || d.stock === 0, d.code);
      assert.equal(d.photo, null, d.code);
    }
    assert.equal(byCode(body, 'M3').soldOutWhy, 'staff');
    assert.equal(byCode(body, 'S1').soldOutWhy, 'empty');
    assert.equal(byCode(body, 'T1').soldOutWhy, 'both');
    assert.equal(byCode(body, 'M1').soldOutWhy, null);
    assert.equal(byCode(body, 'M1').soldOut, false);
  });
});

test('FR-M1-07 today, ended and updated come from the server clock in restaurant time', async () => {
  await admin(async ({ server, list }) => {
    setDish(server, 'D3', { endDate: '2026-11-27' });
    setDish(server, 'D2', { endDate: '2026-11-29' });
    const body = await list();
    assert.equal(body.today, '2026-11-29');
    assert.equal(byCode(body, 'D3').ended, true);
    assert.equal(byCode(body, 'D2').ended, false);
    assert.equal(byCode(body, 'M1').ended, false);
    assert.deepStrictEqual(Object.keys(body.updated), ['at', 'label']);
    const at = Date.parse(body.updated.at);
    assert.ok(at >= Date.parse(MOMENT) && at < Date.parse(MOMENT) + 60e3, body.updated.at);
    assert.equal(body.updated.label, '11:00');
  });
});

// --- POST /api/staff/menu/{code} (M2) ---

const SOLD_OUT = { version: 1, changes: { available: false } };

test('FR-M1-01 FR-M1-03 luis and elena can both save a dish', async () => {
  await admin(async ({ server, cookie }) => {
    const elena = await signIn(server, 'elena');
    let res = await staffFetch(server, '/api/staff/menu/D2', { method: 'POST', cookie, body: SOLD_OUT });
    assert.equal(res.status, 200);
    res = await staffFetch(server, '/api/staff/menu/D2', { method: 'POST', cookie: elena, body: { version: 2, changes: { available: true } } });
    assert.equal(res.status, 200);
    assert.equal(readDish(server, 'D2').available, 1);
  });
});

test('FR-M1-02 FR-M1-10 SC-002 POST /api/staff/menu/D2 saves nothing without a live sign-in or from another site', async () => {
  await admin(async ({ server }) => {
    await assertStaffOnly(server, { method: 'POST', path: '/api/staff/menu/D2', body: SOLD_OUT });
  });
});

// A small signed JPEG (004 M6): no DishPhoto row may be written without a live sign-in.
const PHOTO_SAVE = { version: 1, changes: { photo: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64') } };

test('FR-M1-02 FR-M1-10 SC-002 a photo save on D2 saves nothing without a live sign-in or from another site', async () => {
  await admin(async ({ server, cookie }) => {
    await assertStaffOnly(server, { method: 'POST', path: '/api/staff/menu/D2', body: PHOTO_SAVE });
    const db = openDb(server.dataDir);
    try {
      assert.equal(db.prepare('SELECT count(*) AS n FROM DishPhoto').get().n, 0);
    } finally {
      db.close();
    }
    const res = await staffFetch(server, '/api/staff/menu/D2', { method: 'POST', cookie, body: PHOTO_SAVE });
    assert.equal(res.status, 200);
  });
});

// --- GET /api/staff/menu/{code}/history (M5) ---

test('FR-M1-01 FR-M1-03 luis and elena can both read a dish history', async () => {
  await admin(async ({ server, cookie }) => {
    const elena = await signIn(server, 'elena');
    for (const c of [cookie, elena]) {
      const res = await staffFetch(server, '/api/staff/menu/D2/history', { cookie: c });
      assert.equal(res.status, 200);
      assert.deepStrictEqual(await res.json(), { code: 'D2', entries: [] });
    }
  });
});

test('FR-M1-02 SC-002 GET /api/staff/menu/D2/history gives nothing without a live sign-in', async () => {
  await admin(async ({ server }) => {
    await assertStaffOnly(server, { path: '/api/staff/menu/D2/history' });
  });
});

// --- POST /api/staff/menu (M4) ---

const gallo = (name) => ({
  fields: {
    name, description: 'Rice and black beans fried with onion and cilantro.', ingredients: 'rice, black beans, onion, cilantro',
    price: '2500', tags: ['vegan', 'vegetarian', 'gluten free'], containsNuts: false, stock: '20', endDate: null,
  },
});

test('FR-M1-01 FR-M1-03 luis and elena can both add a dish', async () => {
  await admin(async ({ server, cookie, list }) => {
    const elena = await signIn(server, 'elena');
    for (const [c, name] of [[cookie, 'Gallo pinto'], [elena, 'Olla de carne']]) {
      const res = await staffFetch(server, '/api/staff/menu', { method: 'POST', cookie: c, body: gallo(name) });
      assert.equal(res.status, 201);
      assert.equal((await res.json()).name, name);
    }
    assert.equal((await list()).dishes.length, 14);
  });
});

test('FR-M1-02 FR-M1-10 SC-002 POST /api/staff/menu adds nothing without a live sign-in or from another site', async () => {
  await admin(async ({ server }) => {
    await assertStaffOnly(server, { method: 'POST', path: '/api/staff/menu', body: gallo('Gallo pinto') });
  });
});
