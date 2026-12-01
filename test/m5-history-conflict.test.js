// Story M5, history and conflicts (plan Test Plan, data-model.md "DishChange").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, openDb } from './helpers.js';

// --- The DishChange table (data-model.md, Migration step 3) ---

const FIELDS = ['added', 'name', 'description', 'ingredients', 'price', 'tags', 'containsNuts', 'available', 'stock', 'endDate'];

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  const insert = db.prepare(
    `INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version)
     VALUES (?, ?, ?, ?, ?, '2026-11-29T17:10:00.000Z', ?)`,
  );
  return { db, add: (dishCode, field, version, employee = 'luis', oldValue = '1', newValue = '2') => insert.run(dishCode, field, oldValue, newValue, employee, version) };
}

test('DishChange refuses an unknown field and takes each of the ten allowed ones', () => {
  const { db, add } = schemaDb();
  try {
    assert.throws(() => add('M1', 'colour', 2), /CHECK constraint failed/);
    FIELDS.forEach((field, i) => add('M1', field, i + 2));
    assert.equal(db.prepare('SELECT count(*) AS n FROM DishChange').get().n, 10);
  } finally {
    db.close();
  }
});

test('DishChange refuses an unknown dish or employee', () => {
  const { db, add } = schemaDb();
  try {
    assert.throws(() => add('X9', 'price', 2), /FOREIGN KEY constraint failed/);
    assert.throws(() => add('M1', 'price', 2, 'nobody'), /FOREIGN KEY constraint failed/);
  } finally {
    db.close();
  }
});

test('FR-M5-08 DishChange refuses a second row for the same dish, version and field', () => {
  const { db, add } = schemaDb();
  try {
    add('M1', 'price', 2);
    assert.throws(() => add('M1', 'price', 2, 'elena'), /UNIQUE constraint failed/);
    add('M1', 'description', 2);
  } finally {
    db.close();
  }
});

test('FR-M5-02 an added row has no old or new value', () => {
  const { db, add } = schemaDb();
  try {
    add('M1', 'added', 1, 'luis', null, null);
    const row = db.prepare("SELECT oldValue, newValue FROM DishChange WHERE field = 'added'").get();
    assert.deepStrictEqual({ ...row }, { oldValue: null, newValue: null });
  } finally {
    db.close();
  }
});

test('Dish.version can\'t be NULL', () => {
  const { db } = schemaDb();
  try {
    assert.throws(() => db.prepare("UPDATE Dish SET version = NULL WHERE code = 'M1'").run(), /NOT NULL constraint failed/);
  } finally {
    db.close();
  }
});

// --- M5 through the routes (contracts/menu-admin-api.md, research R4, R9) ---
import { spawnSync } from 'node:child_process';
import {
  ROOT, startServer, signIn, staffFetch, setDish, readDish, readChanges, orderSnapshot, placeTracked, trackFetch,
} from './helpers.js';

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica, open
const TEN_PAST = Date.parse('2026-11-29T17:10:00Z');

// A fresh server at MOMENT with luis's and elena's cookies.
async function admin(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookies = { luis: await signIn(server, 'luis'), elena: await signIn(server, 'elena') };
    const save = async (code, body, who = 'luis') => {
      const res = await staffFetch(server, `/api/staff/menu/${code}`, { method: 'POST', cookie: cookies[who], body });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : undefined };
    };
    const dish = async (code) => {
      const res = await staffFetch(server, '/api/staff/menu', { cookie: cookies.luis });
      return (await res.json()).dishes.find((d) => d.code === code);
    };
    const history = async (code, cookie = cookies.luis) => {
      const res = await staffFetch(server, `/api/staff/menu/${code}/history`, { cookie });
      return { status: res.status, body: await res.json() };
    };
    await fn({ server, cookies, save, dish, history });
  } finally {
    await server.close();
  }
}

// The rows a save wrote, without the id and time (checked on their own).
const rowsOf = (server, code, version) =>
  readChanges(server, code)
    .filter((r) => r.version === version)
    .map(({ field, oldValue, newValue, employeeId }) => ({ field, oldValue, newValue, employeeId }));

const atTenPast = (at) => {
  const t = Date.parse(at);
  return t >= TEN_PAST && t < TEN_PAST + 60e3;
};

test('FR-M5-01 SC-006 each sold out, back in stock and stock save writes one DishChange per changed field', async () => {
  await admin(async ({ server, save }) => {
    await server.clock.advance(10 * 60e3);
    // Mark sold out, then Back in stock.
    assert.equal((await save('D2', { version: 1, changes: { available: false } })).status, 200);
    assert.deepStrictEqual(rowsOf(server, 'D2', 2), [{ field: 'available', oldValue: 'true', newValue: 'false', employeeId: 'luis' }]);
    assert.equal((await save('D2', { version: 2, changes: { available: true } })).status, 200);
    assert.deepStrictEqual(rowsOf(server, 'D2', 3), [{ field: 'available', oldValue: 'false', newValue: 'true', employeeId: 'luis' }]);
    // A stock count.
    setDish(server, 'M1', { stock: 8 });
    assert.equal((await save('M1', { version: 1, stockSeen: 8, changes: { stock: '0' } })).status, 200);
    assert.deepStrictEqual(rowsOf(server, 'M1', 2), [{ field: 'stock', oldValue: '8', newValue: '0', employeeId: 'luis' }]);
    // Back in stock at 0 with a count.
    setDish(server, 'T1', { available: false, stock: 0 });
    assert.equal((await save('T1', { version: 1, stockSeen: 0, changes: { available: true, stock: '15' } })).status, 200);
    assert.deepStrictEqual(
      rowsOf(server, 'T1', 2).sort((a, b) => a.field.localeCompare(b.field)),
      [
        { field: 'available', oldValue: 'false', newValue: 'true', employeeId: 'luis' },
        { field: 'stock', oldValue: '0', newValue: '15', employeeId: 'luis' },
      ],
    );
    for (const code of ['D2', 'M1', 'T1']) {
      for (const r of readChanges(server, code)) assert.ok(atTenPast(r.changedAt), `${code} ${r.field} at ${r.changedAt}`);
      assert.equal(readDish(server, code).version, Math.max(...readChanges(server, code).map((r) => r.version)));
    }
  });
});

test('FR-M5-13 a two-field save writes two rows with one version, one employee and one time', async () => {
  await admin(async ({ server, save }) => {
    setDish(server, 'T1', { available: false, stock: 0 });
    const r = await save('T1', { version: 1, stockSeen: 0, changes: { available: true, stock: '15' } }, 'elena');
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 2);
    const rows = readChanges(server, 'T1');
    assert.equal(rows.length, 2);
    assert.deepStrictEqual(new Set(rows.map((x) => x.version)), new Set([2]));
    assert.deepStrictEqual(new Set(rows.map((x) => x.employeeId)), new Set(['elena']));
    assert.equal(new Set(rows.map((x) => x.changedAt)).size, 1);
  });
});

test('FR-M5-03 the history lists every change newest first, in restaurant time, with no added entry for a seed dish', async () => {
  await admin(async ({ save, history }) => {
    await save('D2', { version: 1, changes: { available: false } });
    await new Promise((r) => setTimeout(r, 5));
    await save('D2', { version: 2, stockSeen: 50, changes: { stock: '30' } }, 'elena');
    const r = await history('D2');
    assert.equal(r.status, 200);
    assert.deepStrictEqual(Object.keys(r.body), ['code', 'entries']);
    assert.equal(r.body.code, 'D2');
    const entries = r.body.entries;
    assert.equal(entries.length, 2);
    for (const e of entries) assert.deepStrictEqual(Object.keys(e), ['field', 'from', 'to', 'employee', 'time', 'version']);
    assert.deepStrictEqual(
      entries.map(({ field, from, to, employee, version }) => ({ field, from, to, employee, version })),
      [
        { field: 'stock', from: 50, to: 30, employee: 'Elena', version: 3 },
        { field: 'available', from: true, to: false, employee: 'Luis', version: 2 },
      ],
    );
    assert.ok(entries.every((e) => e.field !== 'added'));
    assert.equal(entries[1].time.label, '11:00');
  });
});

test('FR-M5-03 a change at 17:10Z is labelled 11:10, and an unknown dish gets 404', async () => {
  await admin(async ({ server, save, history }) => {
    await server.clock.advance(10 * 60e3);
    await save('D2', { version: 1, changes: { available: false } });
    const [entry] = (await history('D2')).body.entries;
    assert.ok(atTenPast(entry.time.at));
    assert.equal(entry.time.label, '11:10');
    const miss = await history('X9');
    assert.equal(miss.status, 404);
    assert.deepStrictEqual(miss.body, { reason: 'not_found' });
    const seed = await history('M1');
    assert.deepStrictEqual(seed.body, { code: 'M1', entries: [] });
  });
});

test('FR-M5-04 after npm run remove-staff -- elena, her entries still say Elena', async () => {
  await admin(async ({ server, save, history }) => {
    await save('D2', { version: 1, changes: { available: false } }, 'elena');
    const r = spawnSync('npm', ['run', '--silent', 'remove-staff', '--', 'elena'], {
      cwd: ROOT,
      env: { ...process.env, DATA_DIR: server.dataDir },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const [entry] = (await history('D2')).body.entries;
    assert.equal(entry.employee, 'Elena');
  });
});

test('FR-M5-07 a save on an old version gets 409 and saves nothing; each saved change adds 1 to the version', async () => {
  await admin(async ({ server, save }) => {
    let r = await save('D2', { version: 1, changes: { available: false } });
    assert.equal(r.body.version, 2);
    r = await save('D2', { version: 2, stockSeen: 50, changes: { stock: '40' } });
    assert.equal(r.body.version, 3);
    const before = readDish(server, 'D2');
    const rows = readChanges(server, 'D2').length;
    r = await save('D2', { version: 1, changes: { available: true } }, 'elena');
    assert.equal(r.status, 409);
    assert.equal(r.body.reason, 'conflict');
    assert.deepStrictEqual(readDish(server, 'D2'), before);
    assert.equal(readChanges(server, 'D2').length, rows);
  });
});

test('FR-M5-09 the 409 holds the current dish and lastChange with every field of the last save', async () => {
  await admin(async ({ server, save, dish }) => {
    // One field.
    await server.clock.advance(10 * 60e3);
    setDish(server, 'M1', { stock: 8 });
    await save('M1', { version: 1, stockSeen: 8, changes: { stock: '0' } }, 'elena');
    let r = await save('M1', { version: 1, changes: { available: false } });
    assert.equal(r.status, 409);
    assert.deepStrictEqual(Object.keys(r.body), ['reason', 'dish', 'lastChange']);
    assert.deepStrictEqual(r.body.dish, await dish('M1'));
    assert.deepStrictEqual(Object.keys(r.body.lastChange), ['employee', 'time', 'changes']);
    assert.equal(r.body.lastChange.employee, 'Elena');
    assert.equal(r.body.lastChange.time.label, '11:10');
    assert.deepStrictEqual(r.body.lastChange.changes, [{ field: 'stock', from: 8, to: 0 }]);
    // Two fields.
    setDish(server, 'T1', { available: false, stock: 0 });
    await save('T1', { version: 1, stockSeen: 0, changes: { available: true, stock: '15' } }, 'elena');
    r = await save('T1', { version: 1, stockSeen: 0, changes: { stock: '3' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.reason, 'conflict');
    assert.deepStrictEqual(
      [...r.body.lastChange.changes].sort((a, b) => a.field.localeCompare(b.field)),
      [{ field: 'available', from: false, to: true }, { field: 'stock', from: 0, to: 15 }],
    );
  });
});

test('FR-M2-08 another employee\'s stock save on the same version is a conflict, not stock_changed', async () => {
  await admin(async ({ save }) => {
    assert.equal((await save('D2', { version: 1, stockSeen: 50, changes: { stock: '30' } }, 'elena')).status, 200);
    const r = await save('D2', { version: 1, stockSeen: 50, changes: { stock: '20' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.reason, 'conflict');
    assert.equal(r.body.dish.stock, 30);
  });
});

test('FR-M5-10 saving again with the version and stock from the 409 is checked again and saved', async () => {
  await admin(async ({ save }) => {
    await save('D2', { version: 1, stockSeen: 50, changes: { stock: '0' } }, 'elena');
    const refused = await save('D2', { version: 1, stockSeen: 50, changes: { stock: '20' } });
    assert.equal(refused.status, 409);
    const { version, stock } = refused.body.dish;
    const r = await save('D2', { version, stockSeen: stock, changes: { stock: '20' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.stock, 20);
    assert.equal(r.body.version, version + 1);
  });
});

test('FR-M5-08 SC-003 100 times, a stock save and a Mark sold out on the same version: one saved, one conflict naming the winner', async () => {
  await admin(async ({ server, save, dish }) => {
    for (let i = 0; i < 100; i++) {
      const d = await dish('D2');
      const rowsBefore = readChanges(server, 'D2').length;
      const [luis, elena] = await Promise.all([
        save('D2', { version: d.version, stockSeen: d.stock, changes: { stock: d.stock === 10 ? '11' : '10' } }, 'luis'),
        save('D2', { version: d.version, changes: { available: !d.available } }, 'elena'),
      ]);
      const statuses = [luis.status, elena.status].sort();
      assert.deepStrictEqual(statuses, [200, 409], `run ${i}`);
      const [winner, loser] = luis.status === 200 ? ['Luis', elena] : ['Elena', luis];
      assert.equal(loser.body.reason, 'conflict', `run ${i}`);
      assert.equal(loser.body.lastChange.employee, winner, `run ${i}`);
      assert.equal(readChanges(server, 'D2').length, rowsBefore + 1, `run ${i}`);
      assert.equal(readDish(server, 'D2').version, d.version + 1, `run ${i}`);
    }
  });
});

test('FR-M5-08 M5 scenario 6 100 times, two Mark sold outs at once mark it once with one entry', async () => {
  await admin(async ({ server, save, dish }) => {
    for (let i = 0; i < 100; i++) {
      let d = await dish('D2');
      if (!d.available) d = (await save('D2', { version: d.version, changes: { available: true } })).body;
      const [a, b] = await Promise.all([
        save('D2', { version: d.version, changes: { available: false } }, 'luis'),
        save('D2', { version: d.version, changes: { available: false } }, 'elena'),
      ]);
      assert.deepStrictEqual([a.status, b.status].sort(), [200, 409], `run ${i}`);
      const loser = a.status === 409 ? a : b;
      assert.deepStrictEqual(loser.body.lastChange.changes, [{ field: 'available', from: true, to: false }], `run ${i}`);
      assert.equal(loser.body.dish.available, false);
      assert.deepStrictEqual(rowsOf(server, 'D2', d.version + 1).map((r) => r.field), ['available'], `run ${i}`);
    }
    assert.equal(readChanges(server, 'D2').filter((r) => r.field === 'available' && r.newValue === 'false').length, 100);
  });
});

test('FR-M5-05 SC-005 sold out, back in stock and stock changes never touch a placed order', async () => {
  await admin(async ({ server, cookies, save }) => {
    const { number, token } = await placeTracked(server);
    const staffOrder = async () => (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: cookies.luis })).json();
    const tracked = async () => {
      const { checked, ...rest } = (await trackFetch(server, token)).body;
      return rest;
    };
    const before = { snapshot: orderSnapshot(server), staff: await staffOrder(), track: await tracked() };
    await save('M1', { version: 1, changes: { available: false } });
    await save('M1', { version: 2, changes: { available: true } });
    await save('M1', { version: 3, stockSeen: 39, changes: { stock: '5' } });
    await save('D2', { version: 1, stockSeen: 48, changes: { stock: '0' } });
    assert.equal(readDish(server, 'M1').version, 4);
    assert.equal(readDish(server, 'D2').version, 2);
    assert.deepStrictEqual(orderSnapshot(server), before.snapshot);
    assert.deepStrictEqual(await staffOrder(), before.staff);
    assert.deepStrictEqual(await tracked(), before.track);
  });
});

test('FR-M5-06 SC-004 the very next /api/menu shows each saved change and has no version key', async () => {
  await admin(async ({ server, save }) => {
    const menuDish = async (code) => (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes.find((d) => d.code === code);
    await save('D2', { version: 1, changes: { available: false } });
    let d = await menuDish('D2');
    assert.equal(d.available, false);
    assert.equal(d.soldOut, true);
    assert.ok(!Object.hasOwn(d, 'version'));
    await save('D2', { version: 2, changes: { available: true } });
    assert.equal((await menuDish('D2')).soldOut, false);
    await save('D2', { version: 3, stockSeen: 50, changes: { stock: '7' } });
    d = await menuDish('D2');
    assert.equal(d.stock, 7);
    assert.ok(!Object.hasOwn(d, 'version'));
  });
});
