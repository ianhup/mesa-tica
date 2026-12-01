// OrderStore: orders and their lines (research R4, plan "Accepting an order is one transaction").
import { randomBytes } from 'node:crypto';

const confirmation = (o) => ({
  number: o.number,
  trackingLink: `/track/${o.trackingToken}`,
  status: o.status,
  submittedAt: o.submittedAt,
  total: o.total,
});

export class OrderStore {
  constructor(db) {
    this.db = db;
  }

  // BEGIN IMMEDIATE, work(), COMMIT; ROLLBACK and rethrow on any error. Nothing may await inside.
  transaction(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      if (typeof result?.then === 'function') throw new Error('transaction work must not return a promise');
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  findBySubmission(submissionId) {
    const o = this.db.prepare('SELECT * FROM "Order" WHERE submissionId = ?').get(submissionId);
    return o ? confirmation(o) : null;
  }

  // items are already validated: every dishCode is on the menu. Names and prices come from the
  // dish rows now, not from the customer's device (FR-A3-14, -15). Call inside transaction().
  createOrder(submissionId, items, now) {
    const dish = this.db.prepare('SELECT name, price FROM Dish WHERE code = ?');
    const lines = items.map((i) => ({ ...dish.get(i.dishCode), quantity: i.quantity }));
    const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    const order = this.db
      .prepare(
        `INSERT INTO "Order" (submissionId, trackingToken, submittedAt, status, version, total)
         VALUES (?, ?, ?, 'Received', 1, ?) RETURNING *`,
      )
      .get(submissionId, randomBytes(16).toString('base64url'), now.toISOString(), total);
    const insertLine = this.db.prepare(
      'INSERT INTO OrderLine (orderNumber, dishName, price, quantity) VALUES (?, ?, ?, ?)',
    );
    for (const l of lines) insertLine.run(order.number, l.name, l.price, l.quantity);
    // FR-A5-04, -05: never below 0; a line that can't be taken rolls the whole order back.
    const take = this.db.prepare('UPDATE Dish SET stock = stock - ? WHERE code = ? AND stock >= ?');
    for (const i of items) {
      if (take.run(i.quantity, i.dishCode, i.quantity).changes === 0) throw new Error(`not enough ${i.dishCode} left`);
    }
    return confirmation(order);
  }

  // The board (002 research R7). statusFilter is { statuses, placedSince, newestFirst, orActive }:
  // (status in statuses AND placed since placedSince) OR (orActive AND still active).
  // Lines come from a second query, grouped here.
  listOrders({ statuses, placedSince = null, newestFirst = false, orActive = false }) {
    const order = newestFirst ? 'submittedAt DESC, number DESC' : 'submittedAt, number';
    const rows = this.db
      .prepare(
        `SELECT number, status, version, submittedAt, total, customerConfirmedAt FROM "Order"
         WHERE (status IN (SELECT value FROM json_each(?)) AND submittedAt >= ?)
            OR (? AND status IN ('Received', 'Preparing', 'Ready'))
         ORDER BY ${order}`,
      )
      .all(JSON.stringify(statuses), placedSince?.toISOString() ?? '', orActive ? 1 : 0);
    const lines = new Map(rows.map((o) => [o.number, []]));
    const lineRows = this.db
      .prepare('SELECT orderNumber, dishName, quantity FROM OrderLine WHERE orderNumber IN (SELECT value FROM json_each(?)) ORDER BY id')
      .all(JSON.stringify([...lines.keys()]));
    for (const l of lineRows) lines.get(l.orderNumber).push({ dishName: l.dishName, quantity: l.quantity });
    return rows.map((o) => ({ ...o, lines: lines.get(o.number) }));
  }
}
