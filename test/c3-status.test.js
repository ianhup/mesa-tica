// Story C3, know what to do when Ready or Cancelled (plan Test Plan, contracts/tracking-api.md, research R8).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb, signIn, placeTracked, moveOrder, trackFetch } from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const INSTRUCTIONS = 'Collect at the Mesa Tica pickup counter. Show your order number and pay at collection.';
const CONTACT = 'demo-contact@example.invalid (Demo contact, not monitored)';

// The step lists that bring a fresh order to each status.
const TO = {
  Received: [],
  Preparing: ['Preparing'],
  Ready: ['Preparing', 'Ready'],
  Collected: ['Preparing', 'Ready', 'Collected'],
  Cancelled: [['Cancelled', '  We ran out of fish today  ']],
};

let server;
let luis;

before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: MOMENT });
  luis = await signIn(server, 'luis');
});
after(() => server?.close());

async function orderAt(status) {
  const o = await placeTracked(server);
  await moveOrder(server, luis, o.number, ...TO[status]);
  return o;
}
const read = async (token) => {
  const r = await trackFetch(server, token);
  assert.equal(r.status, 200);
  return r.body;
};
function restaurant(sql, ...args) {
  const db = openDb(server.dataDir);
  try {
    db.prepare(sql).run(...args);
  } finally {
    db.close();
  }
}

test('FR-C3-02 a Ready order has the restaurant pickup instructions', async () => {
  const { token } = await orderAt('Ready');
  assert.equal((await read(token)).pickupInstructions, INSTRUCTIONS);
});

test('FR-C3-03 no pickup instructions on Received, Preparing, Collected or Cancelled', async () => {
  for (const status of ['Received', 'Preparing', 'Collected', 'Cancelled']) {
    const { token } = await orderAt(status);
    const body = await read(token);
    assert.equal(body.status, status);
    assert.equal(body.pickupInstructions, null, status);
  }
});

test('FR-C3-04 a Cancelled order has the trimmed reason and the contact; no contact on the others', async () => {
  const { token } = await orderAt('Cancelled');
  const body = await read(token);
  assert.equal(body.cancellationReason, 'We ran out of fish today');
  assert.equal(body.contact, CONTACT);
  for (const status of ['Received', 'Preparing', 'Ready', 'Collected']) {
    const o = await orderAt(status);
    assert.equal((await read(o.token)).contact, null, `${status} (same day)`);
  }
});

test('FR-C3-05 a cancel reason with markup, a URL and a line break comes back exactly as saved', async () => {
  const reason = 'Sorry <b>bold</b> see https://example.com\nfor more';
  const o = await placeTracked(server);
  await moveOrder(server, luis, o.number, ['Cancelled', reason]);
  assert.equal((await read(o.token)).cancellationReason, reason);
});

test('FR-C3-06 the instructions and contact are the Restaurant row, and follow a change to it', async () => {
  const ready = await orderAt('Ready');
  const cancelled = await orderAt('Cancelled');
  assert.equal((await read(ready.token)).pickupInstructions, INSTRUCTIONS);
  assert.equal((await read(cancelled.token)).contact, CONTACT);
  try {
    restaurant('UPDATE Restaurant SET collectionInstructions = ?, contact = ? WHERE id = 1', 'Side door, ring twice.', 'phone 2222-0000');
    assert.equal((await read(ready.token)).pickupInstructions, 'Side door, ring twice.');
    assert.equal((await read(cancelled.token)).contact, 'phone 2222-0000');
  } finally {
    restaurant('UPDATE Restaurant SET collectionInstructions = ?, contact = ? WHERE id = 1', INSTRUCTIONS, CONTACT);
  }
});

test('edge case an order cancelled before its link is first opened answers Cancelled with the reason and contact', async () => {
  const o = await placeTracked(server);
  await moveOrder(server, luis, o.number, ['Cancelled', 'Kitchen closed early']);
  const body = await read(o.token);
  assert.equal(body.status, 'Cancelled');
  assert.equal(body.cancellationReason, 'Kitchen closed early');
  assert.equal(body.contact, CONTACT);
});
