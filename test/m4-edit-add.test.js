// Story M4, edit a dish and add new dishes (plan Test Plan, contracts/menu-admin-api.md, research R6 to R8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  makeDataDir, runSetup, startServer, signIn, staffFetch, setDish, readDish, readChanges, orderSnapshot,
  placeTracked, trackFetch, openDb,
} from './helpers.js';
import { filterMenu, normalize } from '../public/js/menu-filter.js';

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica, open; today is 2026-11-29

// The contract's Gallo pinto add.
const GALLO = {
  name: 'Gallo pinto',
  description: 'Rice and black beans fried with onion and cilantro.',
  ingredients: 'rice, black beans, onion, cilantro',
  price: '2500',
  tags: ['vegan', 'vegetarian', 'gluten free'],
  containsNuts: false,
  stock: '20',
  endDate: null,
};

// A fresh server at MOMENT with luis's and elena's cookies.
async function admin(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookies = { luis: await signIn(server, 'luis'), elena: await signIn(server, 'elena') };
    const post = async (path, body, who = 'luis') => {
      const res = await staffFetch(server, path, { method: 'POST', cookie: cookies[who], body });
      return { status: res.status, body: await res.json() };
    };
    const list = async () => (await (await staffFetch(server, '/api/staff/menu', { cookie: cookies.luis })).json()).dishes;
    const dish = async (code) => (await list()).find((d) => d.code === code);
    // A save on the version (and stock, when sent) the list shows now.
    const save = async (code, changes, who = 'luis') => {
      const d = await dish(code);
      const body = { version: d.version, changes, ...(Object.hasOwn(changes, 'stock') ? { stockSeen: d.stock } : {}) };
      return post(`/api/staff/menu/${code}`, body, who);
    };
    const add = (fields, who = 'luis') => post('/api/staff/menu', { fields }, who);
    const menu = async () => (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes;
    const dishCount = () => {
      const db = openDb(dataDir);
      try {
        return db.prepare('SELECT count(*) AS n FROM Dish').get().n;
      } finally {
        db.close();
      }
    };
    await fn({ server, cookies, post, list, dish, save, add, menu, dishCount });
  } finally {
    await server.close();
  }
}

const invalid = (errors) => ({ status: 422, body: { reason: 'invalid', errors } });

test('FR-M4-01 name, description, ingredients, price and tags are each saved', async () => {
  await admin(async ({ save }) => {
    let r = await save('M1', { name: 'Casado de pollo' });
    assert.equal(r.status, 200);
    assert.equal(r.body.name, 'Casado de pollo');
    r = await save('M1', { description: 'Rice, beans, grilled chicken, salad and plantain.' });
    assert.equal(r.body.description, 'Rice, beans, grilled chicken, salad and plantain.');
    r = await save('M1', { ingredients: 'rice, beans, chicken, achiote' });
    assert.deepStrictEqual(r.body.ingredients, ['rice', 'beans', 'chicken', 'achiote']);
    r = await save('M1', { price: '₡4,800' });
    assert.equal(r.body.price, 4800);
    r = await save('M1', { tags: ['gluten free'] });
    assert.deepStrictEqual(r.body.tags, ['gluten free']);
    assert.equal(r.body.version, 6);
  });
});

test('FR-M4-02 FR-M4-03 the Gallo pinto add answers 201 with every field, on sale at version 1, listed by name and last for customers', async () => {
  await admin(async ({ add, list, menu }) => {
    const r = await add(GALLO);
    assert.equal(r.status, 201);
    assert.deepStrictEqual(r.body, {
      code: 'N13',
      name: 'Gallo pinto',
      description: 'Rice and black beans fried with onion and cilantro.',
      ingredients: ['rice', 'black beans', 'onion', 'cilantro'],
      price: 2500,
      tags: ['vegan', 'vegetarian', 'gluten free'],
      containsNuts: false,
      available: true,
      stock: 20,
      endDate: null,
      photo: null,
      version: 1,
      soldOut: false,
      soldOutWhy: null,
      ended: false,
    });
    const names = (await list()).map((d) => d.name);
    assert.ok(names.includes('Gallo pinto'));
    assert.deepStrictEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    const customer = await menu();
    assert.equal(customer.at(-1).code, 'N13');
    assert.ok(!Object.hasOwn(customer.at(-1), 'version'));
  });
});

test('FR-M4-02 an add with stock "0" is on sale and sold out, never stock_required', async () => {
  await admin(async ({ add }) => {
    const r = await add({ ...GALLO, stock: '0' });
    assert.equal(r.status, 201);
    assert.equal(r.body.available, true);
    assert.equal(r.body.stock, 0);
    assert.equal(r.body.soldOut, true);
    assert.equal(r.body.soldOutWhy, 'empty');
  });
});

test('FR-M4-04 names and descriptions are trimmed and kept to 60 and 300 characters', async () => {
  await admin(async ({ server, save, add }) => {
    const before = readDish(server, 'M1');
    assert.deepStrictEqual(await save('M1', { name: '   ' }), invalid({ name: 'name_required' }));
    assert.deepStrictEqual(await save('M1', { name: 'n'.repeat(61) }), invalid({ name: 'name_too_long' }));
    assert.deepStrictEqual(await save('M1', { description: 'd'.repeat(301) }), invalid({ description: 'description_too_long' }));
    assert.deepStrictEqual(await save('M1', { description: ' ' }), invalid({ description: 'description_required' }));
    assert.deepStrictEqual(readDish(server, 'M1'), before);
    assert.equal((await save('M1', { name: 'n'.repeat(60) })).body.name, 'n'.repeat(60));
    assert.equal((await save('M1', { description: 'd'.repeat(300) })).body.description, 'd'.repeat(300));
    const r = await add({ ...GALLO, name: ' Gallo pinto ' });
    assert.equal(r.status, 201);
    assert.equal(r.body.name, 'Gallo pinto');
  });
});

test('FR-M4-05 a name another dish has, ignoring case, accents and outer spaces, is taken', async () => {
  await admin(async ({ save, add, dishCount }) => {
    const n = dishCount();
    for (const name of ['chicken casado ', 'Chícken Casado']) {
      assert.deepStrictEqual(await add({ ...GALLO, name }), invalid({ name: 'name_taken' }));
      assert.deepStrictEqual(await save('S2', { name }), invalid({ name: 'name_taken' }));
    }
    assert.equal(dishCount(), n);
    const r = await save('M1', { name: 'CHICKEN CASADO' });
    assert.equal(r.status, 200);
    assert.equal(r.body.name, 'CHICKEN CASADO');
  });
});

test('FR-M4-06 ingredients are split on commas, empty pieces dropped, each 1 to 40 characters, and searchable', async () => {
  await admin(async ({ save, menu }) => {
    assert.deepStrictEqual((await save('M1', { ingredients: 'rice, , beans' })).body.ingredients, ['rice', 'beans']);
    assert.deepStrictEqual(await save('M1', { ingredients: '' }), invalid({ ingredients: 'ingredients_required' }));
    assert.deepStrictEqual(await save('M1', { ingredients: ' , ' }), invalid({ ingredients: 'ingredients_required' }));
    assert.deepStrictEqual(await save('M1', { ingredients: `rice, ${'i'.repeat(41)}` }), invalid({ ingredients: 'ingredient_too_long' }));
    assert.deepStrictEqual((await save('M1', { ingredients: `rice, ${'i'.repeat(40)}` })).body.ingredients, ['rice', 'i'.repeat(40)]);
    await save('M1', { ingredients: 'rice, beans, chicken, achiote' });
    assert.deepStrictEqual(filterMenu(await menu(), 'achiote', []).map((d) => d.code), ['M1']);
  });
});

test('FR-M4-07 a price in whole colones with an optional ₡ and thousands commas is saved, anything else refused', async () => {
  await admin(async ({ save }) => {
    for (const [typed, price] of [['₡4,800', 4800], ['4,800', 4800], ['4800', 4800], ['999,999', 999999], [' 2500 ', 2500]]) {
      assert.equal((await save('M1', { price: typed })).body.price, price, typed);
    }
    for (const typed of ['0', '-1', '4.5', '48,00', 'abc', '1,000,000', '', '₡']) {
      assert.deepStrictEqual(await save('M1', { price: typed }), invalid({ price: 'price_format' }), typed);
    }
  });
});

test('FR-M4-08 tags come from the five, are stored in their order, and an unknown or repeated tag is refused', async () => {
  await admin(async ({ save }) => {
    for (const tags of [['nuts'], ['Vegan'], ['spicy', 'spicy']]) {
      assert.deepStrictEqual(await save('S2', { tags }), invalid({ tags: 'tag_unknown' }), JSON.stringify(tags));
    }
    assert.deepStrictEqual((await save('S2', { tags: ['vegetarian', 'vegan'] })).body.tags, ['vegan', 'vegetarian']);
    assert.deepStrictEqual((await save('S2', { tags: ['nut free', 'spicy', 'gluten free', 'vegetarian'] })).body.tags,
      ['vegetarian', 'gluten free', 'spicy', 'nut free']);
  });
});

test('FR-M4-09 "Contains nuts" on a nut free dish is refused on both fields, for a save and an add', async () => {
  await admin(async ({ save, add }) => {
    const both = invalid({ tags: 'nut_free_and_nuts', containsNuts: 'nut_free_and_nuts' });
    assert.deepStrictEqual(await save('S2', { containsNuts: true }), both);
    assert.deepStrictEqual(await add({ ...GALLO, tags: ['nut free'], containsNuts: true }), both);
  });
});

test('FR-M4-10 the "Contains nuts" warning is set and cleared', async () => {
  await admin(async ({ add, save }) => {
    const { code } = (await add(GALLO)).body;
    assert.equal((await save(code, { containsNuts: true })).body.containsNuts, true);
    assert.equal((await save(code, { containsNuts: false })).body.containsNuts, false);
  });
});

test('FR-M4-14 SC-010 an add with no "Contains nuts" answer is refused and saves nothing', async () => {
  await admin(async ({ server, add, dishCount }) => {
    const n = dishCount();
    const { containsNuts, ...rest } = GALLO;
    assert.deepStrictEqual(await add(rest), invalid({ containsNuts: 'nuts_required' }));
    assert.equal(dishCount(), n);
    const db = openDb(server.dataDir);
    assert.equal(db.prepare('SELECT count(*) AS n FROM DishChange').get().n, 0);
    db.close();
  });
});

test('FR-M4-18 a vegan dish must be vegetarian, on an add and a save', async () => {
  await admin(async ({ add, save }) => {
    assert.deepStrictEqual(await add({ ...GALLO, tags: ['vegan'] }), invalid({ tags: 'vegan_needs_vegetarian' }));
    assert.deepStrictEqual(await save('S3', { tags: ['vegan', 'gluten free', 'nut free'] }), invalid({ tags: 'vegan_needs_vegetarian' }));
  });
});

test('FR-M4-11 one save with a bad name, price and ingredients lists all three', async () => {
  await admin(async ({ server, save }) => {
    const before = readDish(server, 'M1');
    assert.deepStrictEqual(await save('M1', { name: '', price: '4.5', ingredients: ',' }),
      invalid({ name: 'name_required', ingredients: 'ingredients_required', price: 'price_format' }));
    assert.deepStrictEqual(readDish(server, 'M1'), before);
  });
});

test('FR-M4-12 a description with markup comes back exactly as typed', async () => {
  await admin(async ({ save, dish, menu }) => {
    await save('M1', { description: '<b>Hot</b>' });
    assert.equal((await dish('M1')).description, '<b>Hot</b>');
    assert.equal((await menu()).find((d) => d.code === 'M1').description, '<b>Hot</b>');
  });
});

// A cart that saw T1 as /api/menu showed it, placed after the change.
async function placeSeen(server, seen) {
  const res = await fetch(`${server.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      submissionId: randomUUID(),
      items: [{ dishCode: seen.code, quantity: 1, price: seen.price, name: seen.name, containsNuts: seen.containsNuts, tags: seen.tags }],
    }),
  });
  return { status: res.status, body: await res.json() };
}

test('FR-M4-16 FR-M4-17 SC-011 a stale cart is refused for a new nuts warning, a new name or a lost diet tag, and accepted otherwise', async () => {
  const cases = [
    [{ containsNuts: true, tags: ['vegetarian'] }, [{ change: 'contains_nuts' }, { change: 'lost_tag', tag: 'nut free' }]],
    [{ name: 'Tres leches de coco' }, [{ change: 'renamed', from: 'Tres leches', to: 'Tres leches de coco' }]],
    [{ tags: ['nut free'] }, [{ change: 'lost_tag', tag: 'vegetarian' }]],
    [{ description: 'Sponge cake soaked in three milks and coconut.' }, []],
    [{ ingredients: 'flour, eggs, milk, cream, sugar, coconut' }, []],
    [{ tags: ['vegetarian', 'spicy', 'nut free'] }, []],
    [{ tags: ['vegetarian', 'spicy', 'nut free'] }, [], { tags: ['vegetarian', 'nut free'] }],
  ];
  for (const [changes, want, then] of cases) {
    await admin(async ({ server, save, menu }) => {
      const seen = (await menu()).find((d) => d.code === 'T1');
      assert.equal((await save('T1', changes)).status, 200);
      if (then) assert.equal((await save('T1', then)).status, 200);
      const r = await placeSeen(server, seen);
      const label = JSON.stringify(changes);
      if (!want.length) return assert.equal(r.status, 200, label);
      assert.equal(r.status, 422, label);
      assert.equal(r.body.reason, 'menu_changed');
      assert.deepStrictEqual(r.body.changes.map(({ dishCode, name, ...c }) => c), want, label);
    });
  }
});

test('FR-M5-01 each edited field writes one entry with JSON values', async () => {
  await admin(async ({ server, save }) => {
    await save('M1', { price: '4800' });
    await save('M1', { tags: ['gluten free'] });
    await save('M1', { name: 'Casado de pollo' });
    const rows = readChanges(server, 'M1').map(({ field, oldValue, newValue, version }) => ({ field, oldValue, newValue, version }));
    assert.deepStrictEqual(rows, [
      { field: 'price', oldValue: '4500', newValue: '4800', version: 2 },
      { field: 'tags', oldValue: '["gluten free","nut free"]', newValue: '["gluten free"]', version: 3 },
      { field: 'name', oldValue: '"Chicken casado"', newValue: '"Casado de pollo"', version: 4 },
    ]);
  });
});

test('FR-M5-13 M5 scenario 8 price and description in one save give two entries with one version', async () => {
  await admin(async ({ server, save }) => {
    const r = await save('D2', { price: '₡1,200', description: 'Unsweetened black tea, 350 mL.' });
    assert.equal(r.body.version, 2);
    const rows = readChanges(server, 'D2');
    assert.deepStrictEqual(rows.map((x) => x.field).sort(), ['description', 'price']);
    assert.deepStrictEqual(new Set(rows.map((x) => `${x.version} ${x.employeeId} ${x.changedAt}`)).size, 1);
  });
});

test('FR-M5-02 an add writes one added entry with no values, the employee and the time', async () => {
  await admin(async ({ server, cookies, add }) => {
    const { code } = (await add(GALLO, 'elena')).body;
    const rows = readChanges(server, code);
    assert.equal(rows.length, 1);
    assert.deepStrictEqual({ ...rows[0], id: 0, changedAt: 0 }, {
      id: 0, dishCode: code, field: 'added', oldValue: null, newValue: null, employeeId: 'elena', changedAt: 0, version: 1,
    });
    const h = await (await staffFetch(server, `/api/staff/menu/${code}/history`, { cookie: cookies.luis })).json();
    assert.equal(h.entries.length, 1);
    assert.deepStrictEqual({ ...h.entries[0], time: h.entries[0].time.label }, {
      field: 'added', from: null, to: null, employee: 'Elena', time: '11:00', version: 1,
    });
  });
});

test('FR-M5-11 100 pairs of adds with the same name at once: one 201 and one name_taken each time', async () => {
  await admin(async ({ add, list }) => {
    for (let i = 0; i < 100; i++) {
      const name = `Pair dish ${i}`;
      const [a, b] = await Promise.all([add({ ...GALLO, name }, 'luis'), add({ ...GALLO, name: name.toUpperCase() }, 'elena')]);
      assert.deepStrictEqual([a.status, b.status].sort(), [201, 422], `run ${i}`);
      assert.deepStrictEqual((a.status === 422 ? a : b).body, { reason: 'invalid', errors: { name: 'name_taken' } }, `run ${i}`);
    }
    const names = (await list()).map((d) => normalize(d.name));
    assert.equal(names.length, 12 + 100);
    assert.equal(new Set(names).size, names.length);
  });
});

test('FR-M3-02 M5 scenario 9 a price change on a dish whose end date passed is saved and keeps the date', async () => {
  await admin(async ({ server, save }) => {
    setDish(server, 'D3', { endDate: '2026-11-27' });
    const r = await save('D3', { price: '1600' });
    assert.equal(r.status, 200);
    assert.equal(r.body.price, 1600);
    assert.equal(r.body.endDate, '2026-11-27');
  });
});

test('FR-M5-12 M5 scenario 10 a description change after an order took some is saved and the stock stays', async () => {
  await admin(async ({ server, post, dish }) => {
    const seen = await dish('S1');
    await placeTracked(server, [{ dishCode: 'S1', quantity: 2 }]);
    const r = await post('/api/staff/menu/S1', { version: seen.version, changes: { description: 'Corn pastry with spiced beef.' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.description, 'Corn pastry with spiced beef.');
    assert.equal(r.body.stock, 1);
  });
});

test('FR-M5-05 SC-005 a renamed and repriced dish never changes a placed order', async () => {
  await admin(async ({ server, cookies, save }) => {
    const { number, token } = await placeTracked(server);
    const staffOrder = async () => (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: cookies.luis })).json();
    const before = { snapshot: orderSnapshot(server), staff: await staffOrder() };
    await save('M1', { name: 'Casado de pollo', price: '₡4,800' });
    assert.deepStrictEqual(orderSnapshot(server), before.snapshot);
    const staff = await staffOrder();
    assert.deepStrictEqual(staff, before.staff);
    assert.deepStrictEqual(staff.lines[0], { dishName: 'Chicken casado', price: 4500, quantity: 1, subtotal: 4500 });
    assert.equal(staff.total, 7900);
    const tracked = (await trackFetch(server, token)).body;
    assert.equal(tracked.lines[0].dishName, 'Chicken casado');
    assert.equal(tracked.total, 7900);
  });
});

test('FR-M5-14 sending the stored name and price gives no new version', async () => {
  await admin(async ({ server, save }) => {
    const before = readDish(server, 'M1');
    const r = await save('M1', { name: ' Chicken casado ', price: '₡4,500', tags: ['nut free', 'gluten free'], ingredients: 'rice, beans, chicken, salad, plantain' });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 1);
    assert.deepStrictEqual(readDish(server, 'M1'), before);
    assert.deepStrictEqual(readChanges(server, 'M1'), []);
  });
});

test('SC-004 the next /api/menu shows each edit', async () => {
  await admin(async ({ save, menu }) => {
    const m1 = async () => (await menu()).find((d) => d.code === 'M1');
    await save('M1', { name: 'Casado de pollo' });
    assert.equal((await m1()).name, 'Casado de pollo');
    await save('M1', { price: '4800' });
    assert.equal((await m1()).price, 4800);
    await save('M1', { containsNuts: true, tags: ['gluten free'] });
    const d = await m1();
    assert.equal(d.containsNuts, true);
    assert.deepStrictEqual(d.tags, ['gluten free']);
  });
});

test('a field of the wrong JSON type, or fields that isn\'t an object, gets 400 bad_request', async () => {
  await admin(async ({ server, post, dishCount }) => {
    const n = dishCount();
    const before = readDish(server, 'M1');
    for (const changes of [{ price: 4800 }, { tags: 'vegan' }, { tags: [1] }, { containsNuts: 'yes' }, { name: null }, { colour: 'red' }]) {
      const r = await post('/api/staff/menu/M1', { version: 1, changes });
      assert.deepStrictEqual(r, { status: 400, body: { reason: 'bad_request' } }, JSON.stringify(changes));
      const a = await post('/api/staff/menu', { fields: { ...GALLO, ...changes } });
      assert.deepStrictEqual(a, { status: 400, body: { reason: 'bad_request' } }, `add ${JSON.stringify(changes)}`);
    }
    for (const body of [{}, { fields: [] }, { fields: 'Gallo pinto' }, { fields: null }, { fields: { ...GALLO, available: true } }]) {
      assert.deepStrictEqual(await post('/api/staff/menu', body), { status: 400, body: { reason: 'bad_request' } }, JSON.stringify(body));
    }
    assert.equal(dishCount(), n);
    assert.deepStrictEqual(readDish(server, 'M1'), before);
  });
});

test('FR-M4-02 an add missing a field gets that field\'s 422 code', async () => {
  await admin(async ({ add, dishCount }) => {
    const n = dishCount();
    const codes = {
      name: 'name_required', description: 'description_required', ingredients: 'ingredients_required',
      price: 'price_format', stock: 'stock_format', containsNuts: 'nuts_required',
    };
    for (const [field, code] of Object.entries(codes)) {
      const { [field]: _, ...rest } = GALLO;
      assert.deepStrictEqual(await add(rest), invalid({ [field]: code }), field);
    }
    const { endDate, ...noDate } = GALLO;
    assert.equal((await add(noDate)).status, 201);
    assert.equal(dishCount(), n + 1);
  });
});

test('FR-M3-02 an add with a past end date gets end_date_past; today is saved', async () => {
  await admin(async ({ add }) => {
    assert.deepStrictEqual(await add({ ...GALLO, endDate: '2026-11-28' }), invalid({ endDate: 'end_date_past' }));
    assert.equal((await add({ ...GALLO, endDate: '2026-11-29' })).body.endDate, '2026-11-29');
  });
});
