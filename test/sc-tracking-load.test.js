// SC-001 for tracking (003 research R11): 100 tracking pages poll every 2 s while luis moves the
// orders. Runs against BASE_URL with LUIS_PASSWORD and ELENA_PASSWORD when set (a test deploy, in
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

test('SC-001 with 100 tracking pages polling every 2 s, 95% of saved status changes show on the page within 5 s', async () => {
  const menu = await (await fetch(`${server.baseUrl}/api/menu`)).json();
  assert.ok(menu.open, 'the restaurant must be open for this run (Railway: run it in opening hours)');
  const m1 = menu.dishes.find((d) => d.code === 'M1');
  assert.ok(m1.stock >= POLLERS, `M1 has ${m1.stock} left; raise the stock to 999 first`);

  const orders = [];
  for (let i = 0; i < POLLERS; i += 20) {
    orders.push(...(await Promise.all(Array.from({ length: Math.min(20, POLLERS - i) }, () => placeTracked(server, LINE)))));
  }
  const luis = await signInAs('luis');

  const changed = new Map(); // "number status" → when the move's 200 arrived
  const seen = new Map(); // "number status" → when its page first showed it
  let stop = false;
  let failure = null; // the first poll that failed stops the run
  const Agent = server.baseUrl.startsWith('https:') ? https.Agent : http.Agent;
  const poll = async ({ token }) => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });
    try {
      while (!stop) {
        const body = await getTracking(agent, token);
        const key = `${body.number} ${body.status}`;
        if (!seen.has(key)) seen.set(key, performance.now());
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

  try {
    await sleep(2000);
    for (const to of MOVES) {
      for (const { number } of orders) {
        if (stop) break;
        await moveOrder(server, luis, number, to);
        changed.set(`${number} ${to}`, performance.now());
        await sleep(SPACING);
      }
    }
    const deadline = performance.now() + 10000;
    while (!stop && performance.now() < deadline && [...changed.keys()].some((k) => !seen.has(k))) await sleep(200);
  } finally {
    stop = true; // the pollers never outlive the test, even when it fails
    await Promise.all(pollers);
  }

  if (failure) throw failure;
  assert.equal(changed.size, POLLERS * MOVES.length);
  // A change that never showed counts as late, so 95% must show within 5 s.
  const delays = [...changed].map(([key, at]) => (seen.has(key) ? Math.max(0, seen.get(key) - at) : Infinity));
  const late = p95(delays);
  assert.ok(late < 5000, `SC-001 p95 from a status change's 200 to its tracking page ${late.toFixed(0)} ms`);
});
