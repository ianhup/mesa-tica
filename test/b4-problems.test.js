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
