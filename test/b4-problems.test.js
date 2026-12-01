// Story B4, problem notes (plan Test Plan). Schema tests first (T070).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb } from './helpers.js';

const CHECK = /CHECK constraint failed/;

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  const add = db.prepare(
    `INSERT INTO "Order" (number, submissionId, trackingToken, submittedAt, total)
     VALUES (?, ?, ?, '2026-11-30T17:00:00.000Z', 4500)`,
  );
  for (let n = 1; n <= 10; n++) add.run(n, `schema-test-order-${n}`, `schema-token-${n}`);
  return db;
}

const addNote = (db, orderNumber, text = 'One iced tea was missing', handled = {}) => {
  const cols = ['orderNumber', 'text', 'sentAt', ...Object.keys(handled)];
  const values = [orderNumber, text, '2026-11-30T17:40:00.000Z', ...Object.values(handled)];
  return db.prepare(`INSERT INTO ProblemNote (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...values);
};

test('data-model ProblemNote.orderNumber: a second note on the same order is refused', () => {
  const db = schemaDb();
  addNote(db, 1);
  assert.throws(() => addNote(db, 1, 'Another one'), /UNIQUE constraint failed/);
  db.close();
});

test('data-model ProblemNote.text: empty, only spaces and 201 characters are refused, 200 are accepted', () => {
  const db = schemaDb();
  assert.throws(() => addNote(db, 1, ''), CHECK);
  assert.throws(() => addNote(db, 1, '   '), CHECK);
  assert.throws(() => addNote(db, 1, 'a'.repeat(201)), CHECK);
  addNote(db, 1, 'a'.repeat(200));
  db.close();
});

test('data-model ProblemNote: handled 1 needs handledBy and handledAt, handled 0 has neither, and a new note is unhandled', () => {
  const db = schemaDb();
  const at = '2026-11-30T17:45:00.000Z';
  assert.throws(() => addNote(db, 1, 'x', { handled: 1 }), CHECK);
  assert.throws(() => addNote(db, 1, 'x', { handled: 1, handledBy: 'luis' }), CHECK);
  assert.throws(() => addNote(db, 1, 'x', { handled: 1, handledAt: at }), CHECK);
  assert.throws(() => addNote(db, 1, 'x', { handled: 0, handledBy: 'luis' }), CHECK);
  assert.throws(() => addNote(db, 1, 'x', { handled: 0, handledAt: at }), CHECK);
  addNote(db, 2, 'x', { handled: 1, handledBy: 'luis', handledAt: at });
  addNote(db, 3);
  assert.equal(db.prepare('SELECT handled FROM ProblemNote WHERE orderNumber = 3').get().handled, 0);
  db.close();
});

// --- B4 pickups and problem notes (T108; contracts/staff-api.md "GET /api/staff/problems" and
// "POST /api/staff/problems/{id}/handled") ---
import { startServer, signIn, staffFetch, placeOrder, assertStaffOnly } from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const LINE = [{ dishCode: 'M2', quantity: 1 }];
const REASON = 'We ran out of fish today';

// A fresh server, luis's and elena's cookies, sql(text, ...args) on the temp DB, and small helpers.
async function problems(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const luis = await signIn(server, 'luis');
    const elena = await signIn(server, 'elena');
    const sql = (text, ...args) => {
      const db = openDb(dataDir);
      try {
        const s = db.prepare(text);
        return /^\s*SELECT/i.test(text) ? s.all(...args).map((r) => ({ ...r })) : s.run(...args);
      } finally {
        db.close();
      }
    };
    const order = async () => (await placeOrder(server, LINE)).number;
    const get = async (urlPath, cookie = luis) => {
      const res = await staffFetch(server, urlPath, { cookie });
      assert.equal(res.status, 200, urlPath);
      return res.json();
    };
    const move = async (number, to, cookie = luis) => {
      const { version } = await get(`/api/staff/orders/${number}`);
      const res = await staffFetch(server, `/api/staff/orders/${number}/status`, {
        method: 'POST', cookie, body: { version, to, reason: to === 'Cancelled' ? REASON : undefined },
      });
      assert.equal(res.status, 200, `move #${number} to ${to}`);
    };
    const note = (orderNumber, text, sentAt = '2026-11-30T17:05:00.000Z') =>
      Number(sql('INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)', orderNumber, text, sentAt).lastInsertRowid);
    const handle = (id, cookie = luis) => staffFetch(server, `/api/staff/problems/${id}/handled`, { method: 'POST', cookie });
    await fn({ server, luis, elena, sql, order, get, move, note, handle });
  } finally {
    await server.close();
  }
}

const boardOrder = (board, number) => board.orders.find((o) => o.number === number);

test('FR-B4-01 a pickup tap shows as a Time on a Ready order, and null on a Received or Cancelled one', async () => {
  await problems(async ({ sql, order, get, move }) => {
    const ready = await order();
    const received = await order();
    const cancelled = await order();
    await move(ready, 'Preparing');
    await move(ready, 'Ready');
    await move(cancelled, 'Cancelled');
    for (const n of [ready, received, cancelled]) {
      sql('UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ?', '2026-11-30T17:20:00.000Z', n);
    }
    const tapped = { at: '2026-11-30T17:20:00.000Z', label: '11:20' };
    const active = await get('/api/staff/orders?filter=active');
    assert.deepStrictEqual(boardOrder(active, ready).customerConfirmed, tapped);
    assert.deepStrictEqual((await get(`/api/staff/orders/${ready}`)).customerConfirmed, tapped);
    assert.equal(boardOrder(active, received).customerConfirmed, null);
    assert.equal((await get(`/api/staff/orders/${received}`)).customerConfirmed, null);
    assert.equal(boardOrder(await get('/api/staff/orders?filter=cancelled'), cancelled).customerConfirmed, null);
    assert.equal((await get(`/api/staff/orders/${cancelled}`)).customerConfirmed, null);
  });
});

test('FR-B4-02 a pickup tap leaves status and version as they were, and staff can still mark the order Collected', async () => {
  await problems(async ({ sql, order, get, move }) => {
    const n = await order();
    await move(n, 'Preparing');
    await move(n, 'Ready');
    const before = await get(`/api/staff/orders/${n}`);
    sql('UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ?', '2026-11-30T17:20:00.000Z', n);
    const after = await get(`/api/staff/orders/${n}`);
    assert.equal(after.status, 'Ready');
    assert.equal(after.version, before.version);
    await move(n, 'Collected');
    assert.equal((await get(`/api/staff/orders/${n}`)).status, 'Collected');
  });
});

test('FR-B4-03 openProblems on the board counts the unhandled notes, and is 0 with none', async () => {
  await problems(async ({ sql, order, get, note }) => {
    assert.equal((await get('/api/staff/orders')).openProblems, 0);
    const [a, b, c] = [await order(), await order(), await order()];
    note(a, 'One iced tea was missing');
    note(b, 'The rice was cold');
    note(c, 'No napkins');
    sql("UPDATE ProblemNote SET handled = 1, handledBy = 'elena', handledAt = '2026-11-30T17:10:00.000Z' WHERE orderNumber = ?", c);
    for (const filter of ['active', 'collected', 'cancelled', 'all']) {
      assert.equal((await get(`/api/staff/orders?filter=${filter}`)).openProblems, 2, filter);
    }
  });
});

test('FR-B4-04 the problems list holds only unhandled notes, oldest first by sentAt then id', async () => {
  await problems(async ({ sql, order, get, note }) => {
    assert.deepStrictEqual(await get('/api/staff/problems'), { notes: [] });
    const [a, b, c, d] = [await order(), await order(), await order(), await order()];
    const late = note(a, 'Late one', '2026-11-30T17:15:00.000Z');
    const first = note(b, 'First of two at 11:05', '2026-11-30T17:05:00.000Z');
    const second = note(c, 'Second of two at 11:05', '2026-11-30T17:05:00.000Z');
    note(d, 'Handled already', '2026-11-30T17:00:00.000Z');
    sql("UPDATE ProblemNote SET handled = 1, handledBy = 'elena', handledAt = '2026-11-30T17:10:00.000Z' WHERE orderNumber = ?", d);
    assert.deepStrictEqual(await get('/api/staff/problems'), {
      notes: [
        { id: first, orderNumber: b, text: 'First of two at 11:05', sent: { at: '2026-11-30T17:05:00.000Z', label: '11:05' } },
        { id: second, orderNumber: c, text: 'Second of two at 11:05', sent: { at: '2026-11-30T17:05:00.000Z', label: '11:05' } },
        { id: late, orderNumber: a, text: 'Late one', sent: { at: '2026-11-30T17:15:00.000Z', label: '11:15' } },
      ],
    });
  });
});

test('FR-B4-05 the opened order lists its note, handled or not, with who and when once handled', async () => {
  await problems(async ({ order, get, note, handle }) => {
    const n = await order();
    assert.deepStrictEqual((await get(`/api/staff/orders/${n}`)).notes, []);
    const id = note(n, 'One iced tea was missing');
    const sent = { at: '2026-11-30T17:05:00.000Z', label: '11:05' };
    assert.deepStrictEqual((await get(`/api/staff/orders/${n}`)).notes, [
      { id, text: 'One iced tea was missing', sent, handled: false, handledBy: null, handledTime: null },
    ]);
    const res = await handle(id);
    assert.equal(res.status, 200);
    const { handledTime } = await res.json();
    assert.deepStrictEqual((await get(`/api/staff/orders/${n}`)).notes, [
      { id, text: 'One iced tea was missing', sent, handled: true, handledBy: 'Luis', handledTime },
    ]);
  });
});

test('FR-B4-06 SC-006 marking a note handled saves handled, the session employee and the server time', async () => {
  await problems(async ({ sql, order, note, handle }) => {
    const id = note(await order(), 'One iced tea was missing');
    const res = await handle(id);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepStrictEqual(Object.keys(body).sort(), ['handledBy', 'handledTime', 'id']);
    assert.equal(body.id, id);
    assert.equal(body.handledBy, 'Luis');
    assert.match(body.handledTime.at, /^2026-11-30T17:3\d:\d\d\.\d{3}Z$/);
    assert.match(body.handledTime.label, /^11:3\d$/);
    const [row] = sql('SELECT handled, handledBy, handledAt FROM ProblemNote WHERE id = ?', id);
    assert.deepStrictEqual(row, { handled: 1, handledBy: 'luis', handledAt: body.handledTime.at });
  });
});

test('FR-B4-07 two marks at once: one 200, one 409 already_handled naming the first, and the row is written once', async () => {
  await problems(async ({ sql, order, note, handle, luis, elena }) => {
    const id = note(await order(), 'One iced tea was missing');
    sql('CREATE TABLE NoteWrite (id INTEGER)');
    sql('CREATE TRIGGER count_note_writes AFTER UPDATE ON ProblemNote BEGIN INSERT INTO NoteWrite VALUES (NEW.id); END');
    const answers = await Promise.all([handle(id, luis), handle(id, elena)]);
    const statuses = answers.map((r) => r.status).sort();
    assert.deepStrictEqual(statuses, [200, 409]);
    const won = await answers.find((r) => r.status === 200).json();
    const lost = await answers.find((r) => r.status === 409).json();
    assert.deepStrictEqual(lost, { reason: 'already_handled', handledBy: won.handledBy, handledTime: won.handledTime });
    assert.deepStrictEqual(sql('SELECT id FROM NoteWrite'), [{ id }]);
    const [row] = sql('SELECT handledBy, handledAt FROM ProblemNote WHERE id = ?', id);
    assert.equal(row.handledAt, won.handledTime.at);
    assert.equal({ luis: 'Luis', elena: 'Elena' }[row.handledBy], won.handledBy);

    const again = await handle(id, elena);
    assert.equal(again.status, 409);
    assert.deepStrictEqual(await again.json(), lost);
  });
});

test('FR-B4-09 the handled mark is stored, and no customer answer holds handledBy or handledAt', async () => {
  await problems(async ({ server, sql, order, note, handle }) => {
    const id = note(await order(), 'One iced tea was missing');
    assert.equal((await handle(id)).status, 200);
    assert.equal(sql('SELECT handled FROM ProblemNote WHERE id = ?', id)[0].handled, 1);
    const menu = await (await fetch(`${server.baseUrl}/api/menu`)).text();
    const placed = JSON.stringify(await placeOrder(server, LINE));
    for (const text of [menu, placed]) {
      assert.doesNotMatch(text, /handledBy|handledAt|handledTime|Luis/);
    }
  });
});

test('edge case: a note on an order cancelled afterwards stays in the list until handled', async () => {
  await problems(async ({ order, get, move, note, handle }) => {
    const n = await order();
    const id = note(n, 'One iced tea was missing');
    await move(n, 'Cancelled');
    assert.deepStrictEqual((await get('/api/staff/problems')).notes.map((x) => x.id), [id]);
    assert.equal((await get('/api/staff/orders')).openProblems, 1);
    assert.equal((await handle(id)).status, 200);
    assert.deepStrictEqual(await get('/api/staff/problems'), { notes: [] });
    assert.equal((await get('/api/staff/orders')).openProblems, 0);
  });
});

test('404 not_found for an unknown note', async () => {
  await problems(async ({ handle }) => {
    for (const id of [999, 'abc', '1.5', '-1']) {
      const res = await handle(id);
      assert.equal(res.status, 404, `note ${id}`);
      assert.equal(await res.text(), '{"reason":"not_found"}');
    }
  });
});

test('FR-B1-07 SC-003 the problems routes need a live staff sign-in from this site', async () => {
  await problems(async ({ server, order, note }) => {
    const id = note(await order(), 'One iced tea was missing');
    await assertStaffOnly(server, { method: 'GET', path: '/api/staff/problems' });
    await assertStaffOnly(server, { method: 'POST', path: `/api/staff/problems/${id}/handled` });
  });
});
