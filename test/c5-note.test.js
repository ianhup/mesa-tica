// Story C5, send a problem note (contracts/tracking-api.md "POST /api/track/{token}/note", research R7).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, placeTracked, moveOrder, trackFetch,
} from './helpers.js';
import { canSendNote } from '../src/tracking/tracking-controller.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const LATE = '2026-12-01T02:30:00Z'; // Monday 20:30 in Costa Rica, still open
const ZONE = 'America/Costa_Rica';
const CONTACT = 'demo-contact@example.invalid (Demo contact, not monitored)';
const TO = {
  Received: [],
  Preparing: ['Preparing'],
  Ready: ['Preparing', 'Ready'],
  Collected: ['Preparing', 'Ready', 'Collected'],
  Cancelled: [['Cancelled', 'We ran out of fish today']],
};

const servers = [];
const tokens = new Set();
let server; // at MOMENT
let luis;

async function newServer(now) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const s = await startServer({ dataDir, now });
  servers.push(s);
  return s;
}
before(async () => {
  server = await newServer(MOMENT);
  luis = await signIn(server, 'luis');
});
after(() => Promise.all(servers.map((s) => s.close())));

async function orderAt(status, s = server, cookie = luis) {
  const o = await placeTracked(s);
  tokens.add(o.token);
  await moveOrder(s, cookie, o.number, ...TO[status]);
  return o;
}
const note = (token, body, s = server) => trackFetch(s, `${token}/note`, { method: 'POST', body });
const read = async (token, s = server) => (await trackFetch(s, token)).body;
function rows(number, s = server) {
  const db = openDb(s.dataDir);
  try {
    return db.prepare('SELECT text, sentAt, handled FROM ProblemNote WHERE orderNumber = ?').all(number).map((r) => ({ ...r }));
  } finally {
    db.close();
  }
}
// Moves s's clock to the restaurant time at (an ISO moment), read through the answer's checked.
async function clockTo(s, token, at) {
  const now = Date.parse((await read(token, s)).checked.at);
  await s.clock.advance(Date.parse(at) - now);
}

test('FR-C5-01 canSendNote: Ready, or Collected the same restaurant day', () => {
  const now = new Date('2026-12-01T05:59:00Z'); // 23:59 Costa Rica, 30 Nov
  const at = (status, statusChangedAt) => canSendNote({ status, statusChangedAt }, now, ZONE);
  assert.equal(at('Ready', '2026-11-30T10:00:00Z'), true);
  assert.equal(at('Collected', '2026-12-01T03:40:00Z'), true, 'collected 21:40 the same day');
  assert.equal(at('Collected', '2026-11-30T05:59:00Z'), false, 'collected the day before');
  for (const status of ['Received', 'Preparing', 'Cancelled']) assert.equal(at(status, '2026-12-01T05:00:00Z'), false, status);
  assert.equal(canSendNote({ status: 'Collected', statusChangedAt: '2026-12-01T03:40:00Z' }, new Date('2026-12-01T06:00:00Z'), ZONE), false, 'at 00:00');
});

test('FR-C5-01 noteOpen is true on Ready and same-day Collected with no note, else false', async () => {
  for (const [status, want] of [['Received', false], ['Preparing', false], ['Ready', true], ['Collected', true], ['Cancelled', false]]) {
    const { token } = await orderAt(status);
    assert.equal((await read(token)).noteOpen, want, status);
  }
  const { token } = await orderAt('Ready');
  assert.equal((await note(token, { text: 'Cold rice' })).status, 200);
  assert.equal((await read(token)).noteOpen, false, 'after a note');
});

test('FR-C5-02 empty, spaces-only and over-200 notes are refused; 200 characters is saved trimmed; a bad body is 400', async () => {
  const { number, token } = await orderAt('Ready');
  assert.deepStrictEqual((await note(token, { text: '' })).body, { reason: 'note_empty' });
  assert.equal((await note(token, { text: '   \n ' })).status, 422);
  assert.deepStrictEqual((await note(token, { text: '   \n ' })).body, { reason: 'note_empty' });
  const long = await note(token, { text: ` ${'x'.repeat(201)} ` });
  assert.equal(long.status, 422);
  assert.deepStrictEqual(long.body, { reason: 'note_too_long' });
  for (const body of [{}, { text: 5 }, { text: null }, { text: ['a'] }, [], 'just text', 'null']) {
    const res = await note(token, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.deepStrictEqual(res.body, { reason: 'bad_request' });
  }
  assert.deepStrictEqual(rows(number), []);
  const ok = await note(token, { text: `  ${'y'.repeat(200)}\n` });
  assert.equal(ok.status, 200);
  assert.equal(rows(number)[0].text, 'y'.repeat(200));
});

test('FR-C5-03 Received, Preparing and Cancelled refuse a note with note_closed and the answer', async () => {
  for (const status of ['Received', 'Preparing', 'Cancelled']) {
    const { number, token } = await orderAt(status);
    const res = await note(token, { text: 'Where is it?' });
    assert.equal(res.status, 422, status);
    assert.equal(res.body.reason, 'note_closed');
    assert.equal(res.body.tracking.status, status);
    assert.deepStrictEqual(rows(number), [], status);
  }
});

test('FR-C5-03 FR-C5-11 an order Collected at 21:40 takes a note at 23:59 and refuses one at 00:00; the next day shows the contact', async () => {
  const late = await newServer(LATE);
  const cookie = await signIn(late, 'luis');
  const a = await orderAt('Ready', late, cookie);
  const b = await orderAt('Ready', late, cookie);
  await clockTo(late, a.token, '2026-12-01T03:40:00Z'); // 21:40
  await moveOrder(late, cookie, a.number, 'Collected');
  await moveOrder(late, cookie, b.number, 'Collected');

  await clockTo(late, a.token, '2026-12-01T05:59:00Z'); // 23:59
  const kept = await note(a.token, { text: 'No napkins' }, late);
  assert.equal(kept.status, 200);
  assert.equal(kept.body.note.text, 'No napkins');

  await clockTo(late, a.token, '2026-12-01T06:00:01Z'); // 00:00:01, the next day
  const refused = await note(b.token, { text: 'No napkins' }, late);
  assert.equal(refused.status, 422);
  assert.equal(refused.body.reason, 'note_closed');
  assert.deepStrictEqual(rows(b.number, late), []);

  // FR-C5-11: no note, so the contact and no field; with a note, no contact.
  const without = await read(b.token, late);
  assert.equal(without.contact, CONTACT);
  assert.equal(without.noteOpen, false);
  const withNote = await read(a.token, late);
  assert.equal(withNote.contact, null);
  assert.equal(withNote.noteOpen, false);
  assert.equal(withNote.note.text, 'No napkins');
});

test('FR-C5-04 the same text sent twice gives two 200s and one row', async () => {
  const { number, token } = await orderAt('Ready');
  const first = await note(token, { text: 'Missing a fork' });
  const again = await note(token, { text: '  Missing a fork ' });
  assert.equal(first.status, 200);
  assert.equal(again.status, 200);
  assert.deepStrictEqual(again.body.note, first.body.note);
  assert.equal(rows(number).length, 1);
});

test('FR-C5-05 a different second note gives note_exists with the saved note, and no new row', async () => {
  const { number, token } = await orderAt('Ready');
  await note(token, { text: 'First note' });
  const res = await note(token, { text: 'Second note' });
  assert.equal(res.status, 422);
  assert.equal(res.body.reason, 'note_exists');
  assert.equal(res.body.tracking.note.text, 'First note');
  assert.deepStrictEqual(rows(number).map((r) => r.text), ['First note']);
});

test('FR-C5-06 FR-C5-07 FR-C5-08 the note shows its text, sent time and seen state, never who handled it', async () => {
  const { number, token } = await orderAt('Collected');
  const sent = await note(token, { text: 'Soup was cold' });
  assert.equal(sent.status, 200);
  assert.deepStrictEqual(Object.keys(sent.body.note), ['text', 'sent', 'seen']);
  assert.equal(sent.body.note.text, 'Soup was cold');
  assert.match(sent.body.note.sent.label, /^\d\d:\d\d$/);
  assert.equal(sent.body.note.sent.at, rows(number)[0].sentAt);
  assert.equal(sent.body.note.seen, false);

  const { notes } = await (await staffFetch(server, '/api/staff/problems', { cookie: luis })).json();
  const { id } = notes.find((n) => n.orderNumber === number);
  const handled = await staffFetch(server, `/api/staff/problems/${id}/handled`, { method: 'POST', cookie: luis });
  assert.equal(handled.status, 200);

  const body = await read(token);
  assert.equal(body.note.seen, true);
  assert.deepStrictEqual(Object.keys(body.note), ['text', 'sent', 'seen']);
  const text = JSON.stringify(body);
  for (const bit of ['Luis', 'luis', 'handled', 'handledBy', 'handledAt']) assert.ok(!text.includes(bit), bit);
});

test('FR-C5-10 name, phone and email sent with a note are stored nowhere', async () => {
  const { number, token } = await orderAt('Ready');
  const res = await note(token, { text: 'Wrong drink', name: 'Zelda Quixote', phone: '+506 8123 4567', email: 'zelda.q@example.org' });
  assert.equal(res.status, 200);
  assert.equal(rows(number)[0].text, 'Wrong drink');
  const files = fs.readdirSync(server.dataDir).filter((f) => f.startsWith('mesa.sqlite'));
  const bytes = files.map((f) => fs.readFileSync(path.join(server.dataDir, f)).toString('latin1')).join('');
  assert.ok(bytes.includes('Wrong drink'), 'the note itself is in the file');
  for (const bit of ['Zelda Quixote', '8123 4567', 'zelda.q@example.org']) assert.ok(!bytes.includes(bit), bit);
});

test('FR-C3-05 a note with markup, a URL and a line break comes back exactly as saved', async () => {
  const text = 'The <b>bag</b> was open, see https://example.com\nand the lid';
  const { token } = await orderAt('Ready');
  assert.equal((await note(token, { text })).body.note.text, text);
  assert.equal((await read(token)).note.text, text);
});

test('edge case a note sent on Ready keeps its text and seen state after Collected and after Cancelled', async () => {
  for (const end of ['Collected', ['Cancelled', 'Out of plates']]) {
    const { number, token } = await orderAt('Ready');
    await note(token, { text: 'Missing sauce' });
    await moveOrder(server, luis, number, end);
    const body = await read(token);
    assert.equal(body.note.text, 'Missing sauce');
    assert.equal(body.note.seen, false);
    assert.equal(body.noteOpen, false);
  }
});

test('FR-C1-06 FR-C1-08 the token rule on note gives the same 404 as any unknown path', async () => {
  const { token } = await orderAt('Ready');
  const ref = await fetch(`${server.baseUrl}/api/nothing`, { method: 'POST' });
  const refBody = await ref.text();
  const refHeaders = [...ref.headers].filter(([k]) => k !== 'date');
  const misses = ['', 'abc', '1', token.slice(0, -1), (token[0] === 'A' ? 'B' : 'A') + token.slice(1),
    randomBytes(16).toString('base64url')];
  for (const miss of misses) {
    tokens.add(miss);
    const res = await fetch(`${server.baseUrl}/api/track/${miss}/note`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"Hello"}',
    });
    assert.equal(res.status, 404, miss);
    assert.equal(await res.text(), refBody, miss);
    assert.deepStrictEqual([...res.headers].filter(([k]) => k !== 'date'), refHeaders, miss);
  }
});

test('FR-C5-04 SC-007 100 Ready orders each get two identical notes at once: one row each', async () => {
  const db = openDb(server.dataDir);
  db.exec('UPDATE Dish SET stock = 999');
  db.close();
  const orders = [];
  for (let i = 0; i < 100; i++) orders.push(await orderAt('Ready'));
  // Each pair goes at once, 25 pairs at a time (macOS's 128-connection listen queue, as in c4-got-it).
  const pairs = [];
  for (let i = 0; i < orders.length; i += 25) {
    pairs.push(...await Promise.all(orders.slice(i, i + 25).map((o) => Promise.all([
      note(o.token, { text: 'Two of the same' }), note(o.token, { text: 'Two of the same' }),
    ]))));
  }
  for (const [i, [a, b]] of pairs.entries()) {
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal(rows(orders[i].number).length, 1);
  }
});

test('FR-C1-13 the log shows POST /api/track/:token/note and never the token', () => {
  const out = servers.map((s) => s.output()).join('\n');
  assert.match(out, /^POST \/api\/track\/:token\/note 200$/m);
  assert.match(out, /^POST \/api\/track\/:token\/note 422$/m);
  for (const t of tokens) if (t.length >= 8) assert.ok(!out.includes(t), `token ${t} in the server output`);
});
