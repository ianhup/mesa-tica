// The one Mesa Tica process (research R1, R8; contracts/ordering-api.md).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { RestaurantStore } from './data/restaurant-store.js';
import { OrderStore } from './data/order-store.js';
import { OrderingController } from './ordering/ordering-controller.js';
import { OrderLimit } from './ordering/order-limit.js';
import { StaffStore } from './data/staff-store.js';
import { StaffController, STATUSES } from './staff/staff-controller.js';
import { TrackingController } from './tracking/tracking-controller.js';
import { MenuAdminController } from './menu-admin/menu-admin-controller.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MAX_BODY = 32 * 1024;
// The dish save carries a photo as base64 (004 research R17): 1.5 MiB there, 32 KiB everywhere else.
const PHOTO_BODY = 1.5 * 1024 * 1024;
const SAVE_DISH = '/api/staff/menu/:code';

const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

// The clock: TEST_NOW plus the time since start when set, else the real time.
const started = Date.now();
const testNow = process.env.TEST_NOW ? Date.parse(process.env.TEST_NOW) : null;
if (Number.isNaN(testNow)) throw new Error('TEST_NOW is not a date');
let offset = 0; // moved forward by the test harness, only under TEST_NOW (002 research R14)
const now = () => new Date(testNow === null ? Date.now() : testNow + (Date.now() - started) + offset);
if (testNow !== null && process.send) {
  process.on('message', (m) => {
    if (!Number.isFinite(m?.advance)) return;
    offset += m.advance;
    process.send({ ok: true });
  });
}

// Every file in public/ at startup, by URL path. Nothing else is ever served.
const files = new Map();
for (const entry of fs.readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) {
  const type = TYPES[path.extname(entry.name)];
  if (!entry.isFile() || !type || entry.name.startsWith('.')) continue;
  const abs = path.join(entry.parentPath, entry.name);
  const urlPath = '/' + path.relative(PUBLIC, abs).split(path.sep).join('/');
  const served = { '/index.html': '/', '/staff.html': '/staff', '/staff-menu.html': '/staff/menu', '/track.html': '/track' }[urlPath] ?? urlPath;
  files.set(served, { type, body: fs.readFileSync(abs) });
}

// { method, pattern, handler }. Patterns are paths with :name segments.
// handler({ params, body, now, req }) returns { status = 200, json } (body is parsed JSON or undefined).
// Later features add their routes here.
const db = openDb();
const restaurantStore = new RestaurantStore(db);
const orderStore = new OrderStore(db);
const staffStore = new StaffStore(db);
// 5 orders per address in 15 minutes (FR-A3-28). TEST_ORDER_LIMIT counts only beside TEST_NOW,
// which Railway never has, so it can't lift the limit in production (research R22).
const testLimit = Number(process.env.TEST_ORDER_LIMIT);
const orderLimit = new OrderLimit({ max: testNow !== null && Number.isSafeInteger(testLimit) && testLimit >= 1 ? testLimit : 5 });
const ordering = new OrderingController({ restaurantStore, orderStore, orderLimit, now });
const staff = new StaffController({ orderStore, staffStore, now, timeZone: restaurantStore.readRestaurant().timeZone });
const tracking = new TrackingController({ orderStore, restaurantStore, now });
const menuAdmin = new MenuAdminController({ restaurantStore, orderStore, now, timeZone: restaurantStore.readRestaurant().timeZone });

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

const SUBMISSION_ID = /^[A-Za-z0-9_-]{16,64}$/;

// POST /api/orders: 400 for a bad body, 200 with the order, 429 at the order limit, 422 with any
// other refusal. Fields other than submissionId and items are ignored (no personal data is ever
// read). The address goes only to the order limit; it is never stored or logged (FR-A3-33).
function postOrder({ body, req }) {
  if (!isObject(body) || typeof body.submissionId !== 'string' || !SUBMISSION_ID.test(body.submissionId)) {
    return { status: 400, json: { reason: 'bad_request' } };
  }
  const { order, refusal } = ordering.placeOrder(body.submissionId, body.items, orderAddress(req));
  if (order) return { json: order };
  return { status: refusal.reason === 'too_many_orders' ? 429 : 422, json: refusal };
}

// --- Staff (002 contracts/staff-api.md) ---

// Railway sets RAILWAY_ENVIRONMENT_NAME on every deploy, and only there (research R1).
const ON_RAILWAY = Boolean(process.env.RAILWAY_ENVIRONMENT_NAME);
const COOKIE = 'mesa_staff';
const SESSION_SECONDS = 8 * 3600;
const setCookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${ON_RAILWAY ? '; Secure' : ''}`;
const readCookie = (req) =>
  req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || null;

// research R4: the Origin header must be there and name this host.
function sameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

// research R3: on Railway the last X-Forwarded-For entry, the one its edge adds.
function clientAddress(req) {
  const forwarded = ON_RAILWAY && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
  return forwarded || req.socket.remoteAddress;
}

// FR-A3-31, research R24: on Railway the first X-Forwarded-For entry, else the connection's address.
// Not clientAddress above: the sign-in limit takes the last entry (002 research R3).
function orderAddress(req) {
  const forwarded = ON_RAILWAY && req.headers['x-forwarded-for']?.split(',')[0].trim();
  return forwarded || req.socket.remoteAddress;
}

const isField = (v) => typeof v === 'string' && v.length >= 1 && v.length <= 200;

async function postSignIn({ body, req }) {
  if (!isObject(body) || !isField(body.username) || !isField(body.password)) {
    return { status: 400, json: { reason: 'bad_request' } };
  }
  const out = await staff.signIn(body.username, body.password, clientAddress(req));
  if (out.refusal) return { status: out.refusal === 'too_many_tries' ? 429 : 401, json: { reason: out.refusal } };
  return { json: { displayName: out.displayName }, headers: { 'Set-Cookie': setCookie(out.sessionId, SESSION_SECONDS) } };
}

function postSignOut({ req }) {
  const id = readCookie(req);
  if (id) staff.signOut(id);
  return { status: 204, headers: { 'Set-Cookie': setCookie('', 0) } };
}

function getOrders({ req }) {
  const filter = new URL(req.url, 'http://x').searchParams.get('filter') ?? 'active';
  const board = staff.listOrders(filter);
  return board ? { json: board } : { status: 400, json: { reason: 'bad_request' } };
}

// Order numbers are whole numbers from 1; anything else is no such order.
const orderNumber = (s) => (/^[1-9]\d{0,15}$/.test(s) ? Number(s) : null);

function getOrder({ params }) {
  const n = orderNumber(params.number);
  const order = n && staff.getOrder(n);
  return order ? { json: order } : { status: 404, json: { reason: 'not_found' } };
}

// 400 unless version is a whole number and to a status; the employee comes from the session only.
function postStatus({ params, body, session }) {
  if (!isObject(body) || !Number.isSafeInteger(body.version) || !STATUSES.includes(body.to)) {
    return { status: 400, json: { reason: 'bad_request' } };
  }
  const n = orderNumber(params.number);
  if (!n) return { status: 404, json: { reason: 'not_found' } };
  const { order, refusal } = staff.changeStatus(n, body.version, body.to, body.reason, session.employee.username);
  if (order) return { json: order };
  const status = { not_found: 404, conflict: 409 }[refusal.reason] ?? 422;
  return { status, json: refusal };
}

function getProblems() {
  return { json: staff.listProblems() };
}

// 200 with who and when, 409 when someone marked it first (FR-B4-07), 404 for no such note.
function postHandled({ params, session }) {
  const id = orderNumber(params.id); // note ids are whole numbers from 1 too
  const out = id && staff.markHandled(id, session.employee.username);
  if (!out) return { status: 404, json: { reason: 'not_found' } };
  if (out.refusal) return { status: 409, json: { reason: out.refusal, handledBy: out.note.handledBy, handledTime: out.note.handledTime } };
  return { json: out.note };
}

// A live session, or null: the row exists, its employee is on the staff, and it hasn't ended (research R1).
function liveSession(req) {
  const id = readCookie(req);
  const session = id && staffStore.findSession(id);
  return session && session.endsAt > now().toISOString() ? session : null;
}

// --- Tracking (003 contracts/tracking-api.md). Every miss is the router's own 404 body. ---

const NOT_FOUND = { status: 404, json: { reason: 'not_found' } };

function getTracking({ params }) {
  const out = tracking.getTracking(params.token);
  return out.reason ? NOT_FOUND : { json: out };
}

// No body is read (contracts/tracking-api.md "POST /api/track/{token}/got-it").
function postGotIt({ params }) {
  const out = tracking.confirmPickup(params.token);
  if (out.reason === 'not_found') return NOT_FOUND;
  return out.reason ? { status: 422, json: out } : { json: out.tracking };
}

// Only text is passed on; any other field in the body is never read (FR-C5-10).
function postNote({ params, body }) {
  if (!isObject(body)) return { status: 400, json: { reason: 'bad_request' } };
  const out = tracking.sendNote(params.token, body.text);
  if (out.reason === 'not_found') return NOT_FOUND;
  if (out.reason === 'bad_request') return { status: 400, json: { reason: 'bad_request' } };
  return out.reason ? { status: 422, json: out } : { json: out.tracking };
}

// --- Menu admin (004 contracts/menu-admin-api.md) ---

const SAVE_STATUS = { bad_request: 400, not_found: 404, conflict: 409, stock_changed: 409, invalid: 422 };

// The employee comes from the session only (FR-M5-01).
function postDish({ params, body, session }) {
  if (!isObject(body)) return { status: 400, json: { reason: 'bad_request' } };
  const out = menuAdmin.saveDish(params.code, body.version, body.stockSeen, body.changes, session.employee.username);
  return out.dish ? { json: out.dish } : { status: SAVE_STATUS[out.refusal.reason], json: out.refusal };
}

function postAdd({ body, session }) {
  if (!isObject(body)) return { status: 400, json: { reason: 'bad_request' } };
  const out = menuAdmin.addDish(body.fields, session.employee.username);
  return out.dish ? { status: 201, json: out.dish } : { status: SAVE_STATUS[out.refusal.reason], json: out.refusal };
}

// The photo bytes with their stored type; no sign-in, kept for a year since an address is never
// reused (004 research R19).
function getPhoto({ params }) {
  const id = orderNumber(params.id); // photo ids are whole numbers from 1 too
  const photo = id && ordering.getPhoto(id);
  if (!photo) return NOT_FOUND;
  return { body: photo.bytes, type: photo.type, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } };
}

function getHistory({ params }) {
  const out = menuAdmin.getHistory(params.code);
  return out.reason ? NOT_FOUND : { json: out };
}

// signedIn: the route needs a live session, which the handler gets as session.
// raw: the :name segments are taken as sent, with no decoding (the tracking token, research R1).
const routes = [
  { method: 'GET', pattern: '/api/menu', handler: () => ({ json: ordering.getMenu() }) },
  { method: 'POST', pattern: '/api/orders', handler: postOrder },
  { method: 'POST', pattern: '/api/staff/sign-in', handler: postSignIn },
  { method: 'POST', pattern: '/api/staff/sign-out', handler: postSignOut },
  { method: 'GET', pattern: '/api/staff/orders', handler: getOrders, signedIn: true },
  { method: 'GET', pattern: '/api/staff/orders/:number', handler: getOrder, signedIn: true },
  { method: 'POST', pattern: '/api/staff/orders/:number/status', handler: postStatus, signedIn: true },
  { method: 'GET', pattern: '/api/staff/problems', handler: getProblems, signedIn: true },
  { method: 'POST', pattern: '/api/staff/problems/:id/handled', handler: postHandled, signedIn: true },
  { method: 'GET', pattern: '/api/staff/menu', handler: () => ({ json: menuAdmin.listDishes() }), signedIn: true },
  { method: 'POST', pattern: '/api/staff/menu', handler: postAdd, signedIn: true },
  { method: 'POST', pattern: SAVE_DISH, handler: postDish, signedIn: true },
  { method: 'GET', pattern: '/api/staff/menu/:code/history', handler: getHistory, signedIn: true },
  { method: 'GET', pattern: '/api/track/:token', handler: getTracking, raw: true },
  { method: 'POST', pattern: '/api/track/:token/got-it', handler: postGotIt, raw: true },
  { method: 'POST', pattern: '/api/track/:token/note', handler: postNote, raw: true },
  { method: 'GET', pattern: '/photos/:id', handler: getPhoto },
];

function match(pattern, urlPath, raw = false) {
  const want = pattern.split('/');
  const got = urlPath.split('/');
  if (want.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(':')) {
      if (!got[i]) return null;
      if (raw) {
        params[want[i].slice(1)] = got[i];
        continue;
      }
      try {
        params[want[i].slice(1)] = decodeURIComponent(got[i]);
      } catch {
        return null;
      }
    } else if (want[i] !== got[i]) return null;
  }
  return params;
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size <= max) chunks.push(c);
    });
    req.on('end', () => resolve(size > max ? null : Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseJson(text) {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

async function handle(req, res) {
  const urlPath = req.url.split('?')[0];
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  const isApi = urlPath.startsWith('/api/');
  let pattern = '*';

  const send = (status, body, type = 'application/json; charset=utf-8', extra = {}) => {
    const headers = { ...HEADERS, 'Content-Type': type, ...extra };
    if (isApi) headers['Cache-Control'] = 'no-store';
    res.writeHead(status, headers);
    res.end(body);
    console.log(`${req.method} ${pattern} ${status}`);
  };
  const json = (status, value) => send(status, JSON.stringify(value));

  try {
    const text = method === 'GET' ? '' : await readBody(req, method === 'POST' && match(SAVE_DISH, urlPath) ? PHOTO_BODY : MAX_BODY);
    if (text === null) return json(413, { reason: 'too_large' });
    // Every staff change must come from this site, before anything runs (FR-B1-21).
    if (urlPath.startsWith('/api/staff/') && method !== 'GET' && !sameOrigin(req)) {
      return json(403, { reason: 'cross_site' });
    }

    // Every /track path is the same page, never kept by the browser (003 research R1, R2).
    const trackPage = urlPath === '/track' || urlPath.startsWith('/track/');
    const file = files.get(trackPage ? '/track' : urlPath);
    if (file) {
      pattern = trackPage ? '/track/*' : urlPath;
      if (method !== 'GET') return json(405, { reason: 'method_not_allowed' });
      return send(200, file.body, file.type, trackPage ? { 'Cache-Control': 'no-store' } : {});
    }

    let pathMatched = false;
    for (const route of routes) {
      const params = match(route.pattern, urlPath, route.raw);
      if (!params) continue;
      pathMatched = true;
      pattern = route.pattern;
      if (route.method !== method) continue;
      const session = route.signedIn ? liveSession(req) : null;
      if (route.signedIn && !session) return json(401, { reason: 'signed_out' });
      const out = await route.handler({ params, body: parseJson(text), now, req, session });
      // A handler answers { json } or, for a photo, { body, type } sent as it is.
      const body = out.json === undefined ? (out.body ?? '') : JSON.stringify(out.json);
      return send(out.status ?? 200, body, out.type, out.headers);
    }
    if (pathMatched) return json(405, { reason: 'method_not_allowed' });
    return json(404, { reason: 'not_found' });
  } catch {
    // Never log the URL, the body or the error text: they can hold a tracking token.
    if (res.headersSent) return res.destroy();
    return json(500, { reason: 'server_error' });
  }
}

const server = http.createServer(handle);
server.listen(Number(process.env.PORT ?? 3000), '0.0.0.0', () => {
  console.log(`listening on http://0.0.0.0:${server.address().port}`);
});
