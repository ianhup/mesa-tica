// The data sets the browser checks run on (005 data-model.md, Demo set and Long-text set).
import { STAFF, placeOrder, signIn, staffFetch, openDb, moveOrder } from '../helpers.js';

// The demo orders, placed in this order (005 data-model.md), then moved by luis (002 T101).
const ORDERS = [
  ['received', [{ dishCode: 'M1', quantity: 1 }, { dishCode: 'S2', quantity: 1 }, { dishCode: 'D2', quantity: 2 }], []],
  ['preparing', [{ dishCode: 'M2', quantity: 1 }], ['Preparing']],
  ['ready', [{ dishCode: 'S2', quantity: 2 }], ['Preparing', 'Ready']],
  ['collected', [{ dishCode: 'D1', quantity: 1 }], ['Preparing', 'Ready', 'Collected']],
  ['cancelled', [{ dishCode: 'M1', quantity: 1 }], ['Cancelled']],
];
const RICE = 'We ran out of rice today. Sorry!';
// The note on #4, sent at 11:25 through 003's note route (002 T110, 003 T160).
export const NOTE = { text: 'My horchata was missing from the bag.', sentAt: '2026-11-30T17:25:00.000Z' };

// server is what test/helpers.js startServer returns, on an open moment.
export async function demoSet(server) {
  const orders = {};
  const tracking = {}; // role → tracking token, cut from the trackingLink
  for (const [role, items] of ORDERS) {
    const { number, trackingLink } = await placeOrder(server, items);
    orders[role] = number;
    tracking[role] = trackingLink.slice('/track/'.length);
  }
  const cookie = await signIn(server, 'luis');
  for (const [role, , path] of ORDERS) {
    for (const [i, to] of path.entries()) {
      const body = { version: i + 1, to, ...(to === 'Cancelled' ? { reason: RICE } : {}) };
      const res = await staffFetch(server, `/api/staff/orders/${orders[role]}/status`, { method: 'POST', cookie, body });
      if (res.status !== 200) throw new Error(`demo #${orders[role]} to ${to} got ${res.status}: ${await res.text()}`);
    }
  }
  // The note goes through the route, as a customer sends it, with the server clock set back to
  // NOTE.sentAt for the one request and then forward again.
  const noteUrl = `${server.baseUrl}/api/track/${tracking.collected}`;
  const { checked } = await (await fetch(noteUrl)).json();
  const back = Date.parse(NOTE.sentAt) - Date.parse(checked.at);
  await server.clock.advance(back);
  const sent = await fetch(`${noteUrl}/note`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: NOTE.text }),
  });
  await server.clock.advance(-back);
  if (sent.status !== 200) throw new Error(`demo note got ${sent.status}: ${await sent.text()}`);
  return {
    dishes: {
      plain: { code: 'M1', name: 'Chicken casado' },
      soldOut: { code: 'M3', name: 'Fish casado' },
      lowStock: { code: 'S1', name: 'Beef empanada' },
      nuts: { code: 'D1', name: 'Horchata' },
      seasonal: { code: 'D3', name: 'Piña natural' },
    },
    cart: [
      { dishCode: 'M1', quantity: 1 },
      { dishCode: 'S2', quantity: 1 },
      { dishCode: 'D2', quantity: 2 },
    ],
    staff: { user: 'luis', password: STAFF.luis.password },
    orders, // role → order number
    tracking, // role → tracking token
    reason: RICE, // the cancelled order's reason
    note: NOTE.text, // the collected order's note
  };
}

// --- Long-text set (005 data-model.md "Long-text set", research R11) ---

// text repeated and cut to n characters, never ending in a space.
const fit = (text, n) => text.repeat(Math.ceil(n / text.length) + 1).slice(0, n).replace(/ $/, 'x');
// A 60-character name ending in its own two-digit number, so no two fold to the same name.
const longName = (words, i) => `${fit(words, 57)} ${String(i).padStart(2, '0')}`;
const WORDS = 'Slow roasted pork shoulder with garlic citrus and fresh herbs ';
const WORD40 = 'a'.repeat(40);
const DESCRIPTION = fit('Rice and beans cooked slowly with onion, sweet pepper and cilantro, served hot. ', 300);
const DESCRIPTION40 = `${fit('Served with a side salad and fried ripe plantain. ', 300 - 41)} ${WORD40}`;
const ING40 = (c) => c.repeat(40);
const ALL = ['vegan', 'vegetarian', 'gluten free', 'spicy'];

// Every dish through POST /api/staff/menu (004), the next order number set to 99945 (the one
// direct write), then 55 orders and their moves, note and reason through 002's and 003's routes.
export async function longTextSet(server) {
  const cookie = await signIn(server, 'luis');
  const add = async (fields) => {
    const res = await staffFetch(server, '/api/staff/menu', {
      method: 'POST', cookie,
      body: { fields: { price: '₡999,999', stock: '999', tags: [], containsNuts: false, endDate: null, ...fields } },
    });
    if (res.status !== 201) throw new Error(`long-text dish got ${res.status}: ${await res.text()}`);
    const { code, name } = await res.json();
    return { code, name };
  };
  const one = (i) => ({ name: longName(WORDS, i), description: DESCRIPTION, ingredients: ING40('b') });
  const plain = await add({
    ...one(1), description: DESCRIPTION40, ingredients: Array.from({ length: 10 }, (_, i) => ING40(String.fromCharCode(99 + i))).join(', '),
    tags: ALL, containsNuts: true,
  });
  const lowStock = await add({ ...one(2), name: longName('Arrozconpollocostarricensedelacasa', 2).replaceAll(' ', 'x'), stock: '3', tags: [...ALL, 'nut free'] });
  const soldOut = await add({ ...one(3), stock: '0', tags: ALL, containsNuts: true });
  const seasonal = await add({ ...one(4), endDate: '2026-11-30' });
  for (let i = 5; i <= 11; i++) await add(one(i));

  const db = openDb(server.dataDir);
  try {
    db.prepare(`DELETE FROM sqlite_sequence WHERE name = 'Order'`).run();
    db.prepare(`INSERT INTO sqlite_sequence (name, seq) VALUES ('Order', 99944)`).run();
  } finally {
    db.close();
  }

  // 50 Received orders of 1 × a seed dish, spread over dishes with stock enough for them.
  const seed = ['M1', 'M2', 'S2', 'S3', 'D1', 'D2'];
  const placed = [];
  for (let i = 0; i < 50; i++) placed.push(await placeOrder(server, [{ dishCode: seed[i % seed.length], quantity: 1 }]));
  const big = [];
  for (let i = 0; i < 5; i++) big.push(await placeOrder(server, [{ dishCode: plain.code, quantity: 99 }]));
  const [preparing, ready2, collected, cancelled, ready] = big.map((o) => o.number);
  const reason = `${fit('We ran out of what this order needs today, sorry. ', 200 - 61)} ${'x'.repeat(60)}`;
  await moveOrder(server, cookie, preparing, 'Preparing');
  await moveOrder(server, cookie, ready2, 'Preparing', 'Ready');
  await moveOrder(server, cookie, collected, 'Preparing', 'Ready', 'Collected');
  await moveOrder(server, cookie, cancelled, ['Cancelled', reason]);
  await moveOrder(server, cookie, ready, 'Preparing', 'Ready');
  const token = (o) => o.trackingLink.slice('/track/'.length);
  const note = fit('My order was missing a drink and the sauce, please call me. ', 200);
  const sent = await fetch(`${server.baseUrl}/api/track/${token(big[2])}/note`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: note }),
  });
  if (sent.status !== 200) throw new Error(`long-text note got ${sent.status}: ${await sent.text()}`);

  return {
    dishes: { plain, soldOut, lowStock, nuts: plain, seasonal },
    cart: [{ dishCode: plain.code, quantity: 99 }],
    staff: { user: 'luis', password: STAFF.luis.password },
    orders: { received: placed[0].number, preparing, ready, collected, cancelled },
    tracking: { received: token(placed[0]), preparing: token(big[0]), ready: token(big[4]), collected: token(big[2]), cancelled: token(big[3]) },
    reason,
    note,
  };
}

// A dish photo made in the page on a <canvas> (004 T283, T284), so no image file is committed:
// a plate on a warm table, or, with noise, random pixels that stay over 1 MB even redrawn at
// 1200 px. Call it before anything in the page replaces toBlob. Returns what setInputFiles takes.
export async function photoFile(page, { width = 800, height = 600, type = 'image/jpeg', noise = false, name = 'photo.jpg' } = {}) {
  const b64 = await page.evaluate(async ({ width, height, type, noise }) => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d');
    if (noise) {
      const img = g.createImageData(width, height);
      for (let i = 0; i < img.data.length; i += 65536) crypto.getRandomValues(img.data.subarray(i, i + 65536));
      g.putImageData(img, 0, 0);
    } else {
      const table = g.createLinearGradient(0, 0, width, height);
      table.addColorStop(0, '#f2c98a');
      table.addColorStop(1, '#9c4a22');
      g.fillStyle = table;
      g.fillRect(0, 0, width, height);
      const r = Math.min(width, height);
      const dot = (x, y, size, color) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(width * x, height * y, r * size, 0, Math.PI * 2);
        g.fill();
      };
      dot(0.5, 0.5, 0.4, '#fbf7ef');
      dot(0.4, 0.42, 0.14, '#f5f1e6');
      dot(0.6, 0.45, 0.13, '#3b1f14');
      dot(0.5, 0.65, 0.1, '#6f9a2e');
    }
    const blob = await new Promise((done) => c.toBlob(done, type, 0.9));
    const url = await new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsDataURL(blob);
    });
    return url.slice(url.indexOf(',') + 1);
  }, { width, height, type, noise });
  return { name, mimeType: type, buffer: Buffer.from(b64, 'base64') };
}
