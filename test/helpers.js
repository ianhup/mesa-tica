// Shared test harness (research R13). Each test file calls makeDataDir() itself,
// so no two files share a database.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// node:sqlite prints an ExperimentalWarning on Node 24; it is ignored (research R5).
const NODE_FLAGS = ['--disable-warning=ExperimentalWarning'];

export function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-tica-'));
}

// The two staff accounts setup makes in every test DB (research R14).
export const STAFF = {
  luis: { user: 'luis', password: 'luis-test-pass', displayName: 'Luis' },
  elena: { user: 'elena', password: 'elena-test-pass', displayName: 'Elena' },
};

// env overrides the staff passwords; an empty string tests the missing case.
export function runSetup(dataDir, env = {}) {
  const r = spawnSync(process.execPath, [...NODE_FLAGS, 'scripts/setup.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      LUIS_PASSWORD: STAFF.luis.password,
      ELENA_PASSWORD: STAFF.elena.password,
      ...env,
      DATA_DIR: dataDir,
    },
    encoding: 'utf8',
  });
  return { code: r.status, output: `${r.stdout}${r.stderr}` };
}

// env adds variables (RAILWAY_ENVIRONMENT_NAME, TZ). clock.advance(ms) moves the server's
// TEST_NOW clock forward over the IPC channel. orderLimit is TEST_ORDER_LIMIT (001 research R22):
// high by default, so tests can place many orders from 127.0.0.1; null leaves the real 5.
export function startServer({ dataDir, now, env: extra = {}, orderLimit = 100000 } = {}) {
  const env = { ...process.env, DATA_DIR: dataDir, PORT: '0' };
  delete env.RAILWAY_ENVIRONMENT_NAME;
  if (orderLimit === null) delete env.TEST_ORDER_LIMIT;
  else env.TEST_ORDER_LIMIT = String(orderLimit);
  Object.assign(env, extra);
  if (now) env.TEST_NOW = now;
  else delete env.TEST_NOW;
  const child = spawn(process.execPath, [...NODE_FLAGS, 'src/server.js'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let out = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`server did not start:\n${out}`));
    }, 10000);
    const onData = (chunk) => {
      out += chunk;
      const m = out.match(/listening on http:\/\/0\.0\.0\.0:(\d+)/);
      if (m && timer) {
        clearTimeout(timer);
        // The server's clock is TEST_NOW plus the time since it started plus every advance.
        // ponytail: "since it started" is taken from when it said it was listening, so set()
        // lands a few ms late; add a { set } message to src/server.js if that ever matters.
        const listening = Date.now();
        let moved = 0;
        const advance = (ms) =>
          new Promise((done, fail) => {
            const t = setTimeout(() => fail(new Error('the server did not answer clock.advance')), 5000);
            child.once('message', (m) => {
              clearTimeout(t);
              if (m?.ok) {
                moved += ms;
                done();
              } else fail(new Error(`clock.advance got ${JSON.stringify(m)}`));
            });
            child.send({ advance: ms });
          });
        resolve({
          baseUrl: `http://127.0.0.1:${m[1]}`,
          dataDir,
          output: () => out,
          clock: {
            advance,
            // Moves the clock to the moment iso, through advance (005 research R8).
            set: (iso) => advance(Date.parse(iso) - (Date.parse(now) + (Date.now() - listening) + moved)),
          },
          close: () =>
            new Promise((done) => {
              if (child.exitCode !== null) return done();
              child.once('exit', () => done());
              child.kill();
            }),
        });
      }
    };
    child.stdout.setEncoding('utf8').on('data', onData);
    child.stderr.setEncoding('utf8').on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited (${code}):\n${out}`));
    });
  });
}

// For tests that change rows directly (data-model, Seed data). Loaded lazily so the
// browser test workers, which never call it, don't print node:sqlite's ExperimentalWarning.
export function openDb(dataDir) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(path.join(dataDir, 'mesa.sqlite'));
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

// Places an order through POST /api/orders as the menu page would, with the seen fields from
// GET /api/menu. lines is [{ dishCode, quantity }]. Returns the confirmation; throws unless 200.
// address is sent as X-Real-IP (001 research R24), forwardedFor as a fake X-Forwarded-For;
// submissionId defaults to a new one. raw: returns { status, body } for any answer instead.
export async function placeOrder(server, lines, { address, forwardedFor, submissionId = randomUUID(), raw = false } = {}) {
  const { dishes } = await (await fetch(`${server.baseUrl}/api/menu`)).json();
  const items = lines.map(({ dishCode, quantity }) => {
    const d = dishes.find((x) => x.code === dishCode);
    return { dishCode, quantity, price: d.price, name: d.name, containsNuts: d.containsNuts, tags: d.tags };
  });
  const headers = { 'Content-Type': 'application/json', ...addressHeaders(address, forwardedFor) };
  const res = await fetch(`${server.baseUrl}/api/orders`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ submissionId, items }),
  });
  if (raw) return { status: res.status, body: await res.json() };
  if (res.status !== 200) throw new Error(`order got ${res.status}: ${await res.text()}`);
  return res.json();
}

// The X-Real-IP header Railway sets, and a fake X-Forwarded-For a client could send.
export function addressHeaders(address, forwardedFor) {
  const headers = {};
  if (address) headers['X-Real-IP'] = address;
  if (forwardedFor) headers['X-Forwarded-For'] = forwardedFor;
  return headers;
}

// Signs in through the API and returns the "mesa_staff=…" cookie. user is a STAFF key.
// address and forwardedFor as in placeOrder.
export async function signIn(server, user, { address, forwardedFor } = {}) {
  const { password } = STAFF[user];
  const headers = { 'Content-Type': 'application/json', Origin: server.baseUrl, ...addressHeaders(address, forwardedFor) };
  const res = await fetch(`${server.baseUrl}/api/staff/sign-in`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ username: user, password }),
  });
  if (res.status !== 200) throw new Error(`sign-in as ${user} got ${res.status}: ${await res.text()}`);
  return res.headers.get('set-cookie').split(';')[0];
}

// JSON to a staff route. Origin is the server's own unless origin says otherwise (null: none).
export function staffFetch(server, urlPath, { cookie, method = 'GET', body, origin = server.baseUrl, headers = {} } = {}) {
  const h = { ...headers };
  if (origin !== null) h.Origin = origin;
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return fetch(server.baseUrl + urlPath, {
    method,
    headers: h,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function savedState(dataDir) {
  const db = openDb(dataDir);
  try {
    const n = (sql) => db.prepare(sql).get().n;
    return {
      orders: n('SELECT count(*) AS n FROM "Order"'),
      changes: n('SELECT count(*) AS n FROM StatusChange'),
      handledNotes: n('SELECT count(*) AS n FROM ProblemNote WHERE handled = 1'),
      versions: db.prepare('SELECT number, version FROM "Order" ORDER BY number').all().map((r) => ({ ...r })),
      dishes: db.prepare('SELECT * FROM Dish ORDER BY code').all().map((r) => ({ ...r })),
      dishChanges: n('SELECT count(*) AS n FROM DishChange'),
    };
  } finally {
    db.close();
  }
}

// FR-B1-07, -21, SC-003 (and 004 FR-M1-02, -10): the request gets nothing without a live session, nothing from another
// site, and saves nothing either way.
export async function assertStaffOnly(server, { method = 'GET', path: urlPath, body }) {
  const before = savedState(server.dataDir);
  const signedOut = async (cookie, why) => {
    const res = await staffFetch(server, urlPath, { method, body, cookie });
    assert.equal(res.status, 401, `${method} ${urlPath} ${why}`);
    assert.equal(await res.text(), '{"reason":"signed_out"}', `${method} ${urlPath} ${why}`);
  };
  await signedOut(undefined, 'with no cookie');

  const ended = await signIn(server, 'luis');
  const db = openDb(server.dataDir);
  db.prepare('UPDATE Session SET endsAt = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', ended.split('=')[1]);
  db.close();
  await signedOut(ended, 'with an ended session');

  const out = await signIn(server, 'luis');
  const res = await staffFetch(server, '/api/staff/sign-out', { method: 'POST', cookie: out });
  assert.equal(res.status, 204);
  await signedOut(out, 'after sign-out');

  if (method !== 'GET') {
    const live = await signIn(server, 'luis');
    for (const origin of [null, 'https://evil.example']) {
      const r = await staffFetch(server, urlPath, { method, body, cookie: live, origin });
      assert.equal(r.status, 403, `${method} ${urlPath} with Origin ${origin}`);
      assert.equal(await r.text(), '{"reason":"cross_site"}');
    }
  }
  assert.deepStrictEqual(savedState(server.dataDir), before, `${method} ${urlPath} changed saved data`);
}

// --- Tracking (003 research R11) ---

// The demo cart: 1 × M1, 1 × S2, 2 × D2 (₡7,900).
export const DEMO_CART = [
  { dishCode: 'M1', quantity: 1 },
  { dishCode: 'S2', quantity: 1 },
  { dishCode: 'D2', quantity: 2 },
];

// Places an order with a fresh submissionId and returns { number, token }, the token cut from trackingLink.
export async function placeTracked(server, items = DEMO_CART) {
  const { number, trackingLink } = await placeOrder(server, items);
  return { number, token: trackingLink.slice('/track/'.length) };
}

// Moves an order through each step, a status or ['Cancelled', reason], on the version it reads
// first. Throws on anything but 200.
export async function moveOrder(server, cookie, number, ...steps) {
  for (const step of steps) {
    const [to, reason] = [step].flat();
    const read = await staffFetch(server, `/api/staff/orders/${number}`, { cookie });
    if (read.status !== 200) throw new Error(`reading #${number} got ${read.status}`);
    const { version } = await read.json();
    const body = reason === undefined ? { version, to } : { version, to, reason };
    const res = await staffFetch(server, `/api/staff/orders/${number}/status`, { method: 'POST', cookie, body });
    if (res.status !== 200) throw new Error(`moving #${number} to ${to} got ${res.status}: ${await res.text()}`);
  }
}

// /api/track/<path> with no cookie. body is parsed when the answer is JSON.
export async function trackFetch(server, urlPath, { method = 'GET', body } = {}) {
  const res = await fetch(`${server.baseUrl}/api/track/${urlPath}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  return { status: res.status, headers: res.headers, body: isJson && text ? JSON.parse(text) : text };
}

// --- Menu admin (004 research R14) ---

// Writes Dish columns for states the seed doesn't have. Lists go in as JSON, booleans as 0/1.
export function setDish(server, code, values) {
  const cols = Object.entries(values).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v]);
  const db = openDb(server.dataDir);
  try {
    const r = db.prepare(`UPDATE Dish SET ${cols.map(([k]) => `${k} = ?`).join(', ')} WHERE code = ?`).run(...cols.map(([, v]) => v), code);
    if (r.changes !== 1) throw new Error(`setDish: no dish ${code}`);
  } finally {
    db.close();
  }
}

// The stored Dish row, with version, as a plain object (lists and booleans as stored).
export function readDish(server, code) {
  const db = openDb(server.dataDir);
  try {
    const r = db.prepare('SELECT * FROM Dish WHERE code = ?').get(code);
    return r && { ...r };
  } finally {
    db.close();
  }
}

// The dish's DishChange rows, oldest first by id.
export function readChanges(server, code) {
  const db = openDb(server.dataDir);
  try {
    return db.prepare('SELECT * FROM DishChange WHERE dishCode = ? ORDER BY id').all(code).map((r) => ({ ...r }));
  } finally {
    db.close();
  }
}

// Every "Order", OrderLine, StatusChange and ProblemNote row (FR-M5-05, SC-005).
export function orderSnapshot(server) {
  const db = openDb(server.dataDir);
  try {
    const all = (table) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all().map((r) => ({ ...r }));
    return { orders: all('"Order"'), lines: all('OrderLine'), changes: all('StatusChange'), notes: all('ProblemNote') };
  } finally {
    db.close();
  }
}
