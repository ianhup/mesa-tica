// Add an employee (contracts/staff-commands.md "npm run add-staff").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { ROOT, makeDataDir, runSetup, openDb, startServer, staffFetch } from './helpers.js';
import { readPassword } from '../src/staff/read-password.js';
import { migrate } from '../src/db.js';
import { StaffStore } from '../src/data/staff-store.js';

const SECRET = 'ana-test-pass';
const USAGE = /^Usage: npm run add-staff -- <username> "<display name>"$/m;

// input is what is piped to stdin. No output may ever hold the password.
function addStaff(dataDir, args, input = `${SECRET}\n`) {
  const r = spawnSync('npm', ['run', '--silent', 'add-staff', '--', ...args], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: dataDir },
    input,
    encoding: 'utf8',
  });
  const output = `${r.stdout}${r.stderr}`;
  assert.ok(!output.includes(SECRET), `add-staff output holds the password:\n${output}`);
  return { code: r.status, output };
}

const employees = (dataDir) => {
  const db = openDb(dataDir);
  try {
    return db.prepare('SELECT username, displayName, passwordHash, onStaff FROM Employee ORDER BY username').all().map((r) => ({ ...r }));
  } finally {
    db.close();
  }
};

const setUp = () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  return dataDir;
};

test('add-staff with a piped password adds the employee, who signs in through the server', async () => {
  const dataDir = setUp();
  const { code, output } = addStaff(dataDir, ['ana', '  Ana María  '], `${SECRET}\nsecond line\n`);
  assert.equal(code, 0, output);
  assert.match(output, /^ana is on the staff\.$/m);
  const ana = employees(dataDir).find((e) => e.username === 'ana');
  assert.equal(ana.displayName, 'Ana María');
  assert.equal(ana.onStaff, 1);
  assert.match(ana.passwordHash, /^scrypt:/);

  const server = await startServer({ dataDir });
  try {
    const res = await staffFetch(server, '/api/staff/sign-in', { method: 'POST', body: { username: 'ana', password: SECRET } });
    assert.equal(res.status, 200);
    assert.deepStrictEqual(await res.json(), { displayName: 'Ana María' });
    assert.ok(!server.output().includes(SECRET));
  } finally {
    await server.close();
  }
  assertNotOnDisk(dataDir);
});

test('add-staff leaves an existing or removed employee unchanged, without reading a password', () => {
  const dataDir = setUp();
  const db = openDb(dataDir);
  db.prepare("UPDATE Employee SET onStaff = 0 WHERE username = 'elena'").run();
  db.close();
  const before = employees(dataDir);
  for (const input of [`${SECRET}\n`, '']) {
    let run = addStaff(dataDir, ['luis', 'Other'], input);
    assert.equal(run.code, 1);
    assert.match(run.output, /^luis is already on the staff\. Nothing changed\.$/m);
    run = addStaff(dataDir, ['elena', 'Other'], input);
    assert.equal(run.code, 1);
    assert.match(run.output, /^elena was removed from the staff\. Nothing changed\.$/m);
  }
  assert.deepStrictEqual(employees(dataDir), before);
});

test('add-staff refuses wrong arguments, names and passwords, and changes nothing', () => {
  const dataDir = setUp();
  const before = employees(dataDir);
  const refused = (args, message, input) => {
    const run = addStaff(dataDir, args, input);
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, message);
  };
  for (const args of [[], ['ana'], ['ana', 'Ana', SECRET]]) refused(args, USAGE);
  for (const username of ['Ana', 'ana1', '', 'a'.repeat(201)]) {
    refused([username, 'Ana'], /^The username must be 1 to 200 lowercase letters, a to z\.$/m);
  }
  refused(['ana', '   '], /^The display name must not be empty\.$/m);
  for (const input of ['', '\n']) refused(['ana', 'Ana'], /^No password given\. Nothing changed\.$/m, input);
  refused(['ana', 'Ana'], /^The password must be at most 200 characters\. Nothing changed\.$/m, `${SECRET.padEnd(201, 'x')}\n`);
  assert.deepStrictEqual(employees(dataDir), before);
});

test('add-staff brings an older DB up to date, and takes a 200 character password with no newline', () => {
  const dataDir = makeDataDir();
  const db = openDb(dataDir);
  migrate(db, 1);
  db.close();
  const { code, output } = addStaff(dataDir, ['ana', 'Ana'], SECRET.padEnd(200, 'x'));
  assert.equal(code, 0, output);
  assert.deepStrictEqual(employees(dataDir).map((e) => e.username), ['ana']);
});

// Both commands, run by node from cwd, so the project's ./data is never touched. DATA_DIR
// undefined leaves it unset.
const COMMANDS = [
  { script: 'add-staff', args: ['ana', 'Ana'], done: 'ana is on the staff.\n' },
  { script: 'remove-staff', args: ['luis'], done: 'luis is off the staff.\n' },
];
function command({ script, args }, cwd, dataDir) {
  const env = { ...process.env, DATA_DIR: dataDir };
  if (dataDir === undefined) delete env.DATA_DIR;
  const r = spawnSync(
    process.execPath,
    ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'scripts', `${script}.js`), ...args],
    { cwd, env, input: `${SECRET}\n`, encoding: 'utf8' },
  );
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

// The real path, as the command sees its working directory (macOS links /var to /private/var).
const makeCwd = () => fs.realpathSync(makeDataDir());
const tree = (dir) => fs.readdirSync(dir, { recursive: true }).sort();

test('add-staff and remove-staff never make a database, and say which file they looked for', () => {
  const states = {
    'no folder': () => {},
    'no file': (dir) => fs.mkdirSync(dir),
    'empty file': (dir) => {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'mesa.sqlite'), '');
    },
    'a file where the folder should be': (dir) => fs.writeFileSync(dir, 'x'),
  };
  // [DATA_DIR, the folder it means, the note]
  const settings = [
    [undefined, 'data', ' (DATA_DIR is not set)'],
    ['', 'data', ' (DATA_DIR is not set)'],
    ['elsewhere', 'elsewhere', ''],
  ];
  for (const cmd of COMMANDS) {
    for (const [state, make] of Object.entries(states)) {
      for (const [dataDir, folder, note] of settings) {
        const cwd = makeCwd();
        make(path.join(cwd, folder));
        const before = tree(cwd);
        const label = `${cmd.script}, ${state}, DATA_DIR ${JSON.stringify(dataDir)}`;
        assert.deepStrictEqual(command(cmd, cwd, dataDir), {
          code: 1,
          stdout: '',
          stderr: `No database at ${path.join(cwd, folder, 'mesa.sqlite')}${note}. Nothing changed.\n`,
        }, label);
        assert.deepStrictEqual(tree(cwd), before, label);
      }
    }
  }
});

test('with DATA_DIR not set and ./data/mesa.sqlite there, both commands use it and say so', () => {
  for (const cmd of COMMANDS) {
    const cwd = makeCwd();
    runSetup(path.join(cwd, 'data'));
    assert.deepStrictEqual(command(cmd, cwd, undefined), {
      code: 0,
      stdout: cmd.done,
      stderr: `DATA_DIR is not set; using ${path.join(cwd, 'data', 'mesa.sqlite')}.\n`,
    });
  }
});

test('with DATA_DIR set and a database there, neither command says anything more', () => {
  for (const cmd of COMMANDS) {
    assert.deepStrictEqual(command(cmd, makeCwd(), setUp()), { code: 0, stdout: cmd.done, stderr: '' });
  }
});

// Every file under DATA_DIR, the database and its journals included.
function assertNotOnDisk(dataDir) {
  for (const entry of fs.readdirSync(dataDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    assert.ok(!fs.readFileSync(file).includes(SECRET), `${file} holds the password`);
  }
}

// The real command, told that the piped stdin is a terminal.
function addStaffOnTerminal(dataDir, input) {
  const fakeTerminal = 'data:text/javascript,process.stdin.isTTY=true;process.stdin.setRawMode=()=>{}';
  const r = spawnSync(
    process.execPath,
    ['--disable-warning=ExperimentalWarning', '--import', fakeTerminal, 'scripts/add-staff.js', 'ana', 'Ana'],
    { cwd: ROOT, env: { ...process.env, DATA_DIR: dataDir }, input, encoding: 'utf8' },
  );
  assert.ok(!`${r.stdout}${r.stderr}`.includes(SECRET), 'add-staff output holds the password');
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('the command on a terminal prompts on stderr only and adds the employee when the entries match', () => {
  const dataDir = setUp();
  assert.deepStrictEqual(addStaffOnTerminal(dataDir, `${SECRET}\r${SECRET}\r`), {
    code: 0,
    stdout: 'ana is on the staff.\n',
    stderr: 'Password: \nPassword again: \n',
  });
  assert.ok(employees(dataDir).some((e) => e.username === 'ana'));
  assertNotOnDisk(dataDir);
});

test('the command on a terminal adds nobody when the entries differ', () => {
  const dataDir = setUp();
  const before = employees(dataDir);
  assert.deepStrictEqual(addStaffOnTerminal(dataDir, `${SECRET}\r${SECRET}x\r`), {
    code: 1,
    stdout: '',
    stderr: "Password: \nPassword again: \nThe passwords don't match. Nothing changed.\n",
  });
  assert.deepStrictEqual(employees(dataDir), before);
});

test('addEmployee reports who already holds the username, and does not swallow a CHECK failure', () => {
  const dataDir = setUp();
  const before = employees(dataDir);
  const db = openDb(dataDir);
  try {
    const store = new StaffStore(db);
    assert.equal(store.addEmployee('luis', 'Other', 'hash'), 'already_on_staff');
    assert.deepStrictEqual(employees(dataDir), before);
    store.removeEmployee('luis');
    assert.equal(store.addEmployee('luis', 'Other', 'hash'), 'removed');
    assert.throws(() => store.addEmployee('Ana', 'Ana', 'hash'), /CHECK/);
    assert.equal(store.addEmployee('ana', 'Ana', 'hash'), 'added');
  } finally {
    db.close();
  }
});

// A terminal: readPassword gets one chunk of typing per prompt.
async function type(...entries) {
  const input = new PassThrough();
  const output = new PassThrough();
  const raw = [];
  input.isTTY = true;
  input.setRawMode = (on) => raw.push(on);
  let shown = '';
  output.setEncoding('utf8').on('data', (text) => {
    shown += text;
    if (text.endsWith(': ')) {
      const entry = entries.shift();
      if (entry !== undefined) setImmediate(() => input.write(entry));
    }
  });
  const password = await readPassword(input, output);
  assert.ok(!shown.includes(SECRET), `the terminal shows the password:\n${shown}`);
  assert.equal(raw[0], true);
  assert.equal(raw.at(-1), false, 'the terminal is left in raw mode');
  return { password, shown };
}

test('on a terminal the password is asked twice and never echoed', async () => {
  const { password, shown } = await type(`${SECRET}\r`, `${SECRET}\r`);
  assert.equal(password, SECRET);
  assert.equal(shown, 'Password: \nPassword again: \n');
});

test('on a terminal two different entries give null', async () => {
  assert.equal((await type(`${SECRET}\r`, `${SECRET}x\r`)).password, null);
});

test('on a terminal an empty entry, Ctrl-C or Ctrl-D gives no password and restores the terminal', { timeout: 5000 }, async () => {
  for (const entry of ['\r', '\x04', '\x03', `${SECRET}\x03`, `${SECRET}\x04`]) {
    assert.equal((await type(entry)).password, '', JSON.stringify(entry));
    assert.equal((await type(`${SECRET}\r`, entry)).password, '', `second ${JSON.stringify(entry)}`);
  }
});

test('on a terminal Ctrl-Z does not suspend, which would turn echo back on', async (t) => {
  const kill = t.mock.method(process, 'kill', () => true); // unfixed, readline stops this process
  const entry = `${SECRET.slice(0, 3)}\x1a${SECRET.slice(3)}\r`;
  const { password } = await type(entry, entry);
  assert.equal(kill.mock.callCount(), 0);
  assert.equal(password, SECRET);
});

test('on a terminal Up arrow does not recall the first entry', async () => {
  assert.equal((await type(`${SECRET}\r`, '\x1b[A\r')).password, '');
});
