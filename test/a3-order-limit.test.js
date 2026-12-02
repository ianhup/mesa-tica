// The order limit, iteration 2 (FR-A3-28 to -34, SC-010; research R22 to R24;
// contracts/ordering-api.md "Order of checks" step 4). Unit checks of OrderLimit with explicit times,
// then real servers started with orderLimit: null, so they run the real limit of 5.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { makeDataDir, runSetup, startServer, openDb, placeOrder } from './helpers.js';
import { OrderLimit } from '../src/ordering/order-limit.js';

const MIN = 60 * 1000;
const T0 = Date.parse('2026-11-30T17:00:00Z');
const OPEN = '2026-11-30T17:00:00Z'; // Monday 11:00 Costa Rica
const ONE = [{ dishCode: 'M1', quantity: 1 }];
const TOO_MANY = { reason: 'too_many_orders' };
const RAILWAY = { RAILWAY_ENVIRONMENT_NAME: 'test' };

// --- OrderLimit with explicit times ---

test('FR-A3-28 OrderLimit: after 5 records from t0 to t0+4 min, refused at t0+14:59.999 and allowed at t0+15:00', () => {
  const limit = new OrderLimit();
  for (let i = 0; i < 5; i++) {
    assert.equal(limit.allows('a', T0 + i * MIN), true);
    limit.record('a', T0 + i * MIN);
  }
  assert.equal(limit.allows('a', T0 + 4 * MIN + 1), false);
  assert.equal(limit.allows('b', T0 + 4 * MIN + 1), true, 'another address has its own count');
  assert.equal(limit.allows('a', T0 + 15 * MIN - 1), false);
  assert.equal(limit.allows('a', T0 + 15 * MIN), true);
});

test('FR-A3-32 OrderLimit: 1000 addresses recorded at t0, one check at t0+30 min leaves at most 1 key', () => {
  const limit = new OrderLimit();
  for (let i = 0; i < 1000; i++) limit.record(`10.0.${i >> 8}.${i & 255}`, T0);
  assert.equal(limit.byAddress.size, 1000);
  limit.allows('10.0.0.0', T0 + 30 * MIN);
  assert.ok(limit.byAddress.size <= 1, `${limit.byAddress.size} keys left`);
});

test('FR-A3-30 OrderLimit: forget takes one recorded time back out', () => {
  const limit = new OrderLimit();
  for (let i = 0; i < 5; i++) limit.record('a', T0 + i);
  assert.equal(limit.allows('a', T0 + 10), false);
  limit.forget('a', T0 + 4);
  assert.equal(limit.allows('a', T0 + 10), true);
  assert.deepStrictEqual(limit.byAddress.get('a'), [T0, T0 + 1, T0 + 2, T0 + 3]);
});

// --- Real servers ---

const servers = [];
after(() => Promise.all(servers.map((s) => s.close())));

// A fresh server with the real limit and every dish's stock at 999.
async function limitServer({ now = OPEN, env = {}, dataDir } = {}) {
  if (!dataDir) {
    dataDir = makeDataDir();
    runSetup(dataDir);
    const db = openDb(dataDir);
    db.prepare('UPDATE Dish SET stock = 999').run();
    db.close();
  }
  const s = await startServer({ dataDir, now, env, orderLimit: null });
  servers.push(s);
  return s;
}

const order = (s, opts = {}) => placeOrder(s, ONE, { raw: true, ...opts });

function saved(s) {
  const db = openDb(s.dataDir);
  try {
    return {
      orders: db.prepare('SELECT count(*) AS n FROM "Order"').get().n,
      lines: db.prepare('SELECT count(*) AS n FROM OrderLine').get().n,
      stock: db.prepare('SELECT code, stock FROM Dish ORDER BY code').all().map((r) => ({ ...r })),
    };
  } finally {
    db.close();
  }
}

// A body sent as it is, for the refusals placeOrder can't make.
async function post(s, body) {
  const res = await fetch(`${s.baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

test('FR-A3-28 the 6th new submission in 15 minutes gets 429 too_many_orders and changes nothing; at 15 minutes it is accepted', async () => {
  const s = await limitServer();
  const first = await order(s);
  assert.equal(first.status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await order(s)).status, 200);
  const before = saved(s);
  const sixth = randomUUID();
  const refused = await order(s, { submissionId: sixth });
  assert.equal(refused.status, 429);
  assert.deepStrictEqual(refused.body, TOO_MANY);
  assert.deepStrictEqual(saved(s), before);

  const firstAt = Date.parse(first.body.submittedAt);
  await s.clock.set(new Date(firstAt + 15 * MIN - 1000).toISOString());
  assert.equal((await order(s, { submissionId: sixth })).status, 429);
  assert.deepStrictEqual(saved(s), before);
  await s.clock.set(new Date(firstAt + 15 * MIN).toISOString());
  const accepted = await order(s, { submissionId: sixth });
  assert.equal(accepted.status, 200);
  assert.equal(saved(s).orders, before.orders + 1);
});

test('FR-A3-29 retries are never refused or counted, and 20 new submissions at once make exactly 5 orders', async () => {
  const s = await limitServer();
  const ids = Array.from({ length: 5 }, () => randomUUID());
  const numbers = [];
  for (const submissionId of ids) numbers.push((await order(s, { submissionId })).body.number);
  assert.equal((await order(s)).status, 429);
  for (const [i, submissionId] of ids.entries()) {
    const again = await order(s, { submissionId });
    assert.equal(again.status, 200);
    assert.equal(again.body.number, numbers[i]);
  }
  const before = saved(s);
  const resends = await Promise.all(Array.from({ length: 20 }, () => order(s, { submissionId: ids[4] })));
  assert.deepStrictEqual(resends.map((r) => [r.status, r.body.number]), resends.map(() => [200, numbers[4]]));
  assert.deepStrictEqual(saved(s), before);

  const fresh = await limitServer();
  const fourth = randomUUID();
  for (let i = 0; i < 3; i++) assert.equal((await order(fresh)).status, 200);
  assert.equal((await order(fresh, { submissionId: fourth })).status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await order(fresh, { submissionId: fourth })).status, 200);
  assert.equal((await order(fresh)).status, 200, 'the 5th order still fits');
  assert.equal((await order(fresh)).status, 429);

  const burst = await limitServer();
  const answers = await Promise.all(Array.from({ length: 20 }, () => order(burst)));
  assert.equal(answers.filter((r) => r.status === 200).length, 5);
  assert.equal(answers.filter((r) => r.status === 429).length, 15);
  for (const r of answers.filter((a) => a.status === 429)) assert.deepStrictEqual(r.body, TOO_MANY);
  assert.equal(saved(burst).orders, 5);
});

test('FR-A3-30 refused submissions (closed, empty_cart, bad_quantity, menu_changed) are not counted', async () => {
  const s = await limitServer({ now: '2026-11-30T15:50:00Z' }); // 09:50 Costa Rica
  const closed = await order(s);
  assert.equal(closed.status, 422);
  assert.equal(closed.body.reason, 'closed');
  await s.clock.set('2026-11-30T16:00:00Z');
  assert.equal((await placeOrder(s, [], { raw: true })).body.reason, 'empty_cart');
  assert.equal((await placeOrder(s, [{ dishCode: 'M1', quantity: 0 }], { raw: true })).body.reason, 'bad_quantity');
  const stale = { dishCode: 'M1', quantity: 1, price: 1, name: 'Chicken casado', containsNuts: false, tags: [] };
  assert.equal((await post(s, { submissionId: randomUUID(), items: [stale] })).body.reason, 'menu_changed');
  for (let i = 0; i < 5; i++) assert.equal((await order(s)).status, 200, `order ${i + 1}`);
  assert.equal((await order(s)).status, 429);
});

let railway; // the FR-A3-31 server, searched by FR-A3-33
const A = '203.0.113.7';
const B = '198.51.100.9';

test('FR-A3-31 behind Railway the X-Real-IP header is the address', async () => {
  railway = await limitServer({ env: RAILWAY });
  // a different fake X-Forwarded-For each time: only X-Real-IP, the one Railway sets, counts
  for (let i = 1; i <= 5; i++) {
    assert.equal((await order(railway, { address: A, forwardedFor: `192.0.2.${i}` })).status, 200, `order ${i}`);
  }
  const sixth = await order(railway, { address: A, forwardedFor: '192.0.2.99' });
  assert.equal(sixth.status, 429, 'the 6th order from X-Real-IP 203.0.113.7');
  assert.deepStrictEqual(sixth.body, TOO_MANY);
  assert.equal((await order(railway, { address: B, forwardedFor: '192.0.2.1' })).status, 200);

  // without Railway neither header is read: only the connection counts
  const local = await limitServer();
  for (let i = 1; i <= 5; i++) {
    assert.equal((await order(local, { address: `198.18.0.${i}`, forwardedFor: `192.0.2.${i}` })).status, 200, `local order ${i}`);
  }
  assert.equal((await order(local, { address: '198.18.0.99', forwardedFor: '192.0.2.99' })).status, 429);
});

test('FR-A3-33 the address is in no database file, no log line, and no Order or OrderLine column', async () => {
  assert.ok(railway, 'runs after FR-A3-31');
  const files = ['mesa.sqlite', 'mesa.sqlite-wal'].map((f) => path.join(railway.dataDir, f)).filter((f) => fs.existsSync(f));
  assert.ok(files.length > 0);
  for (const address of [A, B]) {
    for (const f of files) assert.equal(fs.readFileSync(f).includes(address), false, `${address} in ${path.basename(f)}`);
    assert.equal(railway.output().includes(address), false, `${address} in the server output`);
  }
  const db = openDb(railway.dataDir);
  try {
    const columns = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((r) => r.name);
    assert.deepStrictEqual(columns('"Order"'),
      ['number', 'submissionId', 'trackingToken', 'submittedAt', 'status', 'version', 'total', 'cancellationReason', 'customerConfirmedAt']);
    assert.deepStrictEqual(columns('OrderLine'), ['id', 'orderNumber', 'dishName', 'price', 'quantity']);
  } finally {
    db.close();
  }
});

test('FR-A3-34 a restart forgets the count', async () => {
  const s = await limitServer();
  for (let i = 0; i < 5; i++) assert.equal((await order(s)).status, 200);
  assert.equal((await order(s)).status, 429);
  await s.close();
  const again = await limitServer({ dataDir: s.dataDir });
  assert.equal((await order(again)).status, 200);
});

test('SC-010 100 mixed new submissions and retries from 3 addresses behind Railway: 5 orders each, every retry its own order', async () => {
  const s = await limitServer({ env: RAILWAY });
  const addresses = ['203.0.113.1', '203.0.113.2', '203.0.113.3'];
  const accepted = Object.fromEntries(addresses.map((a) => [a, []])); // [submissionId, number]
  let newOnes = 0;
  for (let i = 0; i < 100; i++) {
    const address = addresses[i % 3];
    const mine = accepted[address];
    if (i % 4 === 3 && mine.length) {
      const [submissionId, number] = mine[i % mine.length];
      const r = await order(s, { address, forwardedFor: '10.0.0.1', submissionId });
      assert.equal(r.status, 200, `retry ${i}`);
      assert.equal(r.body.number, number);
      continue;
    }
    newOnes++;
    const submissionId = randomUUID();
    const r = await order(s, { address, forwardedFor: '10.0.0.1', submissionId });
    if (mine.length < 5) {
      assert.equal(r.status, 200, `new submission ${i}`);
      mine.push([submissionId, r.body.number]);
    } else {
      assert.equal(r.status, 429, `new submission ${i}`);
      assert.deepStrictEqual(r.body, TOO_MANY);
    }
  }
  assert.ok(newOnes > 15);
  for (const a of addresses) assert.equal(accepted[a].length, 5);
  assert.equal(saved(s).orders, 15);
});

test('FR-A3-28 TEST_ORDER_LIMIT=1 with no TEST_NOW leaves the limit at 5', async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  const always = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    .map((day) => ({ day, opens: '00:00', closes: '24:00' }));
  db.prepare('UPDATE Restaurant SET weeklyHours = ?').run(JSON.stringify(always));
  db.prepare('UPDATE Dish SET stock = 999').run();
  db.close();
  const s = await startServer({ dataDir, orderLimit: 1 });
  servers.push(s);
  for (let i = 0; i < 5; i++) assert.equal((await order(s)).status, 200, `order ${i + 1}`);
  assert.equal((await order(s)).status, 429);
});
