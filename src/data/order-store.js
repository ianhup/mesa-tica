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

  // The order behind a tracking token, or null (003 research R3). Matches the whole token and reads
  // only what the tracking page may see: never a staff field, the token, the version or a price.
  findByToken(token) {
    const order = this.db
      .prepare(
        `SELECT number, status, submittedAt, total, cancellationReason, customerConfirmedAt
         FROM "Order" WHERE trackingToken = ?`,
      )
      .get(token);
    if (!order) return null;
    const lines = this.db
      .prepare('SELECT dishName, quantity FROM OrderLine WHERE orderNumber = ? ORDER BY id')
      .all(order.number);
    const change = this.db
      .prepare('SELECT changedAt FROM StatusChange WHERE orderNumber = ? ORDER BY id DESC LIMIT 1')
      .get(order.number);
    const note = this.db.prepare('SELECT text, sentAt, handled FROM ProblemNote WHERE orderNumber = ?').get(order.number);
    return {
      number: order.number,
      status: order.status,
      submittedAt: order.submittedAt,
      total: order.total,
      cancellationReason: order.cancellationReason,
      customerConfirmedAt: order.customerConfirmedAt,
      lines: lines.map((l) => ({ dishName: l.dishName, quantity: l.quantity })),
      statusChangedAt: change?.changedAt ?? null,
      note: note ? { text: note.text, sentAt: note.sentAt, handled: note.handled === 1 } : null,
    };
  }

  // The customer's "I got it" (003 research R6): set once, only while Ready. Never touches status or version.
  saveConfirmation(number, at) {
    this.db
      .prepare(`UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ? AND status = 'Ready' AND customerConfirmedAt IS NULL`)
      .run(at.toISOString(), number);
  }

  // The customer's one problem note (003 research R7). text is already trimmed and 1 to 200 characters;
  // the table's UNIQUE and CHECK are 002's backstops. handled keeps its default.
  saveNote(number, text, at) {
    this.db.prepare('INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)').run(number, text, at.toISOString());
  }

  // The board (002 research R7). statusFilter is { statuses, placedSince, newestFirst, orActive }:
  // (status in statuses AND placed since placedSince) OR (orActive AND still active).
  // Lines come from a second query, grouped here. openProblems is the badge count (FR-B4-03).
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
    const { openProblems } = this.db.prepare('SELECT COUNT(*) AS openProblems FROM ProblemNote WHERE handled = 0').get();
    return { orders: rows.map((o) => ({ ...o, lines: lines.get(o.number) })), openProblems };
  }

  // One order with its lines, history and notes (002 B2, B4), or null. The history names the employee
  // whether or not they are still on the staff.
  getOrder(number) {
    const order = this.db
      .prepare('SELECT number, status, version, submittedAt, total, cancellationReason, customerConfirmedAt FROM "Order" WHERE number = ?')
      .get(number);
    if (!order) return null;
    const lines = this.db
      .prepare('SELECT dishName, price, quantity FROM OrderLine WHERE orderNumber = ? ORDER BY id')
      .all(number);
    const history = this.db
      .prepare(
        `SELECT s.fromStatus, s.toStatus, e.displayName AS employee, s.changedAt, s.reason
         FROM StatusChange s JOIN Employee e ON e.username = s.employeeId
         WHERE s.orderNumber = ? ORDER BY s.id`,
      )
      .all(number);
    const notes = this.db
      .prepare(
        `SELECT n.id, n.text, n.sentAt, n.handled, e.displayName AS handledBy, n.handledAt
         FROM ProblemNote n LEFT JOIN Employee e ON e.username = n.handledBy
         WHERE n.orderNumber = ? ORDER BY n.id`,
      )
      .all(number);
    return { ...order, lines, history, notes };
  }

  // Unhandled notes, oldest first (002 research R10, FR-B4-04).
  listProblems() {
    return this.db
      .prepare('SELECT id, orderNumber, text, sentAt FROM ProblemNote WHERE handled = 0 ORDER BY sentAt, id')
      .all();
  }

  // Marks a note handled once (FR-B4-07): { id, handledBy, handledAt, saved } with who and when from
  // the row, saved true only when this call wrote it; null when there is no such note.
  markHandled(noteId, employee, at) {
    const { changes } = this.db
      .prepare('UPDATE ProblemNote SET handled = 1, handledBy = ?, handledAt = ? WHERE id = ? AND handled = 0')
      .run(employee, at.toISOString(), noteId);
    const note = this.db
      .prepare(
        `SELECT n.id, e.displayName AS handledBy, n.handledAt FROM ProblemNote n
         LEFT JOIN Employee e ON e.username = n.handledBy WHERE n.id = ?`,
      )
      .get(noteId);
    return note ? { ...note, saved: changes === 1 } : null;
  }

  // One status change (002 research R5). Call inside transaction() after the version check;
  // the WHERE version is a backstop. reason is saved only on a cancel. Never touches Dish.stock.
  saveStatus(number, version, from, to, reason, employee, at) {
    const cancel = to === 'Cancelled';
    const { changes } = this.db
      .prepare(
        `UPDATE "Order" SET status = ?, version = version + 1,
           cancellationReason = CASE WHEN ? THEN ? ELSE cancellationReason END
         WHERE number = ? AND version = ?`,
      )
      .run(to, cancel ? 1 : 0, cancel ? reason : null, number, version);
    if (changes !== 1) throw new Error(`order ${number} is not at version ${version}`);
    this.db
      .prepare(
        'INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt, reason) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(number, from, to, employee, at.toISOString(), cancel ? reason : null);
  }
}
