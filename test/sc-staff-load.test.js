// SC-001 and SC-002 for the staff board (002 research R14): 200 active orders, 10 signed-in
// pollers every 2 s. Runs against BASE_URL with LUIS_PASSWORD and ELENA_PASSWORD when set
// (a test deploy whose stock was raised to 999 beforehand), else a local server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, openDb, staffFetch, placeOrder, STAFF } from './helpers.js';

const ACTIVE = 200;
const POLLERS = 10;
const NEW_ORDERS = 5;
const CHANGES = 5; // seeded orders moved to Preparing while the pollers run (SC-002, status part)
const LINE = [{ dishCode: 'M1', quantity: 1 }];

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
  db.exec('UPDATE Dish SET stock = 999'); // the seed stock runs out long before 200 orders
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

test('SC-001 SC-002 with 200 active orders and 10 pollers, p95 board load under 2 s, and new orders and status changes on every board within 5 s', async () => {
  const menu = await (await fetch(`${server.baseUrl}/api/menu`)).json();
  assert.ok(menu.open, 'the restaurant must be open for this run (Railway: run it in opening hours)');
  const m1 = menu.dishes.find((d) => d.code === 'M1');
  assert.ok(m1.stock >= ACTIVE + NEW_ORDERS, `M1 has ${m1.stock} left; raise the stock to 999 first`);

  const seeded = [];
  for (let i = 0; i < ACTIVE; i += 20) {
    const batch = await Promise.all(Array.from({ length: Math.min(20, ACTIVE - i) }, () => placeOrder(server, LINE)));
    seeded.push(...batch.map((o) => o.number));
  }

  const cookies = [];
  for (let i = 0; i < POLLERS; i++) cookies.push(await signInAs(i % 2 ? 'elena' : 'luis'));

  const loads = [];
  const placed = new Map(); // number → when its 200 arrived
  const seen = cookies.map(() => new Map()); // per poller: number → when it first showed
  const changed = new Map(); // number → when its status change got its 200
  const seenChange = cookies.map(() => new Map()); // per poller: number → when it first showed as Preparing
  let stop = false;
  const poll = async (cookie, i) => {
    while (!stop) {
      const t = performance.now();
      const res = await staffFetch(server, '/api/staff/orders', { cookie });
      const body = await res.json();
      const done = performance.now();
      assert.equal(res.status, 200);
      loads.push(done - t);
      for (const o of body.orders) {
        if (placed.has(o.number) && !seen[i].has(o.number)) seen[i].set(o.number, done);
        if (changed.has(o.number) && o.status === 'Preparing' && !seenChange[i].has(o.number)) seenChange[i].set(o.number, done);
      }
      await sleep(2000);
    }
  };
  const pollers = cookies.map(poll);

  try {
    await sleep(2000);
    for (let i = 0; i < NEW_ORDERS; i++) {
      const { number } = await placeOrder(server, LINE);
      placed.set(number, performance.now());
      await sleep(1000);
    }
    for (const number of seeded.slice(0, CHANGES)) {
      const res = await staffFetch(server, `/api/staff/orders/${number}/status`, {
        method: 'POST', cookie: cookies[0], body: { version: 1, to: 'Preparing' },
      });
      assert.equal(res.status, 200, `status change on #${number}`);
      changed.set(number, performance.now());
      await sleep(1000);
    }
    const deadline = performance.now() + 10000;
    while (performance.now() < deadline && (seen.some((s) => s.size < NEW_ORDERS) || seenChange.some((s) => s.size < CHANGES))) await sleep(200);
  } finally {
    stop = true; // the pollers never outlive the test, even when it fails
    await Promise.all(pollers);
  }

  assert.ok(loads.length >= POLLERS * 3, `only ${loads.length} board loads`);
  const loadP95 = p95(loads);
  assert.ok(loadP95 < 2000, `SC-001 p95 board load ${loadP95.toFixed(0)} ms`);
  const delays = [];
  for (const s of seen) {
    for (const [number, at] of placed) {
      assert.ok(s.has(number), `order ${number} never showed on a board`);
      delays.push(s.get(number) - at);
    }
  }
  const seenP95 = p95(delays);
  assert.ok(seenP95 < 5000, `SC-002 p95 from the order's 200 to every board ${seenP95.toFixed(0)} ms`);
  // A change that never showed counts as late, so 95% must show within 5 s.
  const changeDelays = seenChange.flatMap((s) => [...changed].map(([number, at]) => (s.has(number) ? s.get(number) - at : Infinity)));
  const changeP95 = p95(changeDelays);
  assert.ok(changeP95 < 5000, `SC-002 p95 from a status change's 200 to every board ${changeP95.toFixed(0)} ms`);
});
