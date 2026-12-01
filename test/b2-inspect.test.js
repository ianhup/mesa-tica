// Story B2, inspect an order (plan Test Plan, contracts/staff-api.md GET /api/staff/orders/{number}).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, placeOrder, assertStaffOnly } from './helpers.js';

const MOMENT = '2026-11-30T17:02:00Z'; // Monday 11:02 in Costa Rica: the demo #1 is placed at 11:02
const DEMO_1 = [{ dishCode: 'M1', quantity: 1 }, { dishCode: 'S2', quantity: 1 }, { dishCode: 'D2', quantity: 2 }];

// A fresh server with the demo #1 placed, luis's cookie, and sql(text, ...args) on the temp DB.
async function inspect(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const { number } = await placeOrder(server, DEMO_1);
    const cookie = await signIn(server, 'luis');
    const sql = (text, ...args) => {
      const db = openDb(dataDir);
      db.prepare(text).run(...args);
      db.close();
    };
    const get = (n = number) => staffFetch(server, `/api/staff/orders/${n}`, { cookie });
    const order = async (n = number) => {
      const res = await get(n);
      assert.equal(res.status, 200);
      return res.json();
    };
    await fn({ server, number, sql, get, order });
  } finally {
    await server.close();
  }
}

const change = (sql, number, from, to, employee, at, reason = null) =>
  sql(
    'INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt, reason) VALUES (?, ?, ?, ?, ?, ?)',
    number, from, to, employee, at, reason,
  );

test('FR-B2-01 the order shows its number, time placed, lines with price and subtotal, total and status', async () => {
  await inspect(async ({ number, order }) => {
    const o = await order();
    assert.equal(o.number, number);
    assert.equal(o.placed.label, '11:02');
    assert.match(o.placed.at, /^2026-11-30T17:02:\d\d\.\d{3}Z$/);
    assert.deepStrictEqual(o.lines, [
      { dishName: 'Chicken casado', price: 4500, quantity: 1, subtotal: 4500 },
      { dishName: 'Cheese empanada', price: 1400, quantity: 1, subtotal: 1400 },
      { dishName: 'Iced tea', price: 1000, quantity: 2, subtotal: 2000 },
    ]);
    assert.equal(o.total, 7900);
    assert.equal(o.status, 'Received');
    assert.equal(o.version, 1);
    assert.equal(o.cancellationReason, null);
    assert.deepStrictEqual(o.history, []);
  });
});

test('FR-B2-02 a renamed and repriced dish leaves the saved order as it was', async () => {
  await inspect(async ({ sql, order }) => {
    sql("UPDATE Dish SET name = 'Chicken casado deluxe', price = 4800 WHERE code = 'M1'");
    const o = await order();
    assert.deepStrictEqual(o.lines[0], { dishName: 'Chicken casado', price: 4500, quantity: 1, subtotal: 4500 });
    assert.equal(o.total, 7900);
  });
});

test('FR-B2-03 the history lists every change in order with who and when, also for an employee off the staff', async () => {
  await inspect(async ({ number, sql, order }) => {
    sql('UPDATE "Order" SET status = ?, version = 3 WHERE number = ?', 'Ready', number);
    change(sql, number, 'Received', 'Preparing', 'luis', '2026-11-30T17:10:00.000Z');
    change(sql, number, 'Preparing', 'Ready', 'elena', '2026-11-30T17:25:00.000Z');
    const want = [
      { fromStatus: 'Received', toStatus: 'Preparing', employee: 'Luis', time: { at: '2026-11-30T17:10:00.000Z', label: '11:10' }, reason: null },
      { fromStatus: 'Preparing', toStatus: 'Ready', employee: 'Elena', time: { at: '2026-11-30T17:25:00.000Z', label: '11:25' }, reason: null },
    ];
    let o = await order();
    assert.equal(o.status, 'Ready');
    assert.deepStrictEqual(o.history, want);

    sql("UPDATE Employee SET onStaff = 0 WHERE username = 'elena'");
    o = await order();
    assert.deepStrictEqual(o.history, want);
  });
});

test('FR-B2-04 a cancelled order shows the reason, and its last history entry says who and when', async () => {
  await inspect(async ({ number, sql, order }) => {
    const reason = 'We ran out of rice today. Sorry!';
    sql('UPDATE "Order" SET status = ?, version = 2, cancellationReason = ? WHERE number = ?', 'Cancelled', reason, number);
    change(sql, number, 'Received', 'Cancelled', 'luis', '2026-11-30T17:20:00.000Z', reason);
    const o = await order();
    assert.equal(o.status, 'Cancelled');
    assert.equal(o.cancellationReason, reason);
    assert.deepStrictEqual(o.history.at(-1), {
      fromStatus: 'Received', toStatus: 'Cancelled', employee: 'Luis',
      time: { at: '2026-11-30T17:20:00.000Z', label: '11:20' }, reason,
    });
  });
});

test('404 not_found for an unknown order number and for abc', async () => {
  await inspect(async ({ get }) => {
    for (const n of [999, 'abc', '1.5', '-1']) {
      const res = await get(n);
      assert.equal(res.status, 404, `/api/staff/orders/${n}`);
      assert.equal(await res.text(), '{"reason":"not_found"}');
    }
  });
});

test('FR-B1-07 SC-003 GET /api/staff/orders/1 needs a live staff sign-in', async () => {
  await inspect(async ({ server }) => {
    await assertStaffOnly(server, { method: 'GET', path: '/api/staff/orders/1' });
  });
});
