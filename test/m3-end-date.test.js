// Story M3, seasonal end dates (plan Test Plan, contracts/menu-admin-api.md, research R10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDataDir, runSetup, startServer, signIn, staffFetch, setDish, readDish, readChanges, orderSnapshot, placeTracked,
} from './helpers.js';
import { filterMenu } from '../public/js/menu-filter.js';

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica: today is 2026-11-29

// A fresh server at MOMENT and luis's cookie for one test.
async function admin(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    let cookie = await signIn(server, 'luis');
    // Moves the server clock; a jump past the 8-hour sign-in needs a new one.
    const advance = async (ms) => {
      await server.clock.advance(ms);
      cookie = await signIn(server, 'luis');
    };
    const dish = async (code) => {
      const res = await staffFetch(server, '/api/staff/menu', { cookie });
      return (await res.json()).dishes.find((d) => d.code === code);
    };
    const save = async (code, changes) => {
      const d = await dish(code);
      const body = { version: d.version, changes, ...(Object.hasOwn(changes, 'stock') ? { stockSeen: d.stock } : {}) };
      const res = await staffFetch(server, `/api/staff/menu/${code}`, { method: 'POST', cookie, body });
      return { status: res.status, body: await res.json() };
    };
    const menu = async () => (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes;
    await fn({ server, dish, save, menu, advance });
  } finally {
    await server.close();
  }
}

test('FR-M3-01 an end date of today or a later day is saved', async () => {
  await admin(async ({ save }) => {
    let r = await save('M1', { endDate: '2026-11-29' });
    assert.equal(r.status, 200);
    assert.equal(r.body.endDate, '2026-11-29');
    assert.equal(r.body.ended, false);
    r = await save('M1', { endDate: '2026-11-30' });
    assert.equal(r.status, 200);
    assert.equal(r.body.endDate, '2026-11-30');
  });
});

test('FR-M3-02 a past end date gets end_date_past and saves nothing', async () => {
  await admin(async ({ server, save }) => {
    const before = readDish(server, 'M1');
    const r = await save('M1', { endDate: '2026-11-28' });
    assert.equal(r.status, 422);
    assert.deepStrictEqual(r.body, { reason: 'invalid', errors: { endDate: 'end_date_past' } });
    assert.deepStrictEqual(readDish(server, 'M1'), before);
    assert.deepStrictEqual(readChanges(server, 'M1'), []);
  });
});

test('FR-M3-02 on a dish whose end date passed, Mark sold out and a stock count are saved and the date kept', async () => {
  await admin(async ({ server, save }) => {
    setDish(server, 'D3', { endDate: '2026-11-27' });
    let r = await save('D3', { available: false });
    assert.equal(r.status, 200);
    assert.equal(r.body.endDate, '2026-11-27');
    r = await save('D3', { stock: '9' });
    assert.equal(r.status, 200);
    assert.equal(r.body.stock, 9);
    assert.equal(readDish(server, 'D3').endDate, '2026-11-27');
  });
});

test('FR-M3-03 FR-M1-07 an end date that passed can be moved later or removed, and ended follows', async () => {
  await admin(async ({ server, dish, save }) => {
    setDish(server, 'D3', { endDate: '2026-11-27' });
    assert.equal((await dish('D3')).ended, true);
    let r = await save('D3', { endDate: '2026-12-31' });
    assert.equal(r.status, 200);
    assert.equal(r.body.ended, false);
    assert.equal((await dish('D3')).ended, false);
    r = await save('D3', { endDate: null });
    assert.equal(r.status, 200);
    assert.equal(r.body.endDate, null);
    assert.equal(r.body.ended, false);
  });
});

test('FR-M3-04 FR-M3-05 FR-M1-07 customers see the dish through 23:59 of its end date, and again once it is moved or removed', async () => {
  await admin(async ({ dish, save, menu, advance }) => {
    assert.equal((await save('D3', { endDate: '2026-11-30' })).status, 200);
    await advance(Date.parse('2026-12-01T05:59:00Z') - Date.parse(MOMENT)); // 23:59 on 30 Nov
    assert.ok((await menu()).some((d) => d.code === 'D3'));
    assert.equal((await dish('D3')).ended, false);
    await advance(60e3); // 00:00 on 1 Dec
    let dishes = await menu();
    assert.ok(!dishes.some((d) => d.code === 'D3'));
    assert.deepStrictEqual(filterMenu(dishes, 'piña', []), []);
    assert.equal((await dish('D3')).ended, true);
    // Moved to today: back.
    assert.equal((await save('D3', { endDate: '2026-12-01' })).status, 200);
    assert.ok((await menu()).some((d) => d.code === 'D3'));
    assert.equal((await dish('D3')).ended, false);
    // Ends again at midnight, then removed: back.
    await advance(24 * 3600e3);
    assert.ok(!(await menu()).some((d) => d.code === 'D3'));
    assert.equal((await save('D3', { endDate: null })).status, 200);
    dishes = await menu();
    assert.ok(dishes.some((d) => d.code === 'D3'));
    assert.deepStrictEqual(filterMenu(dishes, 'piña', []).map((d) => d.code), ['D3']);
  });
});

test('FR-M5-01 each end date save writes one endDate entry', async () => {
  await admin(async ({ server, save }) => {
    await save('D3', { endDate: null });
    await save('D3', { endDate: '2026-12-05' });
    const rows = readChanges(server, 'D3').map(({ field, oldValue, newValue, employeeId, version }) => ({ field, oldValue, newValue, employeeId, version }));
    assert.deepStrictEqual(rows, [
      { field: 'endDate', oldValue: '"2026-12-31"', newValue: 'null', employeeId: 'luis', version: 2 },
      { field: 'endDate', oldValue: 'null', newValue: '"2026-12-05"', employeeId: 'luis', version: 3 },
    ]);
  });
});

test('FR-M5-05 end date changes never touch a placed order', async () => {
  await admin(async ({ server, save }) => {
    await placeTracked(server, [{ dishCode: 'D3', quantity: 1 }, { dishCode: 'M1', quantity: 1 }]);
    const before = orderSnapshot(server);
    await save('D3', { endDate: '2026-11-29' });
    await save('D3', { endDate: null });
    await save('M1', { endDate: '2026-12-02' });
    assert.deepStrictEqual(orderSnapshot(server), before);
  });
});

test('an endDate that isn\'t a YYYY-MM-DD day or null gets 400 bad_request', async () => {
  await admin(async ({ server, dish }) => {
    const cookie = await signIn(server, 'luis');
    const before = readDish(server, 'M1');
    const { version } = await dish('M1');
    for (const endDate of [20261130, '2026-02-30', '30/11/2026', '2026-11-30T00:00', '', true]) {
      const res = await staffFetch(server, '/api/staff/menu/M1', { method: 'POST', cookie, body: { version, changes: { endDate } } });
      assert.equal(res.status, 400, JSON.stringify(endDate));
      assert.deepStrictEqual(await res.json(), { reason: 'bad_request' });
    }
    assert.deepStrictEqual(readDish(server, 'M1'), before);
  });
});
