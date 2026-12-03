// Story B1, sign-in (plan Test Plan, contracts/staff-api.md). Schema tests first (T068).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeDataDir, runSetup, openDb, STAFF } from './helpers.js';

const CHECK = /CHECK constraint failed/;
const FK = /FOREIGN KEY constraint failed/;

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  return { dataDir, db };
}

const addEmployee = (db, username, onStaff) =>
  onStaff === undefined
    ? db.prepare("INSERT INTO Employee (username, displayName, passwordHash) VALUES (?, 'X', 'scrypt:a:b')").run(username)
    : db.prepare("INSERT INTO Employee (username, displayName, passwordHash, onStaff) VALUES (?, 'X', 'scrypt:a:b', ?)").run(username, onStaff);

test('data-model Employee.username: every character a to z, so Luis, lUIS, 1abc and the empty name are refused', () => {
  const { db } = schemaDb();
  for (const name of ['Luis', 'lUIS', '1abc', '']) {
    assert.throws(() => addEmployee(db, name), CHECK, `username ${JSON.stringify(name)}`);
  }
  addEmployee(db, 'ana');
  db.close();
});

test('data-model Employee.onStaff: 2 is refused and a new row gets 1', () => {
  const { db } = schemaDb();
  assert.throws(() => addEmployee(db, 'ana', 2), CHECK);
  addEmployee(db, 'bea');
  assert.equal(db.prepare("SELECT onStaff FROM Employee WHERE username = 'bea'").get().onStaff, 1);
  db.close();
});

test('data-model Session: a session for an unknown employee is refused by the foreign key', () => {
  const { db } = schemaDb();
  assert.throws(
    () => db.prepare("INSERT INTO Session (id, employeeId, startedAt, endsAt) VALUES ('s1', 'nobody', 'a', 'b')").run(),
    FK,
  );
  db.close();
});

test('FR-B1-20 RefusedSignIn holds only address and at, no username and no password', () => {
  const { db } = schemaDb();
  const columns = db.prepare('PRAGMA table_info(RefusedSignIn)').all().map((c) => c.name);
  assert.deepStrictEqual(columns, ['address', 'at']);
  db.close();
});

test('constitution III each passwordHash is scrypt:<salt>:<key> and the SQLite file never holds a password', () => {
  const { dataDir, db } = schemaDb();
  const hashes = db.prepare('SELECT passwordHash FROM Employee ORDER BY username').all();
  assert.equal(hashes.length, 2);
  for (const { passwordHash } of hashes) {
    assert.match(passwordHash, /^scrypt:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]{86}$/);
  }
  db.close();
  for (const file of fs.readdirSync(dataDir)) {
    const bytes = fs.readFileSync(path.join(dataDir, file));
    for (const { password } of Object.values(STAFF)) assert.ok(!bytes.includes(password), `${file} holds ${password}`);
  }
});

// --- B1 sign-in through the server (T080) ---

import { before, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import { startServer, signIn, staffFetch, assertStaffOnly, placeOrder, addressHeaders } from './helpers.js';
import { hashPassword } from '../src/staff/password.js';

const MOMENT = '2026-11-30T17:30:00Z'; // Monday 11:30 in Costa Rica, open
const COOKIE = /^mesa_staff=[A-Za-z0-9_-]{43}; Path=\/api\/staff; HttpOnly; SameSite=Strict; Max-Age=28800$/;
const REMOVED = { user: 'gone', password: 'gone-test-pass' };

// Every staff route that exists so far, with a body for the non-GET ones. B2 to B4 add theirs.
const STAFF_ROUTES = [{ method: 'GET', path: '/api/staff/orders' }];

let main; // plain server
let railway; // server with RAILWAY_ENVIRONMENT_NAME set
const cookies = []; // every session cookie handed out, for the output check

async function serverWithStaff(env) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.prepare('INSERT INTO Employee (username, displayName, passwordHash, onStaff) VALUES (?, ?, ?, 0)').run(
    REMOVED.user, 'Gone', await hashPassword(REMOVED.password),
  );
  db.close();
  return startServer({ dataDir, now: MOMENT, env });
}

// address is sent as X-Real-IP, forwardedFor as a fake X-Forwarded-For (research R3).
const postSignIn = (server, body, { origin, address, forwardedFor } = {}) =>
  staffFetch(server, '/api/staff/sign-in', {
    method: 'POST',
    body,
    origin,
    headers: addressHeaders(address, forwardedFor),
  });

before(async () => {
  [main, railway] = await Promise.all([serverWithStaff(), serverWithStaff({ RAILWAY_ENVIRONMENT_NAME: 'test' })]);
  await placeOrder(main, [{ dishCode: 'M1', quantity: 1 }]);
});
after(() => Promise.all([main?.close(), railway?.close()]));

const employeesOf = (server) => {
  const db = openDb(server.dataDir);
  try {
    return db.prepare('SELECT * FROM Employee ORDER BY username').all().map((r) => ({ ...r }));
  } finally {
    db.close();
  }
};

test('FR-B1-01 luis and elena sign in with their setup passwords', async () => {
  for (const { user, password, displayName } of [STAFF.luis, STAFF.elena]) {
    const res = await postSignIn(main, { username: user, password });
    assert.equal(res.status, 200);
    assert.equal(await res.text(), JSON.stringify({ displayName }));
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, COOKIE);
    cookies.push(cookie.split(';')[0]);
  }
});

test('FR-B1-02 no route makes or edits an account', async () => {
  const cookie = await signIn(main, 'luis');
  cookies.push(cookie);
  const before = employeesOf(main);
  for (const path of ['/api/staff/sign-up', '/api/staff/employees', '/api/staff/employees/luis']) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await staffFetch(main, path, {
        method, cookie, body: { username: 'mallory', displayName: 'Mallory', password: 'x', onStaff: 1 },
      });
      assert.ok([404, 405].includes(res.status), `${method} ${path} got ${res.status}`);
    }
  }
  assert.deepStrictEqual(employeesOf(main), before);
});

test('FR-B1-03 both accounts reach every staff route that exists', async () => {
  for (const user of ['luis', 'elena']) {
    const cookie = await signIn(main, user);
    cookies.push(cookie);
    for (const { method, path, body } of STAFF_ROUTES) {
      const res = await staffFetch(main, path, { method, cookie, body });
      assert.equal(res.status, 200, `${user} ${method} ${path}`);
    }
  }
});

test('FR-B1-04 a wrong password, an unknown username and a removed employee get the same refusal and no cookie', async () => {
  for (const body of [
    { username: 'luis', password: 'not-the-password' },
    { username: 'nobody', password: STAFF.luis.password },
    { username: REMOVED.user, password: REMOVED.password },
  ]) {
    const res = await postSignIn(main, body);
    assert.equal(res.status, 401, body.username);
    assert.equal(await res.text(), '{"reason":"wrong_sign_in"}');
    assert.equal(res.headers.get('set-cookie'), null);
  }
});

test('FR-B1-04 a missing, non-string, empty or 201-character username or password is 400 bad_request', async () => {
  const good = { username: 'luis', password: STAFF.luis.password };
  const bodies = ['not json', [], null];
  for (const field of ['username', 'password']) {
    for (const value of [undefined, 42, null, ['luis'], '', 'a'.repeat(201)]) bodies.push({ ...good, [field]: value });
  }
  for (const body of bodies) {
    const res = await postSignIn(main, body);
    assert.equal(res.status, 400, JSON.stringify(body)?.slice(0, 60));
    assert.equal(await res.text(), '{"reason":"bad_request"}');
    assert.equal(res.headers.get('set-cookie'), null);
  }
});

test('FR-B1-06 a sign-in works 7 h 59 min after it starts, ends at 8 h, and a new sign-in starts a new 8 hours', async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookie = await signIn(server, 'luis');
    await server.clock.advance((7 * 60 + 59) * 60e3);
    assert.equal((await staffFetch(server, '/api/staff/orders', { cookie })).status, 200);
    await server.clock.advance(60e3);
    const res = await staffFetch(server, '/api/staff/orders', { cookie });
    assert.equal(res.status, 401);
    assert.equal(await res.text(), '{"reason":"signed_out"}');
    const again = await signIn(server, 'luis');
    await server.clock.advance((7 * 60 + 59) * 60e3);
    assert.equal((await staffFetch(server, '/api/staff/orders', { cookie: again })).status, 200);
  } finally {
    await server.close();
  }
});

test('FR-B1-07 SC-003 every staff route refuses no session, an ended one and a signed-out one, and saves nothing', async () => {
  for (const route of STAFF_ROUTES) await assertStaffOnly(main, route);
});

test('FR-B1-17 sign-out answers 204, clears the cookie, and the same cookie then gets 401', async () => {
  const cookie = await signIn(main, 'luis');
  cookies.push(cookie);
  assert.equal((await staffFetch(main, '/api/staff/orders', { cookie })).status, 200);
  const res = await staffFetch(main, '/api/staff/sign-out', { method: 'POST', cookie });
  assert.equal(res.status, 204);
  assert.match(res.headers.get('set-cookie'), /^mesa_staff=; Path=\/api\/staff; HttpOnly; SameSite=Strict; Max-Age=0$/);
  const after = await staffFetch(main, '/api/staff/orders', { cookie });
  assert.equal(after.status, 401);
  assert.equal(await after.text(), '{"reason":"signed_out"}');
  assert.equal((await staffFetch(main, '/api/staff/sign-out', { method: 'POST' })).status, 204);
});

test('FR-B1-19 FR-B1-20 SC-009 10 refusals from one address block it for 15 minutes, by the X-Real-IP header', async () => {
  const A = '203.0.113.7';
  const B = '198.51.100.9';
  const wrong = { username: 'luis', password: 'not-the-password' };
  const right = { username: 'luis', password: STAFF.luis.password };
  const blocked = async (body, address, forwardedFor) => {
    const res = await postSignIn(railway, body, { address, forwardedFor });
    assert.equal(res.status, 429, `X-Real-IP ${address}, X-Forwarded-For ${forwardedFor}, ${body.password}`);
    assert.equal(await res.text(), '{"reason":"too_many_tries"}');
  };
  const status = async (body, address, forwardedFor) => (await postSignIn(railway, body, { address, forwardedFor })).status;

  // A different fake X-Forwarded-For each time: only X-Real-IP, the one Railway sets, counts.
  for (let i = 1; i <= 10; i++) assert.equal(await status(wrong, A, `192.0.2.${i}`), 401, `refusal ${i}`);
  await blocked(wrong, A, '192.0.2.11');
  await blocked(right, A, '192.0.2.12');
  await blocked({ username: 'nobody', password: 'x' }, A);
  // FR-B1-20: luis is not locked, only the address.
  assert.equal(await status(right, B), 200);
  assert.equal(await status(right, B, A), 200);
  await blocked(right, A, B);

  // Successful sign-ins never count.
  for (let i = 1; i <= 9; i++) assert.equal(await status(wrong, '7.7.7.7', `192.0.2.${i}`), 401);
  for (let i = 1; i <= 5; i++) assert.equal(await status(right, '7.7.7.7'), 200);
  assert.equal(await status(wrong, '7.7.7.7'), 401);
  await blocked(right, '7.7.7.7');

  // Exactly 15 minutes from the 10th refusal; blocked tries are not recorded.
  await railway.clock.advance(14 * 60e3);
  await blocked(right, A);
  await railway.clock.advance(60e3);
  assert.equal(await status(right, A), 200);
});

test('FR-B1-21 a sign-in with no Origin or another site\'s Origin gets 403 cross_site and no cookie', async () => {
  for (const origin of [null, 'https://evil.example']) {
    const res = await postSignIn(main, { username: 'luis', password: STAFF.luis.password }, { origin });
    assert.equal(res.status, 403, String(origin));
    assert.equal(await res.text(), '{"reason":"cross_site"}');
    assert.equal(res.headers.get('set-cookie'), null);
  }
});

test('FR-B1-21 a sign-out from another site gets 403 and the session still works', async () => {
  const cookie = await signIn(main, 'luis');
  cookies.push(cookie);
  for (const origin of [null, 'https://evil.example']) {
    assert.equal((await staffFetch(main, '/api/staff/sign-out', { method: 'POST', cookie, origin })).status, 403);
  }
  assert.equal((await staffFetch(main, '/api/staff/orders', { cookie })).status, 200);
});

test('research R1 the cookie has Secure only when RAILWAY_ENVIRONMENT_NAME is set', async () => {
  const body = { username: 'luis', password: STAFF.luis.password };
  const plain = (await postSignIn(main, body)).headers.get('set-cookie');
  assert.match(plain, COOKIE);
  const secure = (await postSignIn(railway, body, { address: '8.8.8.8' })).headers.get('set-cookie');
  assert.match(secure.replace(/; Secure$/, ''), COOKIE);
  assert.ok(secure.endsWith('; Secure'), secure);
  cookies.push(plain.split(';')[0], secure.split(';')[0]);
});

test('FR-B1-07 GET /staff serves the page with 001\'s headers and no order data without a sign-in', async () => {
  const res = await fetch(`${main.baseUrl}/staff`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/html/);
  assert.equal(res.headers.get('content-security-policy'), "default-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  const html = await res.text();
  assert.doesNotMatch(html, /Chicken casado|₡/);
});

test('SC-007 FR-B1-05 the three refusals take the same time', async () => {
  const { openDb: openAppDb } = await import('../src/db.js');
  const { OrderStore } = await import('../src/data/order-store.js');
  const { StaffStore } = await import('../src/data/staff-store.js');
  const { StaffController } = await import('../src/staff/staff-controller.js');
  const db = openAppDb(main.dataDir);
  const staff = new StaffController({
    orderStore: new OrderStore(db),
    staffStore: new StaffStore(db),
    now: () => new Date(),
    timeZone: 'America/Costa_Rica',
  });
  const cases = {
    wrongPassword: ['luis', 'not-the-password'],
    unknown: ['nobody', STAFF.luis.password],
    removed: [REMOVED.user, REMOVED.password],
  };
  const times = Object.fromEntries(Object.keys(cases).map((k) => [k, []]));
  const answers = new Set();
  await staff.signIn('nobody', 'warm-up', `warm-${randomUUID()}`);
  for (let i = 0; i < 100; i++) {
    for (const [name, [username, password]] of Object.entries(cases)) {
      const t = performance.now();
      const answer = await staff.signIn(username, password, `timing-${name}-${i}`);
      times[name].push(performance.now() - t);
      answers.add(JSON.stringify(answer));
    }
  }
  db.close();
  assert.deepStrictEqual([...answers], [JSON.stringify({ refusal: 'wrong_sign_in' })]);
  const q = (xs, p) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))];
  const stats = Object.fromEntries(Object.entries(times).map(([k, xs]) => [k, { median: q(xs, 0.5), spread: q(xs, 0.9) - q(xs, 0.1) }]));
  const names = Object.keys(stats);
  for (const a of names) {
    for (const b of names) {
      if (a >= b) continue;
      const gap = Math.abs(stats[a].median - stats[b].median);
      for (const c of [a, b]) {
        assert.ok(gap < stats[c].spread, `${a} vs ${b}: median gap ${gap.toFixed(2)} ms is not under the ${c} spread ${stats[c].spread.toFixed(2)} ms (${JSON.stringify(stats)})`);
      }
    }
  }
});

test('constitution III the server output holds no password and no session id', () => {
  const out = main.output() + railway.output();
  for (const { password } of [STAFF.luis, STAFF.elena, REMOVED]) assert.ok(!out.includes(password), 'a password is in the output');
  assert.ok(cookies.length > 0);
  for (const c of cookies) assert.ok(!out.includes(c.split('=')[1]), 'a session id is in the output');
});
