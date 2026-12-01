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
