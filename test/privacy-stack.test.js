// Constitution III (privacy) and IV (simple stack), plan Test Plan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, makeDataDir, runSetup, startServer, openDb } from './helpers.js';

const CSP = "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

function filesIn(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));
}

let server;
before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: '2026-11-30T17:30:00Z' });
});
after(() => server?.close());

// Sends the path exactly as written; fetch would normalise the dots away.
function rawRequest(urlPath, { method = 'GET', body } = {}) {
  const { hostname, port } = new URL(server.baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname, port, path: urlPath, method }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('every import in src/, scripts/ and public/ is a node: specifier or a relative path', () => {
  const files = ['src', 'scripts', 'public'].flatMap(filesIn).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 0, 'there are source files to check');
  const importRe = /(?:\bimport\s*(?:[^'"`;]*?\bfrom\s*)?|\bexport\s*[^'"`;]*?\bfrom\s*|\bimport\s*\(\s*)['"`]([^'"`]+)['"`]/g;
  for (const file of files) {
    for (const [, spec] of fs.readFileSync(file, 'utf8').matchAll(importRe)) {
      assert.match(spec, /^(node:|\.\.?\/)/, `${path.relative(ROOT, file)} imports ${spec}`);
    }
  }
});

test('package.json dependencies is empty', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.deepStrictEqual(pkg.dependencies, {});
});

test('no http:, https: or // URL in any file in public/', () => {
  const files = filesIn('public');
  assert.ok(files.length > 0, 'public/ has files');
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /https?:/i, `${path.relative(ROOT, file)} has an http(s) URL`);
    assert.doesNotMatch(text, /(?:["'(=]\s*)\/\/[^\s/]/, `${path.relative(ROOT, file)} has a // URL`);
  }
});

test('FR-A3-02 the "Order" and OrderLine columns are exactly those in data-model.md', () => {
  const db = openDb(server.dataDir);
  try {
    const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    assert.deepStrictEqual(cols('"Order"'), [
      'number', 'submissionId', 'trackingToken', 'submittedAt', 'status',
      'version', 'total', 'cancellationReason', 'customerConfirmedAt',
    ]);
    assert.deepStrictEqual(cols('OrderLine'), ['id', 'orderNumber', 'dishName', 'price', 'quantity']);
  } finally {
    db.close();
  }
});

test('every response has the CSP, nosniff and no-referrer; every /api/* response has no-store', async () => {
  for (const p of ['/', '/css/tokens.css', '/api/menu', '/no-such-page']) {
    const res = await fetch(server.baseUrl + p);
    await res.arrayBuffer();
    assert.equal(res.headers.get('content-security-policy'), CSP, `CSP on ${p}`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', `nosniff on ${p}`);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer', `Referrer-Policy on ${p}`);
    if (p.startsWith('/api/')) assert.equal(res.headers.get('cache-control'), 'no-store', `no-store on ${p}`);
  }
  const page = await fetch(server.baseUrl + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.match(await page.text(), /<title>Mesa Tica<\/title>/);
});

test('unknown path 404, wrong method 405, body over 32 KB 413', async () => {
  const missing = await rawRequest('/no-such-page');
  assert.equal(missing.status, 404);
  assert.deepStrictEqual(JSON.parse(missing.text), { reason: 'not_found' });

  const wrongMethod = await rawRequest('/', { method: 'DELETE' });
  assert.equal(wrongMethod.status, 405);
  assert.deepStrictEqual(JSON.parse(wrongMethod.text), { reason: 'method_not_allowed' });

  const big = await rawRequest('/api/orders', { method: 'POST', body: 'x'.repeat(33 * 1024) });
  assert.equal(big.status, 413);
  assert.deepStrictEqual(JSON.parse(big.text), { reason: 'too_large' });
  assert.equal(big.headers['cache-control'], 'no-store');
});

test('path tricks give 404', async () => {
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/js/../../src/server.js', '/index.html/..', '/.DS_Store']) {
    const res = await rawRequest(p);
    assert.equal(res.status, 404, p);
    assert.deepStrictEqual(JSON.parse(res.text), { reason: 'not_found' }, p);
  }
});

test('the server output holds only "method route-pattern status" lines and the listening line', async () => {
  await rawRequest('/?secret=query-value');
  await rawRequest('/api/orders', { method: 'POST', body: '{"submissionId":"body-value-1234567"}' });
  const lines = server.output().trim().split('\n');
  assert.match(lines[0], /^listening on http:\/\/0\.0\.0\.0:\d+$/);
  assert.ok(lines.length > 1, 'requests were logged');
  for (const line of lines.slice(1)) assert.match(line, /^[A-Z]+ \S+ \d{3}$/, line);
  assert.doesNotMatch(server.output(), /query-value|body-value|secret/);
});
