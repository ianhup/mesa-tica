// Story B3, status changes (plan Test Plan). Schema tests first (T069).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb } from './helpers.js';

const CHECK = /CHECK constraint failed/;
const FK = /FOREIGN KEY constraint failed/;

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  db.prepare(
    `INSERT INTO "Order" (number, submissionId, trackingToken, submittedAt, total)
     VALUES (1, 'schema-test-order-1', 'schema-token-1', '2026-11-30T17:00:00.000Z', 4500)`,
  ).run();
  return db;
}

const addChange = (db, { orderNumber = 1, from = 'Received', to, employeeId = 'luis', reason = null }) =>
  db.prepare(
    `INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt, reason)
     VALUES (?, ?, ?, ?, '2026-11-30T17:10:00.000Z', ?)`,
  ).run(orderNumber, from, to, employeeId, reason);

test('data-model StatusChange.reason: a cancel needs a reason and any other move has none', () => {
  const db = schemaDb();
  assert.throws(() => addChange(db, { to: 'Cancelled', reason: null }), CHECK);
  assert.throws(() => addChange(db, { to: 'Preparing', reason: 'why' }), CHECK);
  addChange(db, { to: 'Preparing' });
  addChange(db, { from: 'Preparing', to: 'Cancelled', reason: 'We ran out of fish today' });
  db.close();
});

test('data-model StatusChange: an unknown orderNumber or employeeId is refused by its foreign key', () => {
  const db = schemaDb();
  assert.throws(() => addChange(db, { orderNumber: 999, to: 'Preparing' }), FK);
  assert.throws(() => addChange(db, { employeeId: 'nobody', to: 'Preparing' }), FK);
  db.close();
});

// --- B3 status changes (T098; contracts/staff-api.md POST /api/staff/orders/{number}/status) ---
// Imported as a namespace so the schema tests above still run before canChange exists.
import * as controller from '../src/staff/staff-controller.js';
import { before, after, afterEach } from 'node:test';
import { startServer, signIn, staffFetch, placeOrder, assertStaffOnly } from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z';
const STATUSES = ['Received', 'Preparing', 'Ready', 'Collected', 'Cancelled'];
const NEXT = { Received: 'Preparing', Preparing: 'Ready', Ready: 'Collected' };
const REASON = 'We ran out of fish today';
const LINE = [{ dishCode: 'M2', quantity: 1 }];
// The allowed moves, written out here and not taken from the code under test (SC-005).
const ALLOWED = new Set(['Received>Preparing', 'Preparing>Ready', 'Ready>Collected', 'Received>Cancelled', 'Preparing>Cancelled', 'Ready>Cancelled']);

let server;
let luis;
let elena;

before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('UPDATE Dish SET stock = 999'); // SC-004 alone places 100 orders
  db.close();
  server = await startServer({ dataDir, now: MOMENT });
  await placeOrder(server, LINE); // #1, for assertStaffOnly
  luis = await signIn(server, 'luis');
  elena = await signIn(server, 'elena');
});
after(() => server?.close());

// SC-005: after every test, each order's history follows only allowed moves, from Received to its status.
afterEach(() => {
  if (server) checkHistories();
});

function checkHistories() {
  const db = openDb(server.dataDir);
  try {
    for (const o of db.prepare('SELECT number, status FROM "Order"').all()) {
      const rows = db.prepare('SELECT fromStatus, toStatus FROM StatusChange WHERE orderNumber = ? ORDER BY id').all(o.number);
      let at = 'Received';
      for (const r of rows) {
        assert.equal(r.fromStatus, at, `SC-005 order ${o.number} history jumps`);
        assert.ok(ALLOWED.has(`${r.fromStatus}>${r.toStatus}`), `SC-005 order ${o.number} ${r.fromStatus} → ${r.toStatus}`);
        at = r.toStatus;
      }
      assert.equal(at, o.status, `SC-005 order ${o.number} status and history disagree`);
    }
  } finally {
    db.close();
  }
}

test('SC-005 from every status only lifecycle moves are saved, and the history check catches any other', async () => {
  const { number } = await placeOrder(server, LINE);
  for (const from of ['Received', 'Preparing', 'Ready', 'Collected']) {
    for (const to of STATUSES) {
      if (ALLOWED.has(`${from}>${to}`)) continue;
      const { version } = await getOrder(number);
      assert.notEqual((await post(number, { version, to, reason: REASON })).status, 200, `${from} → ${to}`);
    }
    checkHistories();
    if (NEXT[from]) {
      const { version } = await getOrder(number);
      assert.equal((await post(number, { version, to: NEXT[from] })).status, 200);
    }
  }
  // The check itself: a backward move written straight into the DB is caught.
  const db = openDb(server.dataDir);
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt) VALUES (?, 'Collected', 'Preparing', 'luis', '2026-11-30T17:40:00.000Z')`)
    .run(number);
  try {
    assert.throws(checkHistories, /SC-005/);
  } finally {
    db.prepare('DELETE FROM StatusChange WHERE id = ?').run(lastInsertRowid);
    db.close();
  }
});

const post = (number, body, cookie = luis) =>
  staffFetch(server, `/api/staff/orders/${number}/status`, { method: 'POST', cookie, body });
const getOrder = async (number) => (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
const clock = async () => (await (await staffFetch(server, '/api/staff/orders', { cookie: luis })).json()).updated.at;

// The order's saved row and its history count, straight from the DB.
function saved(number) {
  const db = openDb(server.dataDir);
  try {
    return {
      ...db.prepare('SELECT status, version, cancellationReason FROM "Order" WHERE number = ?').get(number),
      changes: db.prepare('SELECT count(*) AS n FROM StatusChange WHERE orderNumber = ?').get(number).n,
    };
  } finally {
    db.close();
  }
}

// Moves the order one step on its current version and expects 200.
async function move(number, to, { cookie = luis, reason = REASON } = {}) {
  const { version } = await getOrder(number);
  const res = await post(number, { version, to, ...(to === 'Cancelled' ? { reason } : {}) }, cookie);
  assert.equal(res.status, 200, `move #${number} to ${to}: ${await res.clone().text()}`);
  return res.json();
}

// A new order at the given status, reached through allowed moves.
const PATHS = {
  Received: [],
  Preparing: ['Preparing'],
  Ready: ['Preparing', 'Ready'],
  Collected: ['Preparing', 'Ready', 'Collected'],
  Cancelled: ['Cancelled'],
};
async function orderAt(status) {
  const { number } = await placeOrder(server, LINE);
  for (const to of PATHS[status]) await move(number, to);
  return number;
}

// The answer canChange and the route give for from → to with a good reason.
function expected(from, to) {
  if (from === 'Collected' || from === 'Cancelled') return { reason: 'final' };
  if (to === 'Cancelled' || to === NEXT[from]) return null;
  return { reason: 'not_allowed', from, to, next: NEXT[from] };
}

test('FR-B3-01 FR-B3-02 canChange allows only the three forward moves and the three cancels', () => {
  assert.equal(typeof controller.canChange, 'function', 'canChange is exported');
  let allowed = 0;
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      const want = expected(from, to);
      if (!want) allowed++;
      assert.deepStrictEqual(controller.canChange(from, to, REASON), want, `${from} → ${to}`);
    }
  }
  assert.equal(allowed, 6); // Received → Preparing, Preparing → Ready, Ready → Collected, and three cancels
});

test('FR-B3-01 FR-B3-02 the route saves only the allowed pairs; the others get 422 and save nothing', async () => {
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      const number = await orderAt(from);
      const was = saved(number);
      const res = await post(number, { version: was.version, to, reason: REASON });
      const want = expected(from, to);
      if (want) {
        assert.equal(res.status, 422, `${from} → ${to}`);
        assert.deepStrictEqual(await res.json(), want, `${from} → ${to}`);
        assert.deepStrictEqual(saved(number), was, `${from} → ${to} saved something`);
      } else {
        assert.equal(res.status, 200, `${from} → ${to}`);
        const body = await res.json();
        assert.equal(body.status, to);
        assert.equal(saved(number).status, to);
      }
    }
  }
});

test('FR-B3-03 moves in the order answer follow the order lifecycle table', async () => {
  const table = {
    Received: ['Preparing', 'Cancelled'],
    Preparing: ['Ready', 'Cancelled'],
    Ready: ['Collected', 'Cancelled'],
    Collected: [],
    Cancelled: [],
  };
  for (const status of STATUSES) {
    assert.deepStrictEqual(controller.moves(status), table[status], `moves(${status})`);
    const order = await getOrder(await orderAt(status));
    assert.deepStrictEqual(order.moves, table[status], `GET moves on ${status}`);
  }
});

test('FR-B3-04 FR-B3-05 a cancel needs a trimmed reason of 1 to 200 characters, which is saved trimmed', async () => {
  const number = await orderAt('Preparing');
  const was = saved(number);
  for (const [reason, code] of [[undefined, 'reason_required'], ['', 'reason_required'], ['   ', 'reason_required'], [` ${'a'.repeat(201)} `, 'reason_too_long']]) {
    const res = await post(number, { version: was.version, to: 'Cancelled', ...(reason === undefined ? {} : { reason }) });
    assert.equal(res.status, 422, `reason ${JSON.stringify(reason)}`);
    assert.deepStrictEqual(await res.json(), { reason: code });
    assert.deepStrictEqual(saved(number), was, 'a refused cancel saved something');
  }
  const ok = `  ${'b'.repeat(200)}  `;
  const res = await post(number, { version: was.version, to: 'Cancelled', reason: ok });
  assert.equal(res.status, 200);
  assert.equal(saved(number).cancellationReason, 'b'.repeat(200));
  assert.equal((await res.json()).history.at(-1).reason, 'b'.repeat(200));
});

test('FR-B3-06 SC-006 each saved change adds one StatusChange with the session employee and the server time', async () => {
  const { number } = await placeOrder(server, LINE);
  const steps = [['Preparing', luis, 'luis'], ['Ready', elena, 'elena'], ['Cancelled', luis, 'luis']];
  for (const [i, [to, cookie, who]] of steps.entries()) {
    const from = saved(number);
    const t0 = await clock();
    const res = await post(number, { version: from.version, to, reason: REASON, employee: who === 'luis' ? 'elena' : 'luis' }, cookie);
    assert.equal(res.status, 200);
    const t1 = await clock();
    const db = openDb(server.dataDir);
    const rows = db.prepare('SELECT * FROM StatusChange WHERE orderNumber = ? ORDER BY id').all(number);
    db.close();
    assert.equal(rows.length, i + 1);
    const row = rows.at(-1);
    assert.equal(row.fromStatus, from.status);
    assert.equal(row.toStatus, to);
    assert.equal(row.employeeId, who, 'the employee comes from the session, not the body');
    assert.ok(row.changedAt >= t0 && row.changedAt <= t1, `changedAt ${row.changedAt} not between ${t0} and ${t1}`);
    assert.equal(row.reason, to === 'Cancelled' ? REASON : null);
  }
});

test('FR-B3-07 each save adds 1 to the version, and an old version gets 409', async () => {
  const { number } = await placeOrder(server, LINE);
  assert.equal(saved(number).version, 1);
  assert.equal((await move(number, 'Preparing')).version, 2);
  assert.equal(saved(number).version, 2);
  assert.equal((await move(number, 'Ready')).version, 3);
  const res = await post(number, { version: 2, to: 'Collected' });
  assert.equal(res.status, 409);
  assert.equal(saved(number).version, 3);
});

test('FR-B3-08 two changes on the same version: one 200, one 409, and exactly one StatusChange', async () => {
  const { number } = await placeOrder(server, LINE);
  const answers = await Promise.all([
    post(number, { version: 1, to: 'Preparing' }, luis),
    post(number, { version: 1, to: 'Cancelled', reason: REASON }, elena),
  ]);
  assert.deepStrictEqual(answers.map((r) => r.status).sort(), [200, 409]);
  assert.equal(saved(number).changes, 1);
});

test('FR-B3-09 FR-B3-10 FR-B3-11 the 409 holds the current order and history; nothing changes; a new choice is checked again', async () => {
  const { number } = await placeOrder(server, LINE);
  await move(number, 'Preparing', { cookie: elena });
  const was = saved(number);
  const res = await post(number, { version: 1, to: 'Preparing' }, luis);
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.reason, 'conflict');
  assert.deepStrictEqual(body.order, await getOrder(number), 'the 409 order is the full getOrder answer');
  const last = body.order.history.at(-1);
  assert.equal(last.employee, 'Elena');
  assert.equal(last.toStatus, 'Preparing');
  assert.match(last.time.label, /^\d\d:\d\d$/);
  assert.deepStrictEqual(saved(number), was, 'FR-B3-09 the refused request changed the DB');
  // FR-B3-10: the winner's status and version stay.
  const now = await getOrder(number);
  assert.equal(now.status, 'Preparing');
  assert.equal(now.version, 2);
  // FR-B3-11: a new change on the current version is accepted.
  assert.equal((await post(number, { version: 2, to: 'Ready' }, luis)).status, 200);

  // FR-B3-11: after the other person cancelled, the wanted move is final.
  const other = await orderAt('Preparing');
  await move(other, 'Cancelled', { cookie: elena });
  const conflict = await post(other, { version: 2, to: 'Ready' }, luis);
  assert.equal(conflict.status, 409);
  const current = (await conflict.json()).order;
  assert.equal(current.status, 'Cancelled');
  assert.equal(current.cancellationReason, REASON);
  assert.deepStrictEqual(current.moves, []);
  const again = await post(other, { version: current.version, to: 'Ready' }, luis);
  assert.equal(again.status, 422);
  assert.deepStrictEqual(await again.json(), { reason: 'final' });
});

test('400 bad_request for a version that is not a whole number or an unknown to; 404 for an unknown order', async () => {
  const { number } = await placeOrder(server, LINE);
  for (const body of [{ version: 1.5, to: 'Preparing' }, { version: '1', to: 'Preparing' }, { to: 'Preparing' },
    { version: 1, to: 'Done' }, { version: 1, to: 'preparing' }, { version: 1 }, [1], 'nope']) {
    const res = await post(number, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(await res.text(), '{"reason":"bad_request"}');
  }
  assert.equal(saved(number).changes, 0);
  for (const n of [999999, 'abc']) {
    const res = await post(n, { version: 1, to: 'Preparing' });
    assert.equal(res.status, 404, `order ${n}`);
    assert.equal(await res.text(), '{"reason":"not_found"}');
  }
});

test('FR-A5-09 (001) a cancel gives back no stock', async () => {
  const stock = () => {
    const db = openDb(server.dataDir);
    const n = db.prepare("SELECT stock FROM Dish WHERE code = 'M2'").get().stock;
    db.close();
    return n;
  };
  const { number } = await placeOrder(server, LINE);
  const before = stock();
  await move(number, 'Cancelled');
  assert.equal(stock(), before);
});

test('SC-004 100 times two employees on the same version: one 200 and one 409 with the current state', async () => {
  for (let i = 0; i < 100; i++) {
    const { number } = await placeOrder(server, LINE);
    const [a, b] = await Promise.all([
      post(number, { version: 1, to: 'Preparing' }, luis),
      post(number, { version: 1, to: 'Cancelled', reason: REASON }, elena),
    ]);
    const statuses = [a.status, b.status].sort();
    assert.deepStrictEqual(statuses, [200, 409], `run ${i}`);
    const [won, lost] = a.status === 200 ? [a, b] : [b, a];
    const winner = await won.json();
    const loser = await lost.json();
    assert.equal(loser.reason, 'conflict');
    assert.equal(loser.order.status, winner.status, `run ${i}`);
    assert.equal(loser.order.version, 2, `run ${i}`);
    assert.equal(saved(number).changes, 1, `run ${i}`);
  }
});

test('FR-B1-07 FR-B1-21 SC-003 the status route needs a live staff sign-in from this site', async () => {
  await assertStaffOnly(server, { method: 'POST', path: '/api/staff/orders/1/status', body: { version: 1, to: 'Preparing' } });
});
