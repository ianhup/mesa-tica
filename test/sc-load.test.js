// SC-001 (research R15): 100 concurrent menu loads, p95 under 2 s.
// Runs against BASE_URL when set (Railway), else a local server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { makeDataDir, runSetup, startServer } from './helpers.js';

const LOADS = 100;
let server;
let baseUrl = process.env.BASE_URL?.replace(/\/$/, '');

before(async () => {
  if (baseUrl) return;
  const dataDir = makeDataDir();
  runSetup(dataDir);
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

test('SC-001 100 concurrent users each loading /, its CSS and JS and /api/menu on one connection, p95 under 2 s', async () => {
  const html = await (await fetch(baseUrl + '/')).text();
  const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)].map((m) => m[1]);
  assert.ok(assets.some((a) => a.endsWith('.css')), 'the page links its CSS');

  const times = (await Promise.all(Array.from({ length: LOADS }, () => load(assets)))).sort((a, b) => a - b);
  const p95 = times[Math.ceil(LOADS * 0.95) - 1];
  assert.ok(p95 < 2000, `p95 ${Math.round(p95)} ms`);
});
