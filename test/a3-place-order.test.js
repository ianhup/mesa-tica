// Story A3: POST /api/orders against a real server (contracts/ordering-api.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { makeDataDir, runSetup, startServer, openDb } from './helpers.js';
import { openDb as openAppDb } from '../src/db.js';
import { OrderStore } from '../src/data/order-store.js';

const OPEN_AT = '2026-11-30T17:30:00Z'; // Monday 11:30 Costa Rica
const CLOSED_AT = '2026-12-01T03:30:00Z'; // Monday 21:30, opens tomorrow 10:00

const dataDir = makeDataDir();
runSetup(dataDir);
let open;
let closed;
let SEEN; // code → the dish as GET /api/menu showed it

before(async () => {
  // The seed stock (M1 40, S1 3) runs out before the tests that place many orders.
  withDb((db) => db.prepare('UPDATE Dish SET stock = 999').run());
  [open, closed] = await Promise.all([
    startServer({ dataDir, now: OPEN_AT }),
    startServer({ dataDir, now: CLOSED_AT }),
  ]);
  SEEN = Object.fromEntries((await (await fetch(open.baseUrl + '/api/menu')).json()).dishes.map((d) => [d.code, d]));
});
after(() => Promise.all([open?.close(), closed?.close()]));

function withDb(fn) {
  const db = openDb(dataDir);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

let n = 0;
const sid = (tag = 'submission') => `${tag}-${process.pid}-${String(++n).padStart(8, '0')}`;

// One cart line as the browser sends it: what the customer saw, plus overrides.
function item(code, quantity = 1, over = {}) {
  const d = SEEN[code] ?? { price: 1000, name: code, containsNuts: false, tags: [] };
  return { dishCode: code, quantity, price: d.price, name: d.name, containsNuts: d.containsNuts, tags: [...d.tags], ...over };
}
const CHECK_CART = () => [item('M1'), item('S2'), item('D2', 2)];

async function post(server, body, { raw = false } = {}) {
  const res = await fetch(server.baseUrl + '/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const snapshot = () =>
  withDb((db) => ({
    orders: db.prepare('SELECT count(*) AS n FROM "Order"').get().n,
    lines: db.prepare('SELECT count(*) AS n FROM OrderLine').get().n,
    stock: db.prepare('SELECT code, stock FROM Dish ORDER BY code').all().map((r) => `${r.code}:${r.stock}`).join(','),
  }));
const ordersFor = (submissionId) =>
  withDb((db) => db.prepare('SELECT count(*) AS n FROM "Order" WHERE submissionId = ?').get(submissionId).n);

// Posts a submission that must be refused, and checks nothing was written (FR-A3-12).
async function refused(server, body, status, reason, opts) {
  const before = snapshot();
  const res = await post(server, body, opts);
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.reason, reason);
  assert.deepStrictEqual(snapshot(), before, 'nothing written');
  return res.body;
}

// Changes rows for the length of fn, then puts them back.
async function withChange(sql, undo, fn) {
  withDb((db) => db.exec(sql));
  try {
    return await fn();
  } finally {
    withDb((db) => db.exec(undo));
  }
}
const T1_BACK = `UPDATE Dish SET name = 'Tres leches', description = 'Sponge cake soaked in three milks.',
  ingredients = '["flour","eggs","milk","cream","sugar"]', tags = '["vegetarian","nut free"]', containsNuts = 0 WHERE code = 'T1'`;

test('400 bad_request for a missing body, a non-object, or a bad submissionId', async () => {
  for (const raw of ['', 'not json', '[]', '"text"', 'null', '42']) {
    await refused(open, raw, 400, 'bad_request', { raw: true });
  }
  for (const submissionId of [undefined, 42, 'short', 'has spaces in it!!', 'x'.repeat(65), 'ünïcode-ünïcode-ünï']) {
    await refused(open, { submissionId, items: CHECK_CART() }, 400, 'bad_request');
  }
});

test('FR-A3-07 an empty cart is refused with empty_cart', async () => {
  await refused(open, { submissionId: sid(), items: [] }, 422, 'empty_cart');
});

test('bad_items for each case in the reason table', async () => {
  const cases = {
    'items not an array': { notItems: true },
    'a line that is not an object': [1],
    'a null line': [null],
    'dishCode not a string': [item('M1', 1, { dishCode: 7 })],
    'a dishCode that repeats': [item('M1'), item('M1')],
    'price of the wrong type': [item('M1', 1, { price: '4500' })],
    'name of the wrong type': [item('M1', 1, { name: 1 })],
    'containsNuts of the wrong type': [item('M1', 1, { containsNuts: 'no' })],
    'tags of the wrong type': [item('M1', 1, { tags: 'nut free' })],
    'a tag that is not a string': [item('M1', 1, { tags: [1] })],
  };
  for (const [label, items] of Object.entries(cases)) {
    await assert.doesNotReject(refused(open, { submissionId: sid(), items }, 422, 'bad_items'), label);
  }
});

test('FR-A3-08 bad_quantity for 0, 100, 1.5 and "2"', async () => {
  for (const quantity of [0, 100, 1.5, '2']) {
    const body = await refused(open, { submissionId: sid(), items: [item('S2'), item('M1', quantity)] }, 422, 'bad_quantity');
    assert.equal(body.dishCode, 'M1', String(quantity));
  }
});

test('FR-A3-09 a new submission on the closed server is refused with the next opening', async () => {
  const body = await refused(closed, { submissionId: sid(), items: CHECK_CART() }, 422, 'closed');
  assert.deepStrictEqual(body.nextOpening, { day: 'tomorrow', time: '10:00', at: '2026-12-01T16:00:00.000Z' });
});

test('FR-A3-10 FR-A3-11 SC-008 SC-009 menu_changed lists every change in one list, with the current dishes', async () => {
  await withChange(
    `UPDATE Dish SET containsNuts = 1, name = 'Tres leches de coco', tags = '[]' WHERE code = 'T1'`,
    T1_BACK,
    async () => {
      const items = [
        item('M1', 1, { price: 4000 }),
        item('X9', 1, { name: 'Ghost dish' }),
        item('M3'),
        item('T1'),
        item('D2'),
      ];
      const body = await refused(open, { submissionId: sid(), items }, 422, 'menu_changed');
      assert.deepStrictEqual(body.changes, [
        { dishCode: 'M1', name: 'Chicken casado', change: 'price', from: 4000, to: 4500 },
        { dishCode: 'X9', name: 'Ghost dish', change: 'ended' },
        { dishCode: 'M3', name: 'Fish casado', change: 'sold_out' },
        { dishCode: 'T1', name: 'Tres leches', change: 'renamed', from: 'Tres leches', to: 'Tres leches de coco' },
        { dishCode: 'T1', name: 'Tres leches', change: 'contains_nuts' },
        { dishCode: 'T1', name: 'Tres leches', change: 'lost_tag', tag: 'vegetarian' },
        { dishCode: 'T1', name: 'Tres leches', change: 'lost_tag', tag: 'nut free' },
      ]);
      const menu = await (await fetch(open.baseUrl + '/api/menu')).json();
      assert.deepStrictEqual(body.dishes, menu.dishes);
    },
  );
});

test('FR-A3-10 each stale-cart change alone is refused (SC-008, SC-009)', async () => {
  const cases = [
    // A dish with nuts can't keep "nut free" (FR-A4-09), so that tag goes too.
    [['contains_nuts', 'lost_tag'], `UPDATE Dish SET containsNuts = 1, tags = '["vegetarian"]' WHERE code = 'T1'`],
    [['renamed'], `UPDATE Dish SET name = 'Tres leches de coco' WHERE code = 'T1'`],
    [['lost_tag'], `UPDATE Dish SET tags = '["nut free"]' WHERE code = 'T1'`],
  ];
  for (const [change, sql] of cases) {
    await withChange(sql, T1_BACK, async () => {
      const body = await refused(open, { submissionId: sid(), items: [item('T1')] }, 422, 'menu_changed');
      assert.deepStrictEqual(body.changes.map((c) => c.change), change);
    });
  }
});

test('FR-A3-27 description, ingredients, an added tag, and spicy added then removed are accepted', async () => {
  const cases = [
    [`UPDATE Dish SET description = 'Now with more milk.' WHERE code = 'T1'`, {}],
    [`UPDATE Dish SET ingredients = '["flour","milk"]' WHERE code = 'T1'`, {}],
    [`UPDATE Dish SET tags = '["vegetarian","nut free","gluten free"]' WHERE code = 'T1'`, {}],
    [`UPDATE Dish SET tags = '["vegetarian","nut free","spicy"]' WHERE code = 'T1'`, {}],
    [T1_BACK, { tags: ['vegetarian', 'nut free', 'spicy'] }], // the customer saw spicy; it is gone now
  ];
  for (const [sql, seen] of cases) {
    await withChange(sql, T1_BACK, async () => {
      const res = await post(open, { submissionId: sid(), items: [item('T1', 1, seen)] });
      assert.equal(res.status, 200, `${sql}: ${JSON.stringify(res.body)}`);
    });
  }
});

test('FR-A3-12 after each refusal the order and line counts and every stock are unchanged', async () => {
  const before = snapshot();
  await refused(open, { submissionId: sid(), items: [] }, 422, 'empty_cart');
  await refused(open, { submissionId: sid(), items: [item('M1', 0)] }, 422, 'bad_quantity');
  await refused(open, { submissionId: sid(), items: [item('M1', 1, { price: 1 })] }, 422, 'menu_changed');
  await refused(closed, { submissionId: sid(), items: [item('M1')] }, 422, 'closed');
  assert.deepStrictEqual(snapshot(), before);
});

test('FR-A3-13 the same id with the fixed items is then accepted', async () => {
  const id = sid();
  await refused(open, { submissionId: id, items: [item('M1', 1, { price: 4000 })] }, 422, 'menu_changed');
  assert.equal(ordersFor(id), 0, 'a refusal is not remembered as an order');
  const res = await post(open, { submissionId: id, items: [item('M1')] });
  assert.equal(res.status, 200);
  assert.equal(ordersFor(id), 1);
});

test('FR-A3-14 FR-A3-16 the total is from the current prices and the status is Received', async () => {
  const res = await post(open, { submissionId: sid(), items: CHECK_CART(), total: 1, name: 'Maya' });
  assert.equal(res.status, 200);
  assert.deepStrictEqual(Object.keys(res.body).sort(), ['number', 'status', 'submittedAt', 'total', 'trackingLink']);
  assert.equal(res.body.total, 7900);
  assert.equal(res.body.status, 'Received');
  assert.ok(Number.isInteger(res.body.number));
  assert.match(res.body.submittedAt, /^2026-11-30T17:3\d:\d\d\.\d{3}Z$/);
  const stored = withDb((db) => db.prepare('SELECT total, status FROM "Order" WHERE number = ?').get(res.body.number));
  assert.deepStrictEqual({ ...stored }, { total: 7900, status: 'Received' });
});

test('FR-A3-15 the order lines keep the name and price after M1 is changed', async () => {
  const res = await post(open, { submissionId: sid(), items: [item('M1', 2)] });
  assert.equal(res.status, 200);
  await withChange(
    `UPDATE Dish SET name = 'Chicken casado deluxe', price = 6000 WHERE code = 'M1'`,
    `UPDATE Dish SET name = 'Chicken casado', price = 4500 WHERE code = 'M1'`,
    () => {
      const lines = withDb((db) =>
        db.prepare('SELECT dishName, price, quantity FROM OrderLine WHERE orderNumber = ?').all(res.body.number).map((r) => ({ ...r })));
      assert.deepStrictEqual(lines, [{ dishName: 'Chicken casado', price: 4500, quantity: 2 }]);
    },
  );
});

test('FR-A3-16 FR-A3-17 100 orders get unique numbers, Received, and distinct 22-character base64url tokens', async () => {
  const results = await Promise.all(
    Array.from({ length: 100 }, () => post(open, { submissionId: sid('tok'), items: [item('D2')] })),
  );
  for (const r of results) {
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'Received');
    assert.match(r.body.trackingLink, /^\/track\/[A-Za-z0-9_-]{22}$/);
  }
  assert.equal(new Set(results.map((r) => r.body.number)).size, 100);
  assert.equal(new Set(results.map((r) => r.body.trackingLink)).size, 100);
  for (const r of results) assert.doesNotMatch(r.body.trackingLink, new RegExp(`/${r.body.number}$`));
});

test('FR-A3-05 20 concurrent posts with one id make one order', async () => {
  const id = sid();
  const results = await Promise.all(Array.from({ length: 20 }, () => post(open, { submissionId: id, items: CHECK_CART() })));
  for (const r of results) {
    assert.equal(r.status, 200);
    assert.deepStrictEqual(r.body, results[0].body);
  }
  assert.equal(ordersFor(id), 1);
});

test('FR-A3-22 FR-A3-23 no route takes payment or changes or cancels an order', async () => {
  const { number } = (await post(open, { submissionId: sid(), items: [item('M1')] })).body;
  const { hostname, port } = new URL(open.baseUrl);
  const send = (method, path) =>
    new Promise((resolve, reject) => {
      const body = '{"status":"Cancelled"}';
      const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) };
      const req = http.request({ hostname, port, method, path, headers }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      req.end(body);
    });
  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    for (const path of ['/api/orders', `/api/orders/${number}`]) {
      assert.ok([404, 405].includes(await send(method, path)), `${method} ${path}`);
    }
  }
  for (const path of ['/api/payments', `/api/orders/${number}/pay`, `/api/orders/${number}/cancel`]) {
    assert.equal(await send('POST', path), 404, path);
  }
  const status = withDb((db) => db.prepare('SELECT status FROM "Order" WHERE number = ?').get(number).status);
  assert.equal(status, 'Received');
});

test('SC-003 100 mixed submissions: one order per accepted id, resends get the same order, refusals make none', async () => {
  const doubles = Array.from({ length: 40 }, () => sid('double')); // pressed twice at once
  const lost = Array.from({ length: 30 }, () => sid('lost')); // answer lost, then retried
  const stale = Array.from({ length: 30 }, () => sid('stale')); // refused
  const sent = (id) => ({ submissionId: id, items: CHECK_CART() });

  const pairs = await Promise.all(doubles.map((id) => Promise.all([post(open, sent(id)), post(open, sent(id))])));
  for (const [a, b] of pairs) {
    assert.equal(a.status, 200);
    assert.deepStrictEqual(a.body, b.body);
  }

  await Promise.all(lost.map(async (id) => {
    const ac = new AbortController();
    const first = fetch(open.baseUrl + '/api/orders', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent(id)), signal: ac.signal,
    }).catch(() => null);
    ac.abort();
    await first;
    const retry = await post(open, sent(id));
    assert.equal(retry.status, 200);
    assert.deepStrictEqual((await post(open, sent(id))).body, retry.body);
  }));

  const refusals = await Promise.all(stale.map((id) => post(open, { submissionId: id, items: [item('M1', 1, { price: 1 })] })));
  for (const r of refusals) assert.equal(r.status, 422);

  for (const id of [...doubles, ...lost]) assert.equal(ordersFor(id), 1, id);
  for (const id of stale) assert.equal(ordersFor(id), 0, id);
});

test('SC-006 no order is accepted while closed or at a price other than the current one', async () => {
  const closedId = sid();
  await refused(closed, sent(closedId), 422, 'closed');
  const staleId = sid();
  await refused(open, { submissionId: staleId, items: [item('M1', 1, { price: 4499 })] }, 422, 'menu_changed');
  assert.equal(ordersFor(closedId) + ordersFor(staleId), 0);
  function sent(id) {
    return { submissionId: id, items: CHECK_CART() };
  }
});

// --- Story A5: stock and seasons (research R3, R4) ---

const STOCK_BACK = 'UPDATE Dish SET stock = 999';
const stockOf = (code) => withDb((db) => db.prepare('SELECT stock FROM Dish WHERE code = ?').get(code).stock);

test('FR-A5-03 S1 × 4 with 3 left is refused with a stock change to 3', async () => {
  await withChange(`UPDATE Dish SET stock = 3 WHERE code = 'S1'`, STOCK_BACK, async () => {
    const body = await refused(open, { submissionId: sid(), items: [item('S1', 4)] }, 422, 'menu_changed');
    assert.deepStrictEqual(body.changes, [{ dishCode: 'S1', name: 'Beef empanada', change: 'stock', to: 3 }]);
  });
});

test('FR-A5-03 A3 scenario 3: after another order takes 2 of 3, S1 × 3 is refused with to: 1', async () => {
  await withChange(`UPDATE Dish SET stock = 3 WHERE code = 'S1'`, STOCK_BACK, async () => {
    assert.equal((await post(open, { submissionId: sid(), items: [item('S1', 2)] })).status, 200);
    const body = await refused(open, { submissionId: sid(), items: [item('S1', 3)] }, 422, 'menu_changed');
    assert.deepStrictEqual(body.changes, [{ dishCode: 'S1', name: 'Beef empanada', change: 'stock', to: 1 }]);
  });
});

test('FR-A5-04 an accepted order lowers each dish stock by its quantity', async () => {
  const [m1, d2] = [stockOf('M1'), stockOf('D2')];
  const res = await post(open, { submissionId: sid(), items: [item('M1', 2), item('D2', 3)] });
  assert.equal(res.status, 200);
  assert.deepStrictEqual([stockOf('M1'), stockOf('D2')], [m1 - 2, d2 - 3]);
});

test('FR-A5-04 when one line stock update changes no row, the order, its lines and every stock change roll back', async () => {
  await withChange(`UPDATE Dish SET stock = 3 WHERE code = 'S1'`, STOCK_BACK, () => {
    const db = openAppDb(dataDir);
    try {
      const store = new OrderStore(db);
      const before = snapshot();
      const id = sid();
      // validate is skipped, so createOrder itself meets S1 × 5 with 3 left.
      assert.throws(() => store.transaction(() => store.createOrder(id, [item('M1', 1), item('S1', 5)], new Date(OPEN_AT))));
      assert.deepStrictEqual(snapshot(), before);
      assert.equal(ordersFor(id), 0);
    } finally {
      db.close();
    }
  });
});

test('FR-A5-05 two concurrent orders of S1 × 2 with 3 left give one 200 and one 422, and the stock ends at 1', async () => {
  await withChange(`UPDATE Dish SET stock = 3 WHERE code = 'S1'`, STOCK_BACK, async () => {
    const results = await Promise.all([1, 2].map(() => post(open, { submissionId: sid(), items: [item('S1', 2)] })));
    assert.deepStrictEqual(results.map((r) => r.status).sort(), [200, 422]);
    const refusal = results.find((r) => r.status === 422).body;
    assert.deepStrictEqual(refusal.changes, [{ dishCode: 'S1', name: 'Beef empanada', change: 'stock', to: 1 }]);
    assert.equal(stockOf('S1'), 1);
  });
});

test('FR-A5-08 a cart with D3 past its end date gets ended; a dish with stock 0 gets sold_out', async () => {
  await withChange(`UPDATE Dish SET endDate = '2026-11-29' WHERE code = 'D3'`, `UPDATE Dish SET endDate = '2026-12-31' WHERE code = 'D3'`, async () => {
    const body = await refused(open, { submissionId: sid(), items: [item('M1'), item('D3')] }, 422, 'menu_changed');
    assert.deepStrictEqual(body.changes, [{ dishCode: 'D3', name: 'Piña natural', change: 'ended' }]);
    assert.ok(!body.dishes.some((d) => d.code === 'D3'), 'the dishes sent back leave D3 out');
  });
  await withChange(`UPDATE Dish SET stock = 0 WHERE code = 'S2'`, STOCK_BACK, async () => {
    const body = await refused(open, { submissionId: sid(), items: [item('S2', 2)] }, 422, 'menu_changed');
    assert.deepStrictEqual(body.changes, [{ dishCode: 'S2', name: 'Cheese empanada', change: 'sold_out' }]);
  });
});

test('SC-006 no order is accepted for more of a dish than is left', async () => {
  await withChange(`UPDATE Dish SET stock = 3 WHERE code = 'S1'`, STOCK_BACK, async () => {
    const id = sid();
    await refused(open, { submissionId: id, items: [item('M1'), item('S1', 5)] }, 422, 'menu_changed');
    assert.equal(ordersFor(id), 0);
    assert.equal(stockOf('S1'), 3);
  });
});

test('FR-A3-04 the same id again, with other items, and after a restart on the closed clock, returns the same order', async () => {
  const id = sid();
  const first = await post(open, { submissionId: id, items: CHECK_CART() });
  assert.equal(first.status, 200);
  assert.deepStrictEqual(await post(open, { submissionId: id, items: CHECK_CART() }), first);
  assert.deepStrictEqual(await post(open, { submissionId: id, items: [item('S4', 5)] }), first);
  assert.deepStrictEqual(await post(open, { submissionId: id, items: [] }), first);

  await open.close();
  open = await startServer({ dataDir, now: CLOSED_AT }); // restart at closing, same DATA_DIR
  assert.deepStrictEqual(await post(open, { submissionId: id, items: CHECK_CART() }), first);
  assert.equal(ordersFor(id), 1);
});
