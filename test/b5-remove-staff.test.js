// Story B5 and the setup account rules (contracts/staff-commands.md; plan Test Plan puts them here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb, STAFF } from './helpers.js';

const PASSWORDS = [STAFF.luis.password, STAFF.elena.password, 'other-luis-pass', 'other-elena-pass'];

function assertNoPassword(output) {
  for (const p of PASSWORDS) assert.ok(!output.includes(p), `setup output holds ${p}`);
}

const employees = (dataDir) => {
  const db = openDb(dataDir);
  try {
    return db.prepare('SELECT username, displayName, passwordHash, onStaff FROM Employee ORDER BY username').all().map((r) => ({ ...r }));
  } finally {
    db.close();
  }
};

test('staff-commands setup with both variables creates luis and elena on the staff', () => {
  const dataDir = makeDataDir();
  const { code, output } = runSetup(dataDir);
  assert.equal(code, 0);
  assert.match(output, /^luis created\.$/m);
  assert.match(output, /^elena created\.$/m);
  assertNoPassword(output);
  assert.deepStrictEqual(
    employees(dataDir).map(({ username, displayName, onStaff }) => ({ username, displayName, onStaff })),
    [
      { username: 'elena', displayName: 'Elena', onStaff: 1 },
      { username: 'luis', displayName: 'Luis', onStaff: 1 },
    ],
  );
});

test('staff-commands setup with LUIS_PASSWORD empty skips luis and still sets up the menu and elena', () => {
  const dataDir = makeDataDir();
  const { code, output } = runSetup(dataDir, { LUIS_PASSWORD: '' });
  assert.equal(code, 0);
  assert.match(output, /^luis not created: set LUIS_PASSWORD\.$/m);
  assert.match(output, /^elena created\.$/m);
  assertNoPassword(output);
  assert.deepStrictEqual(employees(dataDir).map((e) => e.username), ['elena']);
  const db = openDb(dataDir);
  assert.equal(db.prepare('SELECT count(*) AS n FROM Dish').get().n, 12);
  db.close();
});

test('staff-commands setup never changes an existing account, its password or onStaff', () => {
  const dataDir = makeDataDir();
  assertNoPassword(runSetup(dataDir).output);
  const first = employees(dataDir);

  let run = runSetup(dataDir, { LUIS_PASSWORD: 'other-luis-pass', ELENA_PASSWORD: 'other-elena-pass' });
  assert.equal(run.code, 0);
  assert.doesNotMatch(run.output, /luis|elena/);
  assertNoPassword(run.output);
  assert.deepStrictEqual(employees(dataDir), first);

  const db = openDb(dataDir);
  db.prepare("UPDATE Employee SET onStaff = 0 WHERE username = 'luis'").run();
  db.close();
  const removed = employees(dataDir);
  run = runSetup(dataDir, { LUIS_PASSWORD: 'other-luis-pass', ELENA_PASSWORD: 'other-elena-pass' });
  assert.equal(run.code, 0);
  assert.doesNotMatch(run.output, /luis|elena/);
  assertNoPassword(run.output);
  assert.deepStrictEqual(employees(dataDir), removed);
});

// --- B5 take an employee off the staff (T116; contracts/staff-commands.md "npm run remove-staff") ---
import { spawnSync } from 'node:child_process';
import { ROOT, startServer, signIn, staffFetch, placeOrder } from './helpers.js';

function removeStaff(dataDir, ...args) {
  const r = spawnSync('npm', ['run', '--silent', 'remove-staff', '--', ...args], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: dataDir },
    encoding: 'utf8',
  });
  return { code: r.status, output: `${r.stdout}${r.stderr}` };
}

// A fresh server with one order, elena's and luis's cookies, and sql(text, ...args) on the temp DB.
async function withStaff(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
  try {
    const { number } = await placeOrder(server, [{ dishCode: 'M2', quantity: 1 }]);
    const elena = await signIn(server, 'elena');
    const luis = await signIn(server, 'luis');
    const sql = (text, ...args) => {
      const db = openDb(dataDir);
      try {
        const s = db.prepare(text);
        return /^\s*SELECT/i.test(text) ? s.all(...args).map((r) => ({ ...r })) : s.run(...args);
      } finally {
        db.close();
      }
    };
    await fn({ server, dataDir, number, elena, luis, sql });
  } finally {
    await server.close();
  }
}

test('FR-B5-01 npm run remove-staff -- elena prints "elena is off the staff.", exits 0 and keeps her row with onStaff 0', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const before = employees(dataDir);
  const { code, output } = removeStaff(dataDir, 'elena');
  assert.equal(code, 0, output);
  assert.match(output, /^elena is off the staff\.$/m);
  assert.deepStrictEqual(employees(dataDir), before.map((e) => (e.username === 'elena' ? { ...e, onStaff: 0 } : e)));
});

test('FR-B5-02 FR-B1-04 a removed employee gets 401 wrong_sign_in with her correct password', async () => {
  await withStaff(async ({ server, dataDir }) => {
    assert.equal(removeStaff(dataDir, 'elena').code, 0);
    const res = await staffFetch(server, '/api/staff/sign-in', {
      method: 'POST',
      body: { username: 'elena', password: STAFF.elena.password },
    });
    assert.equal(res.status, 401);
    assert.equal(await res.text(), '{"reason":"wrong_sign_in"}');
  });
});

test('FR-B5-03 SC-003 a sign-in elena had before the command gets 401 on her next request, and nothing is saved', async () => {
  await withStaff(async ({ server, dataDir, number, elena, sql }) => {
    const noteId = Number(sql('INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)', number, 'No napkins', '2026-11-30T17:20:00.000Z').lastInsertRowid);
    assert.equal((await staffFetch(server, '/api/staff/orders', { cookie: elena })).status, 200);
    assert.equal(removeStaff(dataDir, 'elena').code, 0);
    const requests = [
      ['GET', '/api/staff/orders'],
      ['GET', `/api/staff/orders/${number}`],
      ['POST', `/api/staff/orders/${number}/status`, { version: 1, to: 'Preparing' }],
      ['GET', '/api/staff/problems'],
      ['POST', `/api/staff/problems/${noteId}/handled`],
    ];
    for (const [method, urlPath, body] of requests) {
      const res = await staffFetch(server, urlPath, { method, body, cookie: elena });
      assert.equal(res.status, 401, `${method} ${urlPath}`);
      assert.equal(await res.text(), '{"reason":"signed_out"}', `${method} ${urlPath}`);
    }
    assert.deepStrictEqual(sql('SELECT status, version FROM "Order" WHERE number = ?', number), [{ status: 'Received', version: 1 }]);
    assert.deepStrictEqual(sql('SELECT count(*) AS n FROM StatusChange'), [{ n: 0 }]);
    assert.deepStrictEqual(sql('SELECT handled FROM ProblemNote WHERE id = ?', noteId), [{ handled: 0 }]);
  });
});

test('FR-B5-04 a change and a note handled by elena before the command still show "Elena"', async () => {
  await withStaff(async ({ server, dataDir, number, elena, luis, sql }) => {
    const noteId = Number(sql('INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)', number, 'No napkins', '2026-11-30T17:20:00.000Z').lastInsertRowid);
    const moved = await staffFetch(server, `/api/staff/orders/${number}/status`, { method: 'POST', cookie: elena, body: { version: 1, to: 'Preparing' } });
    assert.equal(moved.status, 200);
    assert.equal((await staffFetch(server, `/api/staff/problems/${noteId}/handled`, { method: 'POST', cookie: elena })).status, 200);
    assert.equal(removeStaff(dataDir, 'elena').code, 0);
    const order = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
    assert.equal(order.history[0].employee, 'Elena');
    assert.equal(order.notes[0].handledBy, 'Elena');
  });
});

test('FR-B5-05 an unknown, an already removed or a missing username says so, exits 1 and changes nothing', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  let rows = employees(dataDir);
  let run = removeStaff(dataDir, 'nobody');
  assert.equal(run.code, 1);
  assert.match(run.output, /^No staff member nobody\.$/m);
  assert.deepStrictEqual(employees(dataDir), rows);

  assert.equal(removeStaff(dataDir, 'elena').code, 0);
  rows = employees(dataDir);
  run = removeStaff(dataDir, 'elena');
  assert.equal(run.code, 1);
  assert.match(run.output, /^elena was already off the staff\.$/m);
  assert.deepStrictEqual(employees(dataDir), rows);

  run = removeStaff(dataDir);
  assert.equal(run.code, 1);
  assert.match(run.output, /^Usage: npm run remove-staff -- <username>$/m);
  assert.deepStrictEqual(employees(dataDir), rows);
});

test('FR-B5-01 remove-staff migrates a DB that still needs migration step 2', () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec(`DROP TABLE DishChange; ALTER TABLE Dish DROP COLUMN photoId; DROP TABLE DishPhoto; ALTER TABLE Dish DROP COLUMN version;
           DROP TABLE ProblemNote; DROP TABLE StatusChange; DROP TABLE Session; DROP TABLE RefusedSignIn; DROP TABLE Employee;
           PRAGMA user_version = 1;`);
  db.close();
  const run = removeStaff(dataDir, 'elena');
  assert.equal(run.code, 1);
  assert.match(run.output, /^No staff member elena\.$/m);
  const after = openDb(dataDir);
  assert.equal(after.prepare('PRAGMA user_version').get().user_version, 4);
  assert.equal(after.prepare('SELECT count(*) AS n FROM Employee').get().n, 0);
  after.close();
});
