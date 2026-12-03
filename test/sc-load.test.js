// SC-001 (research R15): 100 concurrent menu loads, p95 under 2 s. Since iteration 2 (research R21)
// every dish has a 1 MB photo, fetched at the same time as each load but never timed (FR-A1-14).
// Runs against BASE_URL when set (Railway), with whatever photos /api/menu names, else a local server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { makeDataDir, runSetup, startServer, openDb } from './helpers.js';

const LOADS = 100;
let server;
let baseUrl = process.env.BASE_URL?.replace(/\/$/, '');

before(async () => {
  if (baseUrl) return;
  const dataDir = makeDataDir();
  runSetup(dataDir);
  // A 1,048,576-byte photo on every seed dish: a JPEG signature, then filler (the server never decodes it).
  const photo = Buffer.alloc(1048576, 0x20);
  photo.set([0xff, 0xd8, 0xff]);
  const db = openDb(dataDir);
  try {
    for (const { code } of db.prepare('SELECT code FROM Dish').all()) {
      const id = db.prepare("INSERT INTO DishPhoto (type, bytes) VALUES ('image/jpeg', ?)").run(photo).lastInsertRowid;
      db.prepare('UPDATE Dish SET photoId = ? WHERE code = ?').run(id, code);
    }
  } finally {
    db.close();
  }
  server = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
  baseUrl = server.baseUrl;
});
after(() => server?.close());

// One GET on the user's own connection. reused: whether it rode an already open socket.
function get(agent, path) {
  const url = new URL(baseUrl + path);
  const lib = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.get(url, { agent }, (res) => {
      res.resume();
      res.on('end', () =>
        res.statusCode === 200 ? resolve(req.reusedSocket) : reject(new Error(`${path} got ${res.statusCode}`)));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

// One user: the page, its CSS and JS and the menu, one after another on one kept-alive
// connection, as a browser does. 100 users then open 100 connections, under macOS's
// 128-connection listen queue (kern.ipc.somaxconn), where 400 at once got ECONNRESET.
async function load(assets) {
  const Agent = baseUrl.startsWith('https:') ? https.Agent : http.Agent;
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  const start = performance.now();
  try {
    await get(agent, '/');
    for (const p of [...assets, '/api/menu']) assert.ok(await get(agent, p), `${p} reused the user's connection`);
    return performance.now() - start;
  } finally {
    agent.destroy();
  }
}

// One user's photos on a second kept-alive connection, started with the menu load, as a browser
// loads images beside the page. get() rejects on anything but 200; none is timed. One connection,
// not one per photo: 100 × 12 at once overflow the same listen queue as above.
async function photos(paths) {
  const Agent = baseUrl.startsWith('https:') ? https.Agent : http.Agent;
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  try {
    await Promise.all(paths.map((p) => get(agent, p)));
  } finally {
    agent.destroy();
  }
}

test('SC-001 FR-A1-14 100 concurrent users each loading /, its CSS and JS and /api/menu on one connection, p95 under 2 s, with every dish photo fetched at the same time', async () => {
  const html = await (await fetch(baseUrl + '/')).text();
  const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)].map((m) => m[1]);
  assert.ok(assets.some((a) => a.endsWith('.css')), 'the page links its CSS');
  const { dishes } = await (await fetch(baseUrl + '/api/menu')).json();
  const paths = dishes.map((d) => d.photo).filter(Boolean);
  if (!process.env.BASE_URL) assert.equal(paths.length, dishes.length, 'every dish has a photo');

  const users = Array.from({ length: LOADS }, () => Promise.all([load(assets), photos(paths)]));
  const times = (await Promise.all(users)).map(([t]) => t).sort((a, b) => a - b);
  const p95 = times[Math.ceil(LOADS * 0.95) - 1];
  assert.ok(p95 < 2000, `p95 ${Math.round(p95)} ms`);
});
