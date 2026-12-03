// Story M6, dish photos (plan Test Plan, data-model.md "Migration step 4", contracts/menu-admin-api.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDataDir, runSetup, openDb, startServer, signIn, staffFetch, readDish, readChanges, orderSnapshot, placeOrder,
} from './helpers.js';

// --- The DishPhoto table and Dish.photoId (data-model.md, Migration step 4) ---

function schemaDb() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const db = openDb(dataDir);
  db.exec('PRAGMA foreign_keys = ON');
  const insert = db.prepare('INSERT INTO DishPhoto (type, bytes) VALUES (?, ?)');
  return { db, addPhoto: (type, bytes) => Number(insert.run(type, bytes).lastInsertRowid) };
}

test('DishPhoto refuses a GIF, an empty file and one over 1,048,576 bytes, and takes 1,048,576 bytes', () => {
  const { db, addPhoto } = schemaDb();
  try {
    assert.throws(() => addPhoto('image/gif', Buffer.alloc(10)), /CHECK constraint failed/);
    assert.throws(() => addPhoto('image/jpeg', Buffer.alloc(0)), /CHECK constraint failed/);
    assert.throws(() => addPhoto('image/jpeg', Buffer.alloc(1048577)), /CHECK constraint failed/);
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) addPhoto(type, Buffer.alloc(10));
    addPhoto('image/jpeg', Buffer.alloc(1048576));
    assert.equal(db.prepare('SELECT count(*) AS n FROM DishPhoto').get().n, 4);
  } finally {
    db.close();
  }
});

test('DishPhoto never gives an id twice, even after the newest row is deleted (AUTOINCREMENT)', () => {
  const { db, addPhoto } = schemaDb();
  try {
    addPhoto('image/jpeg', Buffer.alloc(10));
    const last = addPhoto('image/jpeg', Buffer.alloc(10));
    db.prepare('DELETE FROM DishPhoto WHERE id = ?').run(last);
    assert.equal(addPhoto('image/jpeg', Buffer.alloc(10)), last + 1);
  } finally {
    db.close();
  }
});

test('Dish.photoId must name a DishPhoto row', () => {
  const { db, addPhoto } = schemaDb();
  try {
    assert.throws(() => db.prepare("UPDATE Dish SET photoId = 999 WHERE code = 'M1'").run(), /FOREIGN KEY constraint failed/);
    const id = addPhoto('image/png', Buffer.alloc(10));
    db.prepare("UPDATE Dish SET photoId = ? WHERE code = 'M1'").run(id);
    db.prepare("UPDATE Dish SET photoId = NULL WHERE code = 'M1'").run();
  } finally {
    db.close();
  }
});

test('FR-M6-07 DishChange takes the field photo and still refuses colour', () => {
  const { db } = schemaDb();
  try {
    const insert = db.prepare(
      `INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version)
       VALUES ('M1', ?, NULL, '"/photos/1"', 'luis', '2026-11-29T17:10:00.000Z', 2)`,
    );
    insert.run('photo');
    assert.throws(() => insert.run('colour'), /CHECK constraint failed/);
  } finally {
    db.close();
  }
});

// --- M6 through the routes (contracts/menu-admin-api.md, research R16 to R19) ---

const MOMENT = '2026-11-29T17:00:00Z'; // Sunday 11:00 in Costa Rica, open

// Signed files made here, padded to n bytes, so no image file is committed.
const signed = (head, n) => {
  const b = Buffer.alloc(n, 0x41);
  Buffer.from(head).copy(b);
  return b;
};
const JPEG = (n = 2000) => signed([0xff, 0xd8, 0xff, 0xe0], n);
const PNG = (n = 2000) => signed([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], n);
const WEBP = (n = 2000) => {
  const b = signed(Buffer.from('RIFF'), n);
  b.write('WEBP', 8, 'latin1');
  return b;
};
const b64 = (buf) => buf.toString('base64');
const saved = (r) => assert.equal(r.status, 200, JSON.stringify(r.body));
const PHOTO = /^\/photos\/[1-9]\d*$/;
const CSP = "default-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// A fresh server at MOMENT, luis's cookie, and helpers for one test.
async function photos(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  try {
    const cookie = await signIn(server, 'luis');
    const save = async (code, body, c = cookie) => {
      const res = await staffFetch(server, `/api/staff/menu/${code}`, { method: 'POST', cookie: c, body });
      return { status: res.status, body: await res.json() };
    };
    const menu = async () => (await (await fetch(`${server.baseUrl}/api/menu`)).json()).dishes;
    const getPhoto = (address) => fetch(server.baseUrl + address);
    const photoRows = () => {
      const db = openDb(dataDir);
      try {
        return db.prepare('SELECT id, type, length(bytes) AS size FROM DishPhoto ORDER BY id').all().map((r) => ({ ...r }));
      } finally {
        db.close();
      }
    };
    await fn({ server, cookie, save, menu, getPhoto, photoRows });
  } finally {
    await server.close();
  }
}

test('FR-M6-01 a JPEG on M1 is added, a PNG replaces it and null removes it', async () => {
  await photos(async ({ save }) => {
    let r = await save('M1', { version: 1, changes: { photo: b64(JPEG()) } });
    assert.equal(r.status, 200);
    assert.match(r.body.photo, PHOTO);
    assert.equal(r.body.version, 2);
    const first = r.body.photo;
    r = await save('M1', { version: 2, changes: { photo: b64(PNG()) } });
    assert.equal(r.status, 200);
    assert.match(r.body.photo, PHOTO);
    assert.notEqual(r.body.photo, first);
    r = await save('M1', { version: 3, changes: { photo: null } });
    assert.equal(r.status, 200);
    assert.equal(r.body.photo, null);
    assert.equal(r.body.version, 4);
  });
});

test('FR-M6-02 after a replace there is one photo row for M1 and the first address is 404', async () => {
  await photos(async ({ server, save, getPhoto, photoRows }) => {
    const first = (await save('M1', { version: 1, changes: { photo: b64(JPEG()) } })).body.photo;
    const second = (await save('M1', { version: 2, changes: { photo: b64(PNG()) } })).body.photo;
    assert.deepStrictEqual(photoRows().map((p) => `/photos/${p.id}`), [second]);
    assert.equal(readDish(server, 'M1').photoId, Number(second.split('/')[2]));
    const res = await getPhoto(first);
    assert.equal(res.status, 404);
    assert.deepStrictEqual(await res.json(), { reason: 'not_found' });
  });
});

test('FR-M6-03 JPEG, PNG and WebP are served with the type their bytes show; GIF, PDF and text are photo_invalid', async () => {
  await photos(async ({ save, getPhoto, photoRows }) => {
    let version = 1;
    for (const [bytes, type] of [[JPEG(), 'image/jpeg'], [PNG(), 'image/png'], [WEBP(), 'image/webp']]) {
      const r = await save('M1', { version, changes: { photo: b64(bytes) } });
      assert.equal(r.status, 200, type);
      version = r.body.version;
      const res = await getPhoto(r.body.photo);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type'), type);
    }
    const kept = photoRows();
    for (const bytes of [Buffer.from('GIF89a' + 'x'.repeat(100)), Buffer.from('%PDF-1.7' + 'x'.repeat(100)), Buffer.from('just some text, renamed photo.jpg')]) {
      const r = await save('M1', { version, changes: { photo: b64(bytes) } });
      assert.equal(r.status, 422);
      assert.deepStrictEqual(r.body, { reason: 'invalid', errors: { photo: 'photo_invalid' } });
    }
    assert.deepStrictEqual(photoRows(), kept);
  });
});

test('FR-M6-06 SC-013 1,048,576 bytes are saved; 1,048,577 bytes and an empty file are refused and keep the old photo', async () => {
  await photos(async ({ server, save, photoRows }) => {
    let r = await save('M1', { version: 1, changes: { photo: b64(JPEG(1048576)) } });
    assert.equal(r.status, 200);
    assert.deepStrictEqual(photoRows().map((p) => p.size), [1048576]);
    const kept = { rows: photoRows(), dish: readDish(server, 'M1') };
    for (const photo of [b64(JPEG(1048577)), '']) {
      r = await save('M1', { version: 2, changes: { photo } });
      assert.equal(r.status, 422, `${photo.length} characters`);
      assert.deepStrictEqual(r.body.errors, { photo: 'photo_invalid' });
      assert.deepStrictEqual(photoRows(), kept.rows);
      assert.deepStrictEqual(readDish(server, 'M1'), kept.dish);
    }
  });
});

test('FR-M6-06 a body over 1.5 MiB gets 413 too_large; POST /api/orders keeps its 32 KiB limit', async () => {
  await photos(async ({ server, save, photoRows }) => {
    const r = await save('M1', { version: 1, changes: { photo: b64(JPEG(1200000)) } });
    assert.equal(r.status, 413);
    assert.deepStrictEqual(r.body, { reason: 'too_large' });
    assert.deepStrictEqual(photoRows(), []);
    assert.equal(readDish(server, 'M1').version, 1);
    const res = await fetch(`${server.baseUrl}/api/orders`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pad: 'x'.repeat(40 * 1024) }),
    });
    assert.equal(res.status, 413);
  });
});

test('FR-M6-07 added, replaced and removed each write one photo entry by luis at the server time', async () => {
  await photos(async ({ server, save, cookie }) => {
    const a = (await save('M1', { version: 1, changes: { photo: b64(JPEG()) } })).body.photo;
    const b = (await save('M1', { version: 2, changes: { photo: b64(PNG()) } })).body.photo;
    await save('M1', { version: 3, changes: { photo: null } });
    const rows = readChanges(server, 'M1');
    assert.deepStrictEqual(
      rows.map(({ field, oldValue, newValue, employeeId, version }) => ({ field, oldValue, newValue, employeeId, version })),
      [
        { field: 'photo', oldValue: 'null', newValue: JSON.stringify(a), employeeId: 'luis', version: 2 },
        { field: 'photo', oldValue: JSON.stringify(a), newValue: JSON.stringify(b), employeeId: 'luis', version: 3 },
        { field: 'photo', oldValue: JSON.stringify(b), newValue: 'null', employeeId: 'luis', version: 4 },
      ],
    );
    for (const row of rows) {
      const at = Date.parse(row.changedAt);
      assert.ok(at >= Date.parse(MOMENT) && at < Date.parse(MOMENT) + 60e3, row.changedAt);
    }
    const history = await (await staffFetch(server, '/api/staff/menu/M1/history', { cookie })).json();
    assert.deepStrictEqual(history.entries.map(({ field, from, to }) => ({ field, from, to })), [
      { field: 'photo', from: b, to: null }, { field: 'photo', from: a, to: b }, { field: 'photo', from: null, to: a },
    ]);
  });
});

test('FR-M6-07 a save with a photo and a price writes two entries and one new version (M6 scenario 7)', async () => {
  await photos(async ({ server, save }) => {
    const r = await save('M1', { version: 1, changes: { photo: b64(JPEG()), price: '4700' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 2);
    assert.equal(r.body.price, 4700);
    const rows = readChanges(server, 'M1');
    assert.deepStrictEqual(rows.map((c) => c.field).sort(), ['photo', 'price']);
    assert.deepStrictEqual(rows.map((c) => c.version), [2, 2]);
  });
});

test('FR-M6-08 a photo save on an old version gets 409 conflict with elena\'s change and writes no photo', async () => {
  await photos(async ({ server, save, photoRows }) => {
    const elena = await signIn(server, 'elena');
    assert.equal((await save('M1', { version: 1, changes: { price: '4700' } }, elena)).status, 200);
    let r = await save('M1', { version: 1, changes: { photo: b64(JPEG()) } });
    assert.equal(r.status, 409);
    assert.equal(r.body.reason, 'conflict');
    assert.equal(r.body.lastChange.employee, 'Elena');
    assert.deepStrictEqual(r.body.lastChange.changes, [{ field: 'price', from: 4500, to: 4700 }]);
    assert.deepStrictEqual(photoRows(), []);
    r = await save('M1', { version: r.body.dish.version, changes: { photo: b64(JPEG()) } });
    assert.equal(r.status, 200);
    assert.match(r.body.photo, PHOTO);
  });
});

test('FR-M6-09 SC-012 the next /api/menu has each new photo, and /photos/{id} sends the bytes with no cookie', async () => {
  await photos(async ({ save, menu, getPhoto }) => {
    const bytes = JPEG(5000);
    let r = await save('M1', { version: 1, changes: { photo: b64(bytes) } });
    assert.equal((await menu()).find((d) => d.code === 'M1').photo, r.body.photo);
    const res = await getPhoto(r.body.photo);
    assert.equal(res.status, 200);
    assert.deepStrictEqual(Buffer.from(await res.arrayBuffer()), bytes);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(res.headers.get('content-security-policy'), CSP);
    r = await save('M1', { version: 2, changes: { photo: b64(PNG()) } });
    assert.equal((await menu()).find((d) => d.code === 'M1').photo, r.body.photo);
    await save('M1', { version: 3, changes: { photo: null } });
    assert.equal((await menu()).find((d) => d.code === 'M1').photo, null);
  });
});

test('FR-M6-10 every seed dish has photo null in /api/menu', async () => {
  await photos(async ({ menu }) => {
    const dishes = await menu();
    assert.ok(dishes.length > 0);
    for (const d of dishes) assert.equal(d.photo, null, d.code);
  });
});

test('FR-M6-11 every photo address is on this server and every response allows images from it only', async () => {
  await photos(async ({ server, cookie, save }) => {
    await save('M1', { version: 1, changes: { photo: b64(JPEG()) } });
    await save('D2', { version: 1, changes: { photo: b64(WEBP()) } });
    const staffList = await (await staffFetch(server, '/api/staff/menu', { cookie })).json();
    const customer = await (await fetch(`${server.baseUrl}/api/menu`)).json();
    for (const d of [...staffList.dishes, ...customer.dishes]) if (d.photo !== null) assert.match(d.photo, PHOTO, d.code);
    assert.equal(staffList.dishes.filter((d) => d.photo).length, 2);
    for (const p of ['/', '/staff', '/staff/menu', '/track/x', '/api/menu', '/photos/1', '/nope']) {
      const res = await fetch(server.baseUrl + p);
      assert.equal(res.headers.get('content-security-policy'), CSP, p);
    }
  });
});

test('FR-M6-13 a cart that saw M1 before its photo was added, replaced and removed is still accepted', async () => {
  await photos(async ({ server, save }) => {
    const { dishes } = await (await fetch(`${server.baseUrl}/api/menu`)).json();
    const m1 = dishes.find((d) => d.code === 'M1');
    saved(await save('M1', { version: 1, changes: { photo: b64(JPEG()) } }));
    saved(await save('M1', { version: 2, changes: { photo: b64(PNG()) } }));
    saved(await save('M1', { version: 3, changes: { photo: null } }));
    const res = await fetch(`${server.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        submissionId: 'photo-cart-0000000001',
        items: [{ dishCode: 'M1', quantity: 1, price: m1.price, name: m1.name, containsNuts: m1.containsNuts, tags: m1.tags }],
      }),
    });
    assert.equal(res.status, 200);
  });
});

test('FR-M5-05 SC-005 placed orders are the same before and after every photo change', async () => {
  await photos(async ({ server, save }) => {
    await placeOrder(server, [{ dishCode: 'M1', quantity: 2 }]);
    const before = orderSnapshot(server);
    saved(await save('M1', { version: 1, changes: { photo: b64(JPEG()) } }));
    saved(await save('M1', { version: 2, changes: { photo: b64(PNG()) } }));
    saved(await save('M1', { version: 3, changes: { photo: null } }));
    assert.deepStrictEqual(orderSnapshot(server), before);
  });
});

test('FR-M5-14 photo null on a dish with no photo is 200 with no new version and no entry', async () => {
  await photos(async ({ server, save }) => {
    const r = await save('M1', { version: 1, changes: { photo: null } });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, 1);
    assert.equal(r.body.photo, null);
    assert.deepStrictEqual(readChanges(server, 'M1'), []);
  });
});

test('400 bad_request for a photo that isn\'t null or base64 text, and for photo in an add', async () => {
  await photos(async ({ server, cookie, save, photoRows }) => {
    for (const photo of [12, {}, 'not base64!', 'abc']) {
      const r = await save('M1', { version: 1, changes: { photo } });
      assert.equal(r.status, 400, JSON.stringify(photo));
      assert.deepStrictEqual(r.body, { reason: 'bad_request' });
    }
    const res = await staffFetch(server, '/api/staff/menu', {
      method: 'POST', cookie,
      body: {
        fields: {
          name: 'Gallo pinto', description: 'Rice and black beans.', ingredients: 'rice, black beans', price: '2500',
          tags: [], containsNuts: false, stock: '20', endDate: null, photo: b64(JPEG()),
        },
      },
    });
    assert.equal(res.status, 400);
    assert.deepStrictEqual(photoRows(), []);
  });
});

test('GET /photos/{id}: 0, abc and an unused id are 404; POST is 405', async () => {
  await photos(async ({ server, save, getPhoto }) => {
    await save('M1', { version: 1, changes: { photo: b64(JPEG()) } });
    for (const p of ['/photos/0', '/photos/abc', '/photos/01', '/photos/999', '/photos/-1']) {
      const res = await getPhoto(p);
      assert.equal(res.status, 404, p);
      assert.deepStrictEqual(await res.json(), { reason: 'not_found' });
    }
    const res = await fetch(`${server.baseUrl}/photos/1`, { method: 'POST' });
    assert.equal(res.status, 405);
  });
});
