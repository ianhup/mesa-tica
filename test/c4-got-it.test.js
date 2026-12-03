// Story C4, "I got it" (contracts/tracking-api.md "POST /api/track/{token}/got-it", research R6).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, placeTracked, moveOrder, trackFetch,
} from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const TO = {
  Received: [],
  Preparing: ['Preparing'],
  Ready: ['Preparing', 'Ready'],
  Collected: ['Preparing', 'Ready', 'Collected'],
  Cancelled: [['Cancelled', 'We ran out of fish today']],
};

let server;
let luis;
const tokens = new Set();

before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: MOMENT });
  luis = await signIn(server, 'luis');
});
after(() => server?.close());

async function orderAt(status) {
  const o = await placeTracked(server);
  tokens.add(o.token);
  await moveOrder(server, luis, o.number, ...TO[status]);
  return o;
}
const tap = (token, body) => trackFetch(server, `${token}/got-it`, { method: 'POST', body });
const read = async (token) => (await trackFetch(server, token)).body;
function row(number) {
  const db = openDb(server.dataDir);
  try {
    return { ...db.prepare('SELECT status, version, customerConfirmedAt FROM "Order" WHERE number = ?').get(number) };
  } finally {
    db.close();
  }
}

test('FR-C4-01 canConfirm is true only on Ready before a tap', async () => {
  for (const status of ['Received', 'Preparing', 'Collected', 'Cancelled']) {
    const { token } = await orderAt(status);
    assert.equal((await read(token)).canConfirm, false, status);
  }
  const { token } = await orderAt('Ready');
  assert.equal((await read(token)).canConfirm, true);
  assert.equal((await tap(token)).status, 200);
  assert.equal((await read(token)).canConfirm, false, 'after the tap');
});

test('FR-C4-02 FR-C4-04 the first tap saves its time; a later tap gets the same time; staff see it', async () => {
  const { number, token } = await orderAt('Ready');
  const first = await tap(token);
  assert.equal(first.status, 200);
  assert.ok(first.body.gotIt, 'gotIt is set');
  const expected = (await read(token));
  // FR-C4-04: the 200 body is the full getTracking answer.
  assert.deepStrictEqual(Object.keys(first.body), Object.keys(expected));
  assert.deepStrictEqual({ ...first.body, checked: null }, { ...expected, checked: null });

  await server.clock.advance(60e3);
  const second = await tap(token);
  assert.equal(second.status, 200);
  assert.deepStrictEqual(second.body.gotIt, first.body.gotIt);
  assert.equal(row(number).customerConfirmedAt, first.body.gotIt.at);

  const staff = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
  assert.deepStrictEqual(staff.customerConfirmed, first.body.gotIt);
});

test('FR-C4-03 the tap changes no status or version, and a staff move on the version read before it still saves', async () => {
  const { number, token } = await orderAt('Ready');
  const { version } = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
  const before = row(number);
  assert.equal((await tap(token)).status, 200);
  const after = row(number);
  assert.equal(after.status, 'Ready');
  assert.equal(after.version, before.version);
  const res = await staffFetch(server, `/api/staff/orders/${number}/status`, {
    method: 'POST', cookie: luis, body: { version, to: 'Collected' },
  });
  assert.equal(res.status, 200);
});

test('FR-C4-05 a tap on any other status gets 422 not_ready with the current answer and saves nothing', async () => {
  for (const status of ['Received', 'Preparing', 'Collected', 'Cancelled']) {
    const { number, token } = await orderAt(status);
    const res = await tap(token);
    assert.equal(res.status, 422, status);
    assert.equal(res.body.reason, 'not_ready');
    assert.equal(res.body.tracking.status, status);
    assert.deepStrictEqual(Object.keys(res.body), ['reason', 'tracking']);
    assert.equal(row(number).customerConfirmedAt, null, status);
  }
});

test('FR-C4-05 an order cancelled after its page last saw Ready gets not_ready with Cancelled', async () => {
  const { number, token } = await orderAt('Ready');
  assert.equal((await read(token)).status, 'Ready');
  await moveOrder(server, luis, number, ['Cancelled', 'Kitchen fire']);
  const res = await tap(token);
  assert.equal(res.status, 422);
  assert.equal(res.body.reason, 'not_ready');
  assert.equal(res.body.tracking.status, 'Cancelled');
  assert.equal(res.body.tracking.cancellationReason, 'Kitchen fire');
  assert.equal(row(number).customerConfirmedAt, null);
});

test('FR-C1-06 FR-C1-08 the token rule on got-it gives the same 404 as any unknown path', async () => {
  const { token } = await orderAt('Ready');
  const ref = await fetch(`${server.baseUrl}/api/nothing`, { method: 'POST' });
  const refBody = await ref.text();
  const refHeaders = [...ref.headers].filter(([k]) => k !== 'date');
  const misses = ['', 'abc', String(1), token.slice(0, -1), (token[0] === 'A' ? 'B' : 'A') + token.slice(1),
    randomBytes(16).toString('base64url')];
  for (const miss of misses) {
    tokens.add(miss);
    const res = await fetch(`${server.baseUrl}/api/track/${miss}/got-it`, { method: 'POST' });
    assert.equal(res.status, 404, miss);
    assert.equal(await res.text(), refBody, miss);
    assert.deepStrictEqual([...res.headers].filter(([k]) => k !== 'date'), refHeaders, miss);
  }
});

test('research R6 a request body is ignored', async () => {
  const { number, token } = await orderAt('Ready');
  const res = await tap(token, { gotIt: '2000-01-01T00:00:00.000Z', status: 'Collected' });
  assert.equal(res.status, 200);
  assert.notEqual(res.body.gotIt.at, '2000-01-01T00:00:00.000Z');
  assert.equal(row(number).status, 'Ready');
  const other = await orderAt('Ready');
  assert.equal((await tap(other.token, 'not json')).status, 200);
});

test('SC-007 100 Ready orders each get two taps at once: one time saved each, no status changed', async () => {
  const db = openDb(server.dataDir);
  db.exec('UPDATE Dish SET stock = 999');
  db.close();
  const orders = [];
  for (let i = 0; i < 100; i++) orders.push(await orderAt('Ready'));
  const before = orders.map((o) => row(o.number));
  // Each pair goes at once. The pairs go 25 at a time: 200 new connections at once overflow macOS's
  // 128-connection listen queue (kern.ipc.somaxconn) with ECONNRESET, as in sc-load.test.js.
  const pairs = [];
  for (let i = 0; i < orders.length; i += 25) {
    pairs.push(...await Promise.all(orders.slice(i, i + 25).map((o) => Promise.all([tap(o.token), tap(o.token)]))));
  }
  for (const [i, [a, b]] of pairs.entries()) {
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.deepStrictEqual(a.body.gotIt, b.body.gotIt);
    const after = row(orders[i].number);
    assert.equal(after.customerConfirmedAt, a.body.gotIt.at);
    assert.equal(after.status, 'Ready');
    assert.equal(after.version, before[i].version);
  }
});

test('FR-C1-13 the log shows POST /api/track/:token/got-it and never the token', () => {
  const out = server.output();
  assert.match(out, /^POST \/api\/track\/:token\/got-it 200$/m);
  assert.match(out, /^POST \/api\/track\/:token\/got-it 422$/m);
  for (const t of tokens) if (t.length >= 8) assert.ok(!out.includes(t), `token ${t} in the server output`);
});
