// SC-001 (research R15): 100 concurrent menu loads, p95 under 2 s.
// Runs against BASE_URL when set (Railway), else a local server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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

async function fetchOk(url) {
  const res = await fetch(url);
  await res.arrayBuffer();
  assert.equal(res.status, 200, url);
}

// One load: the page, then its CSS and JS and the menu, as a browser would.
async function load(assets) {
  const start = performance.now();
  await fetchOk(baseUrl + '/');
  await Promise.all([...assets, '/api/menu'].map((p) => fetchOk(baseUrl + p)));
  return performance.now() - start;
}

test('SC-001 100 concurrent loads of /, its CSS and JS and /api/menu, p95 under 2 s', async () => {
  const html = await (await fetch(baseUrl + '/')).text();
  const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)].map((m) => m[1]);
  assert.ok(assets.some((a) => a.endsWith('.css')), 'the page links its CSS');

  const times = (await Promise.all(Array.from({ length: LOADS }, () => load(assets)))).sort((a, b) => a - b);
  const p95 = times[Math.ceil(LOADS * 0.95) - 1];
  assert.ok(p95 < 2000, `p95 ${Math.round(p95)} ms`);
});
