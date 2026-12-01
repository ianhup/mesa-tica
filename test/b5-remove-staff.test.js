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
