// Story B1, the board (plan Test Plan, contracts/staff-api.md GET /api/staff/orders).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, placeOrder } from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const ZONE = 'America/Costa_Rica';
const DEMO_1 = [{ dishCode: 'M1', quantity: 1 }, { dishCode: 'S2', quantity: 1 }, { dishCode: 'D2', quantity: 2 }];
const ONE = [{ dishCode: 'M2', quantity: 1 }];

// A fresh server and luis's cookie for one test. set(number, columns) writes "Order" rows.
async function board(fn, env) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT, env });
  try {
    const cookie = await signIn(server, 'luis');
    const set = (number, cols) => {
      const db = openDb(dataDir);
      const keys = Object.keys(cols);
      db.prepare(`UPDATE "Order" SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE number = ?`).run(...Object.values(cols), number);
      db.close();
    };
    const list = async (filter) => {
      const res = await staffFetch(server, `/api/staff/orders${filter === undefined ? '' : `?filter=${filter}`}`, { cookie });
      assert.equal(res.status, 200, `filter ${filter}`);
      return res.json();
    };
    const numbers = async (filter) => (await list(filter)).orders.map((o) => o.number);
    const place = async (lines = ONE) => (await placeOrder(server, lines)).number;
    await fn({ server, cookie, set, list, numbers, place });
  } finally {
    await server.close();
  }
}

test('FR-B1-08 FR-B1-10 filter defaults to active, accepts the four filters and refuses anything else', async () => {
  await board(async ({ server, cookie, list }) => {
    assert.equal((await list()).filter, 'active');
    for (const f of ['active', 'collected', 'cancelled', 'all']) assert.equal((await list(f)).filter, f);
    for (const f of ['done', 'ACTIVE', '', 'active%20']) {
      const res = await staffFetch(server, `/api/staff/orders?filter=${f}`, { cookie });
      assert.equal(res.status, 400, `filter=${f}`);
      assert.equal(await res.text(), '{"reason":"bad_request"}');
    }
  });
});

test('FR-B1-09 active orders list oldest first by time placed, then lower number first', async () => {
  await board(async ({ set, numbers, place }) => {
    const [a, b, c, d] = [await place(), await place(), await place(), await place()];
    set(c, { submittedAt: '2026-11-30T17:02:00.000Z' });
    set(a, { submittedAt: '2026-11-30T17:05:00.000Z' });
    set(b, { submittedAt: '2026-11-30T17:09:00.000Z' });
    set(d, { submittedAt: '2026-11-30T17:05:00.000Z' });
    assert.deepStrictEqual(await numbers('active'), [c, a, d, b]);
  });
});

test('FR-B1-10 collected, cancelled and all list newest first, ties higher number first', async () => {
  await board(async ({ set, numbers, place }) => {
    const [p, q, r] = [await place(), await place(), await place()];
    for (const status of ['Collected', 'Cancelled']) {
      set(p, { status, submittedAt: '2026-11-30T17:09:00.000Z' });
      set(q, { status, submittedAt: '2026-11-30T17:02:00.000Z' });
      set(r, { status, submittedAt: '2026-11-30T17:09:00.000Z' });
      assert.deepStrictEqual(await numbers(status.toLowerCase()), [r, p, q], status);
      assert.deepStrictEqual(await numbers('all'), [r, p, q], `all with ${status}`);
    }
  });
});

test('FR-B1-11 FR-B1-18 yesterday\'s active order stays on the board and yesterday\'s collected one does not', async () => {
  await board(async ({ set, numbers, place }) => {
    const [nine, ten, today] = [await place(), await place(), await place()];
    set(nine, { status: 'Collected', submittedAt: '2026-11-30T02:55:00.000Z' }); // 29 Nov 20:55
    set(ten, { status: 'Preparing', submittedAt: '2026-11-30T02:56:00.000Z' });
    set(today, { status: 'Collected' });
    assert.deepStrictEqual(await numbers('active'), [ten]);
    assert.deepStrictEqual(await numbers('collected'), [today]);
    assert.deepStrictEqual(await numbers('all'), [today, ten]);
    assert.deepStrictEqual(await numbers('cancelled'), []);
  });
});

test('FR-B1-13 an order whose status changes leaves active and joins collected on the next request', async () => {
  await board(async ({ set, numbers, place }) => {
    const n = await place();
    assert.deepStrictEqual(await numbers('active'), [n]);
    assert.deepStrictEqual(await numbers('collected'), []);
    set(n, { status: 'Collected' });
    assert.deepStrictEqual(await numbers('active'), []);
    assert.deepStrictEqual(await numbers('collected'), [n]);
  });
});

test('FR-B1-12 each card has number, status, version, placed, lines of dishName and quantity, and total', async () => {
  await board(async ({ list, place }) => {
    const n = await place(DEMO_1);
    const { orders } = await list('active');
    assert.equal(orders.length, 1);
    const o = orders[0];
    assert.equal(o.number, n);
    assert.equal(o.status, 'Received');
    assert.equal(o.version, 1);
    assert.match(o.placed.at, /^2026-11-30T17:30:\d\d\.\d{3}Z$/);
    assert.equal(o.placed.label, '11:30');
    assert.deepStrictEqual(o.lines, [
      { dishName: 'Chicken casado', quantity: 1 },
      { dishName: 'Cheese empanada', quantity: 1 },
      { dishName: 'Iced tea', quantity: 2 },
    ]);
    assert.equal(o.total, 7900);
    assert.equal(o.customerConfirmed, null);
    for (const key of ['trackingToken', 'trackingLink', 'submissionId', 'cancellationReason']) assert.ok(!(key in o), key);
  });
});

test('FR-B1-14 updated is the server clock as a Time', async () => {
  await board(async ({ list }) => {
    const { updated } = await list();
    assert.equal(updated.label, '11:30');
    const at = Date.parse(updated.at);
    assert.ok(at >= Date.parse(MOMENT) && at < Date.parse(MOMENT) + 60e3, updated.at);
  });
});

test('FR-B2-06 FR-B2-07 timeLabel gives HH:MM today, Yesterday HH:MM, else D Mon HH:MM, in restaurant time', async () => {
  const { timeLabel, todayIn, midnightIn, time } = await import('../src/time.js');
  const now = new Date(MOMENT);
  assert.equal(timeLabel(new Date('2026-11-30T17:02:00Z'), now, ZONE), '11:02');
  assert.equal(timeLabel(new Date('2026-11-30T02:55:00Z'), now, ZONE), 'Yesterday 20:55');
  assert.equal(timeLabel(new Date('2026-11-28T02:55:00Z'), now, ZONE), '27 Nov 20:55');
  assert.deepStrictEqual(time(new Date('2026-11-30T17:02:00Z'), now, ZONE), { at: '2026-11-30T17:02:00.000Z', label: '11:02' });

  const late = new Date('2026-12-01T05:59:00Z'); // 23:59 on 30 Nov in Costa Rica
  assert.equal(timeLabel(new Date('2026-11-30T06:00:00Z'), late, ZONE), '00:00');
  assert.equal(timeLabel(new Date('2026-11-30T05:59:00Z'), late, ZONE), 'Yesterday 23:59');
  assert.equal(todayIn(ZONE, late), '2026-11-30');
  assert.equal(midnightIn(ZONE, late).toISOString(), '2026-11-30T06:00:00.000Z');
  assert.equal(todayIn(ZONE, new Date('2026-12-01T06:00:00Z')), '2026-12-01');
  assert.equal(midnightIn(ZONE, new Date('2026-12-01T06:00:00Z')).toISOString(), '2026-12-01T06:00:00.000Z');
});

test('FR-B2-06 FR-B2-07 the board labels are the same with the server under TZ=Asia/Tokyo', async () => {
  await board(async ({ set, list, place }) => {
    const [a, b, c] = [await place(), await place(), await place()];
    set(a, { submittedAt: '2026-11-30T17:02:00.000Z' });
    set(b, { submittedAt: '2026-11-30T02:55:00.000Z' });
    set(c, { submittedAt: '2026-11-28T02:55:00.000Z' });
    const labels = (await list('active')).orders.map((o) => [o.number, o.placed.label]);
    assert.deepStrictEqual(labels, [[c, '27 Nov 20:55'], [b, 'Yesterday 20:55'], [a, '11:02']]);
  }, { TZ: 'Asia/Tokyo' });
});
