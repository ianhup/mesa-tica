// Story M2, sold out and stock (plan Test Plan, contracts/menu-admin-api.md "POST /api/staff/menu/{code}",
// research R3 to R6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, setDish, readDish, placeTracked } from './helpers.js';

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica, open

// A fresh server at MOMENT and luis's cookie for one test.
async function admin(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookie = await signIn(server, 'luis');
    const save = async (code, body, c = cookie) => {
      const res = await staffFetch(server, `/api/staff/menu/${code}`, { method: 'POST', cookie: c, body });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : undefined, text };
    };
    const dish = async (code) => {
      const res = await staffFetch(server, '/api/staff/menu', { cookie });
      return (await res.json()).dishes.find((d) => d.code === code);
    };
    // Saves a stock count on the version and stock the list shows now.
    const setStock = async (code, stock) => {
      const d = await dish(code);
      return save(code, { version: d.version, stockSeen: d.stock, changes: { stock } });
    };
    await fn({ server, cookie, save, dish, setStock });
  } finally {
    await server.close();
  }
}

const customerDish = async (server, code) => (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes.find((d) => d.code === code);

test('FR-M2-01 Mark sold out keeps the stock and gives a new version', async () => {
  await admin(async ({ server, save }) => {
    const r = await save('D2', { version: 1, changes: { available: false } });
    assert.equal(r.status, 200);
    assert.equal(r.body.code, 'D2');
    assert.equal(r.body.available, false);
    assert.equal(r.body.stock, 50);
    assert.equal(r.body.version, 2);
    assert.equal(r.body.soldOut, true);
    assert.equal(r.body.soldOutWhy, 'staff');
    assert.equal(readDish(server, 'D2').available, 0);
  });
});

test('FR-M2-02 Back in stock clears the mark', async () => {
  await admin(async ({ save }) => {
    await save('D2', { version: 1, changes: { available: false } });
    const r = await save('D2', { version: 2, changes: { available: true } });
    assert.equal(r.status, 200);
    assert.equal(r.body.available, true);
    assert.equal(r.body.soldOut, false);
    assert.equal(r.body.version, 3);
  });
});

test('FR-M2-03 Back in stock at 0 left needs a count, then saves both with one version', async () => {
  await admin(async ({ server, save }) => {
    setDish(server, 'T1', { available: false, stock: 0 });
    const before = readDish(server, 'T1');
    let r = await save('T1', { version: 1, changes: { available: true } });
    assert.equal(r.status, 422);
    assert.deepStrictEqual(r.body, { reason: 'invalid', errors: { stock: 'stock_required' } });
    assert.deepStrictEqual(readDish(server, 'T1'), before);

    r = await save('T1', { version: 1, stockSeen: 0, changes: { available: true, stock: '15' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.available, true);
    assert.equal(r.body.stock, 15);
    assert.equal(r.body.version, 2);
  });
});

test('FR-M2-04 a count from 0 to 999 is saved as a number, spaces trimmed', async () => {
  await admin(async ({ server, setStock }) => {
    for (const [typed, stored] of [['0', 0], ['999', 999], [' 12 ', 12]]) {
      const r = await setStock('M1', typed);
      assert.equal(r.status, 200, typed);
      assert.equal(r.body.stock, stored, typed);
      assert.equal(readDish(server, 'M1').stock, stored, typed);
    }
  });
});

test('FR-M2-05 a negative, fraction, text, empty or over-999 count is refused and nothing saved', async () => {
  await admin(async ({ server, setStock }) => {
    const before = readDish(server, 'M1');
    for (const typed of ['-1', '1.5', 'abc', '1000', '']) {
      const r = await setStock('M1', typed);
      assert.equal(r.status, 422, typed);
      assert.deepStrictEqual(r.body, { reason: 'invalid', errors: { stock: 'stock_format' } }, typed);
      assert.deepStrictEqual(readDish(server, 'M1'), before, typed);
    }
  });
});

test('FR-M2-06 SC-007 0 left makes the dish sold out for customers, with available still true', async () => {
  await admin(async ({ server, setStock, dish }) => {
    assert.equal((await setStock('M1', '0')).status, 200);
    assert.equal((await customerDish(server, 'M1')).soldOut, true);
    const d = await dish('M1');
    assert.equal(d.soldOutWhy, 'empty');
    assert.equal(d.available, true);
  });
});

test('FR-M2-07 a count on a dish marked sold out is saved and the mark stays', async () => {
  await admin(async ({ server, setStock }) => {
    const r = await setStock('M3', '25');
    assert.equal(r.status, 200);
    assert.equal(r.body.stock, 25);
    assert.equal(r.body.available, false);
    assert.equal(readDish(server, 'M3').available, 0);
  });
});

test('FR-M2-08 a count typed before an order took some is refused with how many were ordered', async () => {
  await admin(async ({ server, save, dish }) => {
    const seen = await dish('S1');
    assert.equal(seen.stock, 3);
    await placeTracked(server, [{ dishCode: 'S1', quantity: 2 }]);
    const before = readDish(server, 'S1');
    const r = await save('S1', { version: seen.version, stockSeen: 3, changes: { stock: '10' } });
    assert.equal(r.status, 409);
    assert.deepStrictEqual(Object.keys(r.body), ['reason', 'ordered', 'left', 'dish']);
    assert.equal(r.body.reason, 'stock_changed');
    assert.equal(r.body.ordered, 2);
    assert.equal(r.body.left, 1);
    assert.equal(r.body.dish.code, 'S1');
    assert.equal(r.body.dish.stock, 1);
    assert.deepStrictEqual(readDish(server, 'S1'), before);
  });
});

test('FR-M2-09 saving again with the stock left now is saved', async () => {
  await admin(async ({ server, save, dish }) => {
    const seen = await dish('S1');
    await placeTracked(server, [{ dishCode: 'S1', quantity: 2 }]);
    const r = await save('S1', { version: seen.version, stockSeen: 1, changes: { stock: '10' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.stock, 10);
  });
});

test('FR-M5-12 Mark sold out after an order took some is saved: the stock is not checked when not sent', async () => {
  await admin(async ({ server, save, dish }) => {
    const seen = await dish('S1');
    await placeTracked(server, [{ dishCode: 'S1', quantity: 2 }]);
    const r = await save('S1', { version: seen.version, changes: { available: false } });
    assert.equal(r.status, 200);
    assert.equal(r.body.available, false);
    assert.equal(r.body.stock, 1);
  });
});

test('FR-M5-14 sending the stored values saves nothing and keeps the version', async () => {
  await admin(async ({ server, save }) => {
    const before = readDish(server, 'D2');
    let r = await save('D2', { version: 1, changes: { available: true } });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 1);
    assert.deepStrictEqual(readDish(server, 'D2'), before);
    r = await save('M1', { version: 1, stockSeen: 40, changes: { stock: '40' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 1);
    assert.equal(readDish(server, 'M1').version, 1);
  });
});

test('FR-M4-13 there is no route to delete, replace or patch a dish', async () => {
  await admin(async ({ server, cookie }) => {
    const rows = () => [...'M1 M2 M3 M4 S1 S2 S3 S4 T1 D1 D2 D3'.split(' ')].map((c) => readDish(server, c));
    const before = rows();
    for (const path of ['/api/staff/menu', '/api/staff/menu/M1']) {
      for (const method of ['DELETE', 'PUT', 'PATCH']) {
        const res = await staffFetch(server, path, { method, cookie, body: { version: 1, changes: {} } });
        assert.equal(res.status, 405, `${method} ${path}`);
      }
    }
    assert.deepStrictEqual(rows(), before);
  });
});

test('SC-009 100 counts typed before an order are all refused with the new count', async () => {
  await admin(async ({ server, save, dish }) => {
    setDish(server, 'D2', { stock: 500 });
    for (let i = 0; i < 100; i++) {
      const seen = await dish('D2');
      await placeTracked(server, [{ dishCode: 'D2', quantity: 1 }]);
      const r = await save('D2', { version: seen.version, stockSeen: seen.stock, changes: { stock: '700' } });
      assert.equal(r.status, 409, `run ${i}`);
      assert.equal(r.body.reason, 'stock_changed');
      assert.equal(r.body.left, seen.stock - 1, `run ${i}`);
      assert.equal(r.body.ordered, 1);
    }
    assert.equal(readDish(server, 'D2').stock, 400);
  });
});

test('SC-009 100 orders and counts sent at once never leave the typed count over an accepted order', async () => {
  await admin(async ({ server, save, dish }) => {
    setDish(server, 'D2', { stock: 300 });
    for (let i = 0; i < 100; i++) {
      const seen = await dish('D2');
      const typed = seen.stock === 500 ? 400 : 500;
      const [, r] = await Promise.all([
        placeTracked(server, [{ dishCode: 'D2', quantity: 1 }]),
        save('D2', { version: seen.version, stockSeen: seen.stock, changes: { stock: String(typed) } }),
      ]);
      const after = readDish(server, 'D2').stock;
      if (r.status === 200) {
        assert.equal(after, typed - 1, `run ${i}: the count was saved, then the order took 1`);
      } else {
        assert.equal(r.status, 409, `run ${i}: ${r.text}`);
        assert.equal(r.body.reason, 'stock_changed');
        assert.equal(r.body.left, seen.stock - 1);
        assert.equal(after, seen.stock - 1, `run ${i}: the order's stock`);
      }
    }
  });
});

test('a body of the wrong shape gets 400 bad_request and saves nothing', async () => {
  await admin(async ({ server, save }) => {
    const before = readDish(server, 'M1');
    const bad = [
      { version: '1', changes: { available: false } },
      { version: 1.5, changes: { available: false } },
      { changes: { available: false } },
      { version: 1, changes: 'available' },
      { version: 1, changes: [] },
      { version: 1 },
      { version: 1, changes: { colour: 'red' } },
      { version: 1, changes: { available: 'false' } },
      { version: 1, stockSeen: 40, changes: { stock: 15 } },
      { version: 1, changes: { stock: '15' } },
      { version: 1, stockSeen: '40', changes: { stock: '15' } },
      { version: 1, stockSeen: 40.5, changes: { stock: '15' } },
      'not json',
    ];
    for (const body of bad) {
      const r = await save('M1', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.text, '{"reason":"bad_request"}', JSON.stringify(body));
    }
    assert.deepStrictEqual(readDish(server, 'M1'), before);
  });
});

test('a save on a dish that doesn\'t exist gets 404 not_found', async () => {
  await admin(async ({ save }) => {
    const r = await save('X9', { version: 1, changes: { available: false } });
    assert.equal(r.status, 404);
    assert.equal(r.text, '{"reason":"not_found"}');
  });
});
