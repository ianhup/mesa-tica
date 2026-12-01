// SC-001 and FR-M1-08 for menu admin (004 research R14): 100 dishes, 10 signed-in pollers every 2 s.
// Runs against BASE_URL with LUIS_PASSWORD and ELENA_PASSWORD when set (a test deploy, in opening
// hours), else a local server. The menu is filled to 100 dishes through POST /api/staff/menu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, staffFetch, placeTracked, STAFF } from './helpers.js';

const DISHES = 100;
const POLLERS = 10;

let local;
let server;
const remote = process.env.BASE_URL?.replace(/\/$/, '');
const passwords = remote
  ? { luis: process.env.LUIS_PASSWORD, elena: process.env.ELENA_PASSWORD }
  : { luis: STAFF.luis.password, elena: STAFF.elena.password };

async function signInAs(user) {
  assert.ok(passwords[user], `set ${user.toUpperCase()}_PASSWORD to run against BASE_URL`);
  const res = await staffFetch(server, '/api/staff/sign-in', { method: 'POST', body: { username: user, password: passwords[user] } });
  assert.equal(res.status, 200, `sign-in as ${user}`);
  return res.headers.get('set-cookie').split(';')[0];
}

before(async () => {
  if (remote) server = { baseUrl: remote };
  else {
    const dataDir = makeDataDir();
    runSetup(dataDir);
    local = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
    server = local;
  }
  // Fill to 100 dishes the way staff add them; a deploy filled by an earlier run gets no more.
  const cookie = await signInAs('luis');
  const { dishes } = await (await staffFetch(server, '/api/staff/menu', { cookie })).json();
  for (let i = dishes.length + 1; i <= DISHES; i++) {
    const fields = {
      name: `Load dish ${i}`, description: 'A load test dish.', ingredients: 'rice', price: '2500',
      tags: [], containsNuts: false, stock: '50', endDate: null,
    };
    const res = await staffFetch(server, '/api/staff/menu', { method: 'POST', cookie, body: { fields } });
    assert.equal(res.status, 201, `adding load dish ${i}: ${await res.text()}`);
  }
});
after(() => local?.close());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1];

// Watches: what each poller must see, and when it was made. A watch is { code, stock, at }.
test('SC-001 FR-M1-08 with 100 dishes and 10 pollers, p95 page and list load under 2 s, and an order\'s stock and a staff save on every list within 5 s', async () => {
  const cookies = [];
  for (let i = 0; i < POLLERS; i++) cookies.push(await signInAs(i % 2 ? 'elena' : 'luis'));
  const elena = cookies[1];
  const list = async () => (await (await staffFetch(server, '/api/staff/menu', { cookie: elena })).json()).dishes;

  const pageLoads = [];
  const listLoads = [];
  const watches = []; // { name, code, stock, at, seen: per poller, when it first showed }
  let stop = false;
  const poll = async (cookie, i) => {
    while (!stop) {
      let t = performance.now();
      const page = await fetch(`${server.baseUrl}/staff/menu`);
      await page.text();
      pageLoads.push(performance.now() - t);
      assert.equal(page.status, 200);

      t = performance.now();
      const res = await staffFetch(server, '/api/staff/menu', { cookie });
      const body = await res.json();
      const done = performance.now();
      assert.equal(res.status, 200);
      listLoads.push(done - t);
      assert.ok(body.dishes.length >= DISHES, `${body.dishes.length} dishes`);
      for (const w of watches) {
        if (w.seen[i] === null && body.dishes.find((d) => d.code === w.code).stock === w.stock) w.seen[i] = done;
      }
      await sleep(2000);
    }
  };
  // A failing poller stops them all, so none outlives the test.
  let failure = null;
  const pollers = cookies.map((c, i) => poll(c, i).catch((err) => { stop = true; failure ??= err; }));
  const watch = async (name, code, stock, at) => {
    const w = { name, code, stock, at, seen: cookies.map(() => null) };
    watches.push(w);
    const deadline = performance.now() + 10000;
    while (!stop && performance.now() < deadline && w.seen.some((s) => s === null)) await sleep(200);
  };

  try {
    await sleep(3000);
    if (failure) throw failure;
    const m1 = (await list()).find((d) => d.code === 'M1');
    await placeTracked(server); // the demo cart: 1 × M1
    await watch('an order\'s stock', 'M1', m1.stock - 1, performance.now());

    const d2 = (await list()).find((d) => d.code === 'D2');
    const res = await staffFetch(server, '/api/staff/menu/D2', {
      method: 'POST', cookie: elena, body: { version: d2.version, stockSeen: d2.stock, changes: { stock: '77' } },
    });
    assert.equal(res.status, 200, 'elena\'s stock save');
    await watch('elena\'s stock save', 'D2', 77, performance.now());
  } finally {
    stop = true;
    await Promise.all(pollers);
    if (failure) throw failure;
  }

  assert.ok(listLoads.length >= POLLERS * 2, `only ${listLoads.length} list loads`);
  assert.ok(p95(pageLoads) < 2000, `SC-001 p95 page load ${p95(pageLoads).toFixed(0)} ms`);
  assert.ok(p95(listLoads) < 2000, `SC-001 p95 list load ${p95(listLoads).toFixed(0)} ms`);
  for (const w of watches) {
    w.seen.forEach((at, i) => {
      assert.ok(at !== null, `poller ${i} never saw ${w.name}`);
      assert.ok(at - w.at < 5000, `FR-M1-08 poller ${i} saw ${w.name} after ${(at - w.at).toFixed(0)} ms`);
    });
  }
});
