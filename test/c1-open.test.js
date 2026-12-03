// Story C1, open the order from its tracking link (plan Test Plan, contracts/tracking-api.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  ROOT, makeDataDir, runSetup, startServer, openDb, signIn, staffFetch,
  placeTracked, moveOrder, trackFetch,
} from './helpers.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica
const ZONE = 'America/Costa_Rica';
const hhmm = (at) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));

// The contract's keys (contracts/tracking-api.md), in its order, and every path below them.
const TOP = ['number', 'status', 'placed', 'statusTime', 'lines', 'total', 'cancellationReason', 'pickupInstructions',
  'contact', 'gotIt', 'canConfirm', 'note', 'noteOpen', 'checked'];
const TIME = (k) => [k, `${k}.at`, `${k}.label`];
const ALL_PATHS = [
  ...TOP, ...TIME('placed'), ...TIME('statusTime'), ...TIME('gotIt'), ...TIME('checked'),
  'lines[].dishName', 'lines[].quantity', 'note.text', ...TIME('note.sent'), 'note.seen',
];
function paths(value, prefix = '') {
  if (Array.isArray(value)) return value.flatMap((v) => paths(v, `${prefix}[]`));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => {
    const p = prefix ? `${prefix}.${k}` : k;
    return [p, ...paths(v, p)];
  });
}
const uniq = (xs) => [...new Set(xs)].sort();

const servers = []; // every server this file starts, for FR-C1-13
const tokens = new Set(); // every token this file sends
let server; // at MOMENT, shared by most tests
let luis;
let elena;

async function newServer(now) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const s = await startServer({ dataDir, now });
  servers.push(s);
  return s;
}
const track = (s, p, opts) => {
  tokens.add(p.split('/')[0]);
  return trackFetch(s, p, opts);
};
const placed = async (s, items) => {
  const o = await placeTracked(s, items);
  tokens.add(o.token);
  return o;
};
function sql(s, text, ...args) {
  const db = openDb(s.dataDir);
  try {
    return db.prepare(text).run(...args);
  } finally {
    db.close();
  }
}

before(async () => {
  server = await newServer(MOMENT);
  luis = await signIn(server, 'luis');
  elena = await signIn(server, 'elena');
});
after(() => Promise.all(servers.map((s) => s.close())));

test('FR-C1-01 the order opens from its link with no cookie or sign-in, and /track/<token> is a page', async () => {
  const { token } = await placed(server);
  const api = await track(server, token);
  assert.equal(api.status, 200);
  const page = await fetch(`${server.baseUrl}/track/${token}`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
});

test('FR-C1-02 each link shows only its own order', async () => {
  const a = await placed(server, [{ dishCode: 'M2', quantity: 1 }]);
  const b = await placed(server, [{ dishCode: 'S3', quantity: 3 }]);
  const ra = (await track(server, a.token)).body;
  const rb = (await track(server, b.token)).body;
  assert.equal(ra.number, a.number);
  assert.deepStrictEqual(ra.lines, [{ dishName: 'Vegetarian casado', quantity: 1 }]);
  assert.equal(rb.number, b.number);
  assert.deepStrictEqual(rb.lines, [{ dishName: 'Garden salad', quantity: 3 }]);
});

test('FR-C1-03 the demo order shows its number, lines, total, time placed and status', async () => {
  const { number, token } = await placed(server);
  const { body } = await track(server, token);
  const { placed: staffPlaced } = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
  assert.equal(body.number, number);
  assert.deepStrictEqual(body.lines, [
    { dishName: 'Chicken casado', quantity: 1 },
    { dishName: 'Cheese empanada', quantity: 1 },
    { dishName: 'Iced tea', quantity: 2 },
  ]);
  assert.equal(body.total, 7900);
  assert.equal(body.placed.at, staffPlaced.at);
  assert.equal(body.placed.label, hhmm(staffPlaced.at));
  assert.equal(body.status, 'Received');
});

test('FR-C1-04 a dish renamed and repriced after the order leaves the order as saved', async () => {
  const { token } = await placed(server);
  sql(server, "UPDATE Dish SET name = 'Pollo casado', price = 9999 WHERE code = 'M1'");
  try {
    const { body } = await track(server, token);
    assert.equal(body.lines[0].dishName, 'Chicken casado');
    assert.equal(body.total, 7900);
  } finally {
    sql(server, "UPDATE Dish SET name = 'Chicken casado', price = 4500 WHERE code = 'M1'");
  }
});

test('FR-C1-05 the time placed reads 20:55, then Yesterday 20:55, then 28 Nov 20:55', async () => {
  const s = await newServer('2026-11-29T02:55:00Z'); // Saturday 28 Nov, 20:55 in Costa Rica
  const { token } = await placed(s, [{ dishCode: 'D2', quantity: 1 }]);
  assert.equal((await track(s, token)).body.placed.label, '20:55');
  await s.clock.advance(24 * 3600e3);
  assert.equal((await track(s, token)).body.placed.label, 'Yesterday 20:55');
  await s.clock.advance(24 * 3600e3);
  assert.equal((await track(s, token)).body.placed.label, '28 Nov 20:55');
});

test('FR-C1-06 FR-C1-07 FR-C1-08 SC-004 every token that matches nothing gets the same answer', async () => {
  const { number, token } = await placed(server);
  const ref = await fetch(`${server.baseUrl}/api/nothing`);
  const refBody = await ref.text();
  const refHeaders = [...ref.headers].filter(([k]) => k !== 'date');
  assert.equal(ref.status, 404);
  assert.equal(refBody, '{"reason":"not_found"}');

  const misses = [''];
  for (let i = 0; i < 100; i++) misses.push(randomBytes(16).toString('base64url'));
  for (let i = 0; i < token.length; i++) {
    const swap = token[i] === 'A' ? 'B' : 'A';
    misses.push(token.slice(0, i) + swap + token.slice(i + 1));
  }
  for (let n = 1; n < token.length; n++) misses.push(token.slice(0, n));
  misses.push(String(number), `%${token.charCodeAt(0).toString(16).toUpperCase()}${token.slice(1)}`);

  for (const miss of misses) {
    const res = await fetch(`${server.baseUrl}/api/track/${miss}`);
    const body = await res.text();
    assert.equal(res.status, 404, `/api/track/${miss}`);
    assert.equal(body, refBody, `/api/track/${miss}`);
    assert.deepStrictEqual([...res.headers].filter(([k]) => k !== 'date'), refHeaders, `/api/track/${miss}`);
    tokens.add(miss);
  }
});

test('FR-C1-09 FR-C1-10 SC-005 the answer holds only the contract keys and no staff detail', async () => {
  const { number, token } = await placed(server);
  await moveOrder(server, luis, number, 'Preparing');
  await moveOrder(server, elena, number, 'Ready');
  const { lastInsertRowid } = sql(server, 'INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)',
    number, 'One iced tea was missing', new Date().toISOString());
  const res = await staffFetch(server, `/api/staff/problems/${lastInsertRowid}/handled`, { method: 'POST', cookie: elena });
  assert.equal(res.status, 200);

  const raw = await fetch(`${server.baseUrl}/api/track/${token}`);
  const text = await raw.text();
  const body = JSON.parse(text);
  assert.deepStrictEqual(Object.keys(body), TOP);
  assert.deepStrictEqual(uniq(paths(body)), uniq(ALL_PATHS.filter((p) => !p.startsWith('gotIt.'))));
  assert.deepStrictEqual(body.note, { text: 'One iced tea was missing', sent: body.note.sent, seen: true });
  for (const word of ['Luis', 'Elena', 'luis', 'elena', token, '"version"', '"price"', '"handled']) {
    assert.ok(!text.includes(word), `${word} in the answer`);
  }
});

test('SC-005 1,000 orders get 22-character base64url tokens, all different', async () => {
  sql(server, 'UPDATE Dish SET stock = 9999');
  const d = (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes.find((x) => x.code === 'D2');
  const item = { dishCode: 'D2', quantity: 1, price: d.price, name: d.name, containsNuts: d.containsNuts, tags: d.tags };
  const got = [];
  for (let batch = 0; batch < 50; batch++) {
    const links = await Promise.all(Array.from({ length: 20 }, async () => {
      const res = await fetch(`${server.baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: randomUUID(), items: [item] }),
      });
      assert.equal(res.status, 200);
      return (await res.json()).trackingLink;
    }));
    got.push(...links.map((l) => l.slice('/track/'.length)));
  }
  assert.equal(got.length, 1000);
  for (const t of got) assert.match(t, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(new Set(got).size, 1000);
});

test('FR-C1-11 the page and the API say no-store and no-referrer', async () => {
  const { token } = await placed(server);
  for (const p of [`/track/${token}`, `/api/track/${token}`]) {
    const res = await fetch(server.baseUrl + p);
    await res.arrayBuffer();
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get('cache-control'), 'no-store', p);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer', p);
  }
});

test("FR-C1-12 the page loads only from 'self'", async () => {
  const { token } = await placed(server);
  const res = await fetch(`${server.baseUrl}/track/${token}`);
  await res.arrayBuffer();
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  for (const f of ['public/track.html', 'public/css/tracking.css', 'public/js/tracking-page.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /https?:\/\//, f);
  }
});

test('FR-C1-14 Collected and Cancelled orders still answer 3 days later with their final status', async () => {
  const s = await newServer(MOMENT);
  const cookie = await signIn(s, 'luis');
  const collected = await placed(s, [{ dishCode: 'D1', quantity: 1 }]);
  const cancelled = await placed(s, [{ dishCode: 'M1', quantity: 1 }]);
  await moveOrder(s, cookie, collected.number, 'Preparing', 'Ready', 'Collected');
  await moveOrder(s, cookie, cancelled.number, ['Cancelled', 'We ran out of rice today. Sorry!']);
  await s.clock.advance(3 * 24 * 3600e3);
  const a = await track(s, collected.token);
  assert.equal(a.status, 200);
  assert.equal(a.body.status, 'Collected');
  const b = await track(s, cancelled.token);
  assert.equal(b.status, 200);
  assert.equal(b.body.status, 'Cancelled');
  assert.equal(b.body.cancellationReason, 'We ran out of rice today. Sorry!');
});

test('FR-C1-15 Received has no status time, and Ready has the time of the Ready move only', async () => {
  const { number, token } = await placed(server);
  assert.equal((await track(server, token)).body.statusTime, null);
  await moveOrder(server, luis, number, 'Preparing');
  await server.clock.advance(7 * 60e3);
  await moveOrder(server, luis, number, 'Ready');
  const { history } = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
  const { statusTime } = (await track(server, token)).body;
  assert.equal(statusTime.at, history.at(-1).time.at);
  assert.equal(statusTime.label, hhmm(history.at(-1).time.at));
  assert.notEqual(statusTime.at, history[0].time.at);
});

test('research R1 /track, /track/x and /track/<token> serve the same bytes', async () => {
  const { token } = await placed(server);
  const bodies = [];
  for (const p of ['/track', '/track/x', `/track/${token}`]) {
    const res = await fetch(server.baseUrl + p);
    assert.equal(res.status, 200, p);
    bodies.push(Buffer.from(await res.arrayBuffer()));
  }
  assert.ok(bodies[0].equals(bodies[1]) && bodies[0].equals(bodies[2]));
  assert.ok(!bodies[0].includes(token));
});

test('FR-C1-13 the log names the route pattern and never a token', () => {
  const out = servers.map((s) => s.output()).join('\n');
  assert.match(out, /^GET \/api\/track\/:token 200$/m);
  assert.match(out, /^GET \/api\/track\/:token 404$/m);
  for (const t of tokens) if (t.length >= 8) assert.ok(!out.includes(t), `token ${t} in the server output`);
});
