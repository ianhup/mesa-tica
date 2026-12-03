// SC-001 and SC-008 for tracking (003 research R11): 100 tracking pages poll every 2 s while luis
// moves the orders, then marks their notes handled. Runs against BASE_URL with LUIS_PASSWORD and ELENA_PASSWORD when set (a test deploy, in
// opening hours, whose stock was raised to 999 beforehand), else a local server.
// This is the server half of C2's 5 s promise; the page half is in the browser test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { makeDataDir, runSetup, startServer, openDb, staffFetch, placeTracked, moveOrder, STAFF } from './helpers.js';

const POLLERS = 100; // one order per poller, as each customer follows their own
const LINE = [{ dishCode: 'M1', quantity: 1 }];
const MOVES = ['Preparing', 'Ready'];
const SPACING = 100; // ms between two moves, so one order's two moves are 10 s apart

let local;
let server;
const remote = process.env.BASE_URL?.replace(/\/$/, '');
const passwords = remote
  ? { luis: process.env.LUIS_PASSWORD, elena: process.env.ELENA_PASSWORD }
  : { luis: STAFF.luis.password, elena: STAFF.elena.password };

before(async () => {
  if (remote) {
    server = { baseUrl: remote };
    return;
  }
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('UPDATE Dish SET stock = 999'); // the seed stock (M1 40) runs out before the run ends
  db.close();
  local = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
  server = local;
});
after(() => local?.close());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1];

async function signInAs(user) {
  assert.ok(passwords[user], `set ${user.toUpperCase()}_PASSWORD to run against BASE_URL`);
  const res = await staffFetch(server, '/api/staff/sign-in', { method: 'POST', body: { username: user, password: passwords[user] } });
  assert.equal(res.status, 200, `sign-in as ${user}`);
  return res.headers.get('set-cookie').split(';')[0];
}

// One GET of the order on the poller's own kept-alive connection, as a browser tab does.
function getTracking(agent, token) {
  const url = new URL(`${server.baseUrl}/api/track/${token}`);
  const lib = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.get(url, { agent }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (c) => (text += c));
      res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(text)) : reject(new Error(`tracking got ${res.statusCode}`))));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

// Starts one poller per order, each on its own kept-alive connection, every 2 s. record(body, at)
// sees each answer. finish() stops them and throws the first failed poll, which stops the run.
function startPollers(orders, record) {
  let stop = false;
  let failure = null;
  const Agent = server.baseUrl.startsWith('https:') ? https.Agent : http.Agent;
  const poll = async ({ token }) => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    try {
      while (!stop) {
        record(await getTracking(agent, token), performance.now());
        await sleep(2000);
      }
    } catch (err) {
      failure ??= err;
      stop = true;
    } finally {
      agent.destroy();
    }
  };
  const pollers = orders.map(poll);
  return {
    stopped: () => stop,
    finish: async () => {
      stop = true; // the pollers never outlive the test, even when it fails
      await Promise.all(pollers);
      if (failure) throw failure;
    },
  };
}

async function placeAll() {
  const menu = await (await fetch(`${server.baseUrl}/api/menu`)).json();
  assert.ok(menu.open, 'the restaurant must be open for this run (Railway: run it in opening hours)');
  const m1 = menu.dishes.find((d) => d.code === 'M1');
  assert.ok(m1.stock >= POLLERS, `M1 has ${m1.stock} left; raise the stock to 999 first`);
  const orders = [];
  for (let i = 0; i < POLLERS; i += 20) {
    orders.push(...(await Promise.all(Array.from({ length: Math.min(20, POLLERS - i) }, () => placeTracked(server, LINE)))));
  }
  return orders;
}

test('SC-001 with 100 tracking pages polling every 2 s, 95% of saved status changes show on the page within 5 s', async () => {
  const orders = await placeAll();
  const luis = await signInAs('luis');

  const changed = new Map(); // "number status" → when the move's 200 arrived
  const seen = new Map(); // "number status" → when its page first showed it
  const pollers = startPollers(orders, (body, at) => {
    const key = `${body.number} ${body.status}`;
    if (!seen.has(key)) seen.set(key, at);
  });

  try {
    await sleep(2000);
    for (const to of MOVES) {
      for (const { number } of orders) {
        if (pollers.stopped()) break;
        await moveOrder(server, luis, number, to);
        changed.set(`${number} ${to}`, performance.now());
        await sleep(SPACING);
      }
    }
    const deadline = performance.now() + 10000;
    while (!pollers.stopped() && performance.now() < deadline && [...changed.keys()].some((k) => !seen.has(k))) await sleep(200);
  } finally {
    await pollers.finish();
  }

  assert.equal(changed.size, POLLERS * MOVES.length);
  // A change that never showed counts as late, so 95% must show within 5 s.
  const delays = [...changed].map(([key, at]) => (seen.has(key) ? Math.max(0, seen.get(key) - at) : Infinity));
  const late = p95(delays);
  assert.ok(late < 5000, `SC-001 p95 from a status change's 200 to its tracking page ${late.toFixed(0)} ms`);
});

test('SC-008 with 100 tracking pages polling every 2 s, 95% of notes marked handled show as seen within 5 s', async () => {
  const orders = await placeAll();
  const luis = await signInAs('luis');
  for (const { number } of orders) await moveOrder(server, luis, number, 'Preparing', 'Ready');

  const handled = new Map(); // order number → when its mark handled's 200 arrived
  const seen = new Map(); // order number → when its page first showed seen: true
  const pollers = startPollers(orders, (body, at) => {
    if (body.note?.seen && !seen.has(body.number)) seen.set(body.number, at);
  });
  try {
    for (const { token } of orders) {
      const res = await fetch(`${server.baseUrl}/api/track/${token}/note`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"One iced tea was missing"}',
      });
      assert.equal(res.status, 200, 'sending a note');
    }
    await sleep(2000);
    const { notes } = await (await staffFetch(server, '/api/staff/problems', { cookie: luis })).json();
    const ids = new Map(notes.map((n) => [n.orderNumber, n.id]));
    for (const { number } of orders) {
      if (pollers.stopped()) break;
      const res = await staffFetch(server, `/api/staff/problems/${ids.get(number)}/handled`, { method: 'POST', cookie: luis });
      assert.equal(res.status, 200, `marking #${number}'s note handled`);
      handled.set(number, performance.now());
      await sleep(SPACING);
    }
    const deadline = performance.now() + 10000;
    while (!pollers.stopped() && performance.now() < deadline && [...handled.keys()].some((n) => !seen.has(n))) await sleep(200);
  } finally {
    await pollers.finish();
  }

  assert.equal(handled.size, POLLERS);
  const delays = [...handled].map(([n, at]) => (seen.has(n) ? Math.max(0, seen.get(n) - at) : Infinity));
  const late = p95(delays);
  assert.ok(late < 5000, `SC-008 p95 from a note's mark handled to "seen" on its tracking page ${late.toFixed(0)} ms`);
});
