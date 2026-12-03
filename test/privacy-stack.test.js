// Constitution III (privacy) and IV (simple stack), plan Test Plan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, makeDataDir, runSetup, startServer, openDb } from './helpers.js';

const CSP = "default-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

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
    let text = fs.readFileSync(file, 'utf8');
    // 005 FR-D1-08: an SVG file's namespace names no site and loads nothing, so it is the one exception.
    if (file.endsWith('.svg')) text = text.replace(/\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/, '');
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

// --- Story A3 (constitution III) ---

async function placeOrder(extra = {}, itemExtra = {}) {
  const menu = await (await fetch(server.baseUrl + '/api/menu')).json();
  const m1 = menu.dishes.find((d) => d.code === 'M1');
  const item = { dishCode: 'M1', quantity: 1, price: m1.price, name: m1.name, containsNuts: m1.containsNuts, tags: m1.tags, ...itemExtra };
  const submissionId = `privacy-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const send = () => fetch(server.baseUrl + '/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ submissionId, items: [item], ...extra }),
  });
  return { send, submissionId };
}

test('FR-A3-01 an order is accepted with no cookie or auth header, and none is set', async () => {
  const { send } = await placeOrder();
  const res = await send();
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal(res.headers.get('set-cookie'), null);
  assert.match((await res.json()).trackingLink, /^\/track\//);
});

test('FR-A3-02 SC-007 name, phone, email and address sent with an order are stored nowhere', async () => {
  const personal = {
    name: 'Maya Personal-Marker-1', phone: '+506 8888-7777-marker',
    email: 'maya.marker@example.invalid', address: 'Calle Marker 123',
  };
  const { name, ...onLine } = personal; // an item's name is the dish name the customer saw
  const { send } = await placeOrder(personal, onLine);
  assert.equal((await send()).status, 200);
  const files = fs.readdirSync(server.dataDir).filter((f) => f.startsWith('mesa.sqlite'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const bytes = fs.readFileSync(path.join(server.dataDir, f)).toString('latin1');
    for (const value of ['Personal-Marker', '8888-7777', 'maya.marker', 'Calle Marker']) {
      assert.ok(!bytes.includes(value), `${f} holds ${value}`);
    }
  }
});

test('FR-A3-02 SC-007 the menu page has no field asking for a name, phone, email or address', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.doesNotMatch(html, /type="(email|tel)"|autocomplete="(name|email|tel|street-address)"/i);
  assert.doesNotMatch(html, /<label[^>]*>[^<]*(name|phone|e-?mail|address)/i);
  const js = fs.readFileSync(path.join(ROOT, 'public/js/menu-page.js'), 'utf8');
  // A field label would be a string literal; "phone width" in a comment is fine.
  assert.doesNotMatch(js, /type:\s*'(email|tel)'|['"`][^'"`\n]*\b(phone|e-?mail|address|your name)\b/i);
});

test('constitution III the tracking token never appears in the server output', async () => {
  const { send } = await placeOrder();
  const links = [];
  for (let i = 0; i < 3; i++) links.push((await (await send()).json()).trackingLink); // the order and two retries
  assert.equal(new Set(links).size, 1);
  const token = links[0].split('/').pop();
  assert.equal(token.length, 22);
  assert.ok(!server.output().includes(token), 'token in the server output');
});
