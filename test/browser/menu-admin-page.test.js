// Every menu admin state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them") with the demo set and the long-text set, then the story checks.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, setDish, placeTracked, openDb, STAFF } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet, longTextSet, photoFile } from './data-sets.js';

const ADMIN_STATES = STATES.filter((s) => s.page === 'menu-admin');
const SETS = { demo: demoSet, long: longTextSet };

let server; // at MOMENT, with the demo set; the state loop only reads it
let roles;
// set → { server, roles, set, cookie }: one server per data set at MOMENT, only read by the state loop.
const shared = {};

test.beforeAll(async () => {
  for (const [set, fill] of Object.entries(SETS)) {
    const dataDir = makeDataDir();
    runSetup(dataDir);
    const s = await startServer({ dataDir, now: MOMENT });
    shared[set] = { server: s, roles: await fill(s), set, cookie: await signIn(s, 'luis') };
  }
  ({ server, roles } = shared.demo);
});

// The server clocks keep running from MOMENT; before each test they are set back so every label
// reads as at MOMENT.
async function resetServerClock({ server: srv, cookie }) {
  const { updated } = await (await staffFetch(srv, '/api/staff/orders', { cookie })).json();
  await srv.clock.advance(Date.parse(MOMENT) - Date.parse(updated.at));
}
test.beforeEach(async () => {
  for (const target of Object.values(shared)) await resetServerClock(target);
});

test.afterAll(async () => {
  for (const { server: s } of Object.values(shared)) await s.close();
  const missing = ADMIN_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`menu admin states never checked: ${missing.join(', ')}`);
});

// --- Helpers shared by the reach entries and the story checks ---

const LIST = '**/api/staff/menu';
const ENDED = 'Your sign-in ended. Sign in again.';
const row = (page, name) => page.locator('li.dish-row', { has: page.getByRole('heading', { name, exact: true }) });
const fresh = (page) => page.locator('#fresh');
const stale = (page) => page.locator('#stale');

// A fresh seeded server at MOMENT for a story check that changes dishes; the state loop's
// server stays as the demo set left it.
async function withServer(fn) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const s = await startServer({ dataDir, now: MOMENT });
  try {
    await fn(s);
  } finally {
    await s.close();
  }
}

// Gives the page user's sign-in cookie, as the board's sign-in would.
async function giveCookie(page, srv, user = 'luis') {
  const [name, value] = (await signIn(srv, user)).split('=');
  await page.context().addCookies([{ name, value, domain: new URL(srv.baseUrl).hostname, path: '/api/staff', httpOnly: true, sameSite: 'Strict' }]);
}

// Opens /staff/menu signed in and waits for the list.
async function openAdmin(page, srv = server, user = 'luis') {
  await giveCookie(page, srv, user);
  await page.goto(srv.baseUrl + '/staff/menu');
  await expect(fresh(page)).toContainText('Last update');
}

async function fillSignIn(page, user = 'luis') {
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(STAFF[user].password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// Answers the list route with the real answer changed by edit(body). A non-200 goes through.
async function editList(page, edit) {
  await page.route(LIST, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const res = await route.fetch();
    if (res.status() !== 200) return route.fulfill({ response: res });
    route.fulfill({ response: res, json: edit(await res.json()) });
  });
}
const editDish = (code, values) => (body) => ({ ...body, dishes: body.dishes.map((d) => (d.code === code ? { ...d, ...values } : d)) });

// Presses Tab until the locator has focus.
async function tabTo(page, locator) {
  for (let i = 0; i < 120; i++) {
    if (await locator.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control');
}

// Resolves when the page has had n more answers from the list route.
function nextPolls(page, n = 1) {
  let left = n;
  return new Promise((resolve) => {
    const on = (res) => {
      if (new URL(res.url()).pathname === '/api/staff/menu' && --left === 0) {
        page.off('response', on);
        resolve();
      }
    };
    page.on('response', on);
  });
}

// States that save for real get their own server with their data set, so the shared one never changes.
const FRESH = new Set(['Saved', 'Stock changed by orders', 'Still marked sold out', 'History', 'Conflict', 'Photo', 'Photo refused']);
const spare = [];
async function freshServer(set) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const s = await startServer({ dataDir, now: MOMENT });
  spare.push(s);
  return { server: s, roles: await SETS[set](s), set };
}
test.afterEach(async () => {
  while (spare.length) await spare.pop().close();
});

// Counts the saves the page sends (SC-008, FR-M5-14).
function countPosts(page) {
  const posts = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /^\/api\/staff\/menu(\/|$)/.test(new URL(req.url()).pathname)) posts.push(req.postDataJSON());
  });
  return posts;
}

const SAVED = 'Saved';
const STILL = 'Still marked sold out. Press Back in stock to sell it.';
const STOCK_FORMAT = 'Enter a whole number from 0 to 999';
const STOCK_REQUIRED = 'How many are left? Enter a number from 1 to 999';
const SAVE_ROUTE = '**/api/staff/menu/*';
const stockField = (r) => r.getByLabel('Stock left', { exact: true });
const openPanel = (page) => page.locator('dialog.panel[open]');
const editor = (page) => page.locator('dialog.panel[open] form.dish-form');
const confirmBox = (page) => page.locator('dialog.confirm[open]');
const NUTS_CONFLICT = 'A dish with Contains nuts can\'t be nut free';

// Opens the edit form on the named dish.
async function openEdit(page, name) {
  await row(page, name).getByRole('button', { name: 'Edit' }).click();
  await expect(editor(page)).toBeVisible();
  return editor(page);
}

// One save through the route as user, on the version and stock the list shows now. Throws unless 200.
async function apiSave(srv, user, code, changes) {
  const cookie = await signIn(srv, user);
  const { dishes } = await (await staffFetch(srv, '/api/staff/menu', { cookie })).json();
  const d = dishes.find((x) => x.code === code);
  const body = { version: d.version, changes, ...(Object.hasOwn(changes, 'stock') ? { stockSeen: d.stock } : {}) };
  const res = await staffFetch(srv, `/api/staff/menu/${code}`, { method: 'POST', cookie, body });
  if (res.status !== 200) throw new Error(`${code} save got ${res.status}: ${await res.text()}`);
}
const saveStock = (r) => r.locator('form.stock-form').getByRole('button', { name: 'Save' });

// --- M6 helpers ---
const PHOTO_MSG = 'Use a JPEG, PNG or WebP photo under 1 MB.';
const NOT_SAVED_YET = 'Not saved yet. Press Save to keep this photo change.';
const GIF = { name: 'photo.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1') };
const photoField = (page) => editor(page).locator('fieldset.photo-field');
const photoNote = (page) => photoField(page).locator('.msg[data-kind="info"]');
const pick = (page, label, file) => photoField(page).getByLabel(label, { exact: true }).setInputFiles(file);

// Waits for the edit form's photo to be drawn, its address matching src.
async function photoShown(page, src) {
  const img = photoField(page).locator('img');
  await expect(img).toHaveAttribute('src', src);
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
}

// Adds a photo to the dish through its edit form and saves it.
async function savePhoto(page, name, file) {
  file ??= await photoFile(page);
  const form = await openEdit(page, name);
  await pick(page, /^(Add|Replace) photo$/, file);
  await expect(photoNote(page)).toContainText(NOT_SAVED_YET);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(openPanel(page)).toHaveCount(0);
}

// Gallo pinto through the add route (no photo, ₡2,500); returns its code.
async function addGallo(srv) {
  const cookie = await signIn(srv, 'luis');
  const res = await staffFetch(srv, '/api/staff/menu', {
    method: 'POST', cookie,
    body: { fields: {
      name: 'Gallo pinto', description: 'Rice and black beans fried with onion and cilantro.', ingredients: 'rice, black beans, onion, cilantro',
      price: '2500', tags: ['vegan', 'vegetarian', 'gluten free'], containsNuts: false, stock: '20', endDate: null,
    } },
  });
  if (res.status !== 201) throw new Error(`add got ${res.status}: ${await res.text()}`);
  return (await res.json()).code;
}

// The width and height of the photo the server sends for an address, decoded in the page.
const servedSize = (page, src) => page.evaluate(async (u) => {
  const b = await createImageBitmap(await (await fetch(u)).blob());
  return [b.width, b.height];
}, src);

// State name → async (page, { server, roles }) that opens /staff/menu and brings it to that state.
// Each story phase adds its states.
const reach = {
  async 'Sign in'(page, { server }) {
    await page.goto(server.baseUrl + '/staff/menu');
    await expect(page).toHaveURL(/\/staff#menu$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  },
  async 'Sign-in ended'(page, { server }) {
    await openAdmin(page, server);
    await page.context().clearCookies();
    await expect(page).toHaveURL(/\/staff#menu-ended$/, { timeout: 5000 });
    await expect(page.locator('#sign-in-message')).toHaveText(ENDED);
  },
  async Loading(page, { server }) {
    await giveCookie(page, server);
    await page.route(LIST, () => {}); // held: never answered
    await page.goto(server.baseUrl + '/staff/menu');
    await expect(page.locator('#dishes .block[data-kind="loading"]')).toBeVisible();
  },
  async 'List error'(page, { server }) {
    await giveCookie(page, server);
    await page.route(LIST, (route) => route.fulfill({ status: 500, json: { reason: 'server_error' } }));
    await page.goto(server.baseUrl + '/staff/menu');
    await expect(page.locator('#dishes .block[data-kind="error"]')).toContainText('The menu could not load');
  },
  async 'No dishes'(page, { server }) {
    await editList(page, (body) => ({ ...body, dishes: [] }));
    await openAdmin(page, server);
    await expect(page.locator('#dishes .block[data-kind="empty"]')).toContainText('No dishes yet');
  },
  async List(page, { server, set }) {
    await openAdmin(page, server);
    await expect(page.locator('li.dish-row')).toHaveCount(set === 'demo' ? 12 : 23);
  },
  async 'On sale'(page, { server, roles }) {
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.plain.name).locator('.dish-label')).toHaveText(/^On sale · \d+ left$/);
    await row(page, roles.dishes.plain.name).scrollIntoViewIfNeeded();
  },
  async 'Sold out, marked'(page, { server, roles }) {
    // The long-text soldOut dish is sold out by its stock; marking it shows the staff mark there too.
    await editList(page, editDish(roles.dishes.soldOut.code, { available: false, soldOut: true }));
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.soldOut.name).locator('.dish-label')).toHaveText(/^Sold out · marked by staff · \d+ left$/);
    await row(page, roles.dishes.soldOut.name).scrollIntoViewIfNeeded();
  },
  async 'Sold out, 0 left'(page, { server, roles }) {
    await editList(page, editDish(roles.dishes.lowStock.code, { stock: 0, soldOut: true, soldOutWhy: 'empty' }));
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.lowStock.name).locator('.dish-label')).toHaveText('Sold out · 0 left');
    await row(page, roles.dishes.lowStock.name).scrollIntoViewIfNeeded();
  },
  async Ended(page, { server, roles }) {
    await editList(page, editDish(roles.dishes.seasonal.code, { endDate: '2026-11-27', ended: true }));
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.seasonal.name)).toContainText('Ended 27 Nov · hidden from customers');
    await row(page, roles.dishes.seasonal.name).scrollIntoViewIfNeeded();
  },
  async Stale(page, { server }) {
    await openAdmin(page, server);
    await page.route(LIST, (route) => route.abort());
    await expect(stale(page)).toHaveText('Updates stopped. Last update 11:30', { timeout: 5000 });
  },
  // --- M2 ---
  async 'Back in stock, 0 left'(page, { server, roles }) {
    await editList(page, editDish(roles.dishes.lowStock.code, { available: false, stock: 0, soldOut: true, soldOutWhy: 'both' }));
    await openAdmin(page, server);
    const r = row(page, roles.dishes.lowStock.name);
    await r.getByRole('button', { name: 'Back in stock' }).click();
    await expect(r.getByLabel('How many are left?')).toBeFocused();
  },
  async Saving(page, { server, roles }) {
    await page.route(SAVE_ROUTE, () => {}); // held: never answered
    await openAdmin(page, server);
    const r = row(page, roles.dishes.plain.name);
    await r.getByRole('button', { name: 'Mark sold out' }).click();
    await expect(r.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  },
  async Saved(page, { server, roles }) {
    await openAdmin(page, server);
    const r = row(page, roles.dishes.plain.name);
    await r.getByRole('button', { name: 'Mark sold out' }).click();
    await expect(r.locator('.msg[data-kind="success"]')).toHaveText(SAVED);
    await expect(r.locator('.dish-label')).toHaveText(/^Sold out · marked by staff · \d+ left$/);
  },
  async Refused(page, { server, roles }) {
    await openAdmin(page, server);
    const r = row(page, roles.dishes.plain.name);
    await stockField(r).fill('1.5');
    await saveStock(r).click();
    await expect(r.locator('.field-error')).toHaveText(STOCK_FORMAT);
  },
  async 'Stock changed by orders'(page, { server, roles }) {
    await openAdmin(page, server);
    const r = row(page, roles.dishes.lowStock.name);
    await stockField(r).fill('10');
    await placeTracked(server, [{ dishCode: roles.dishes.lowStock.code, quantity: 1 }]);
    await saveStock(r).click();
    await expect(r.locator('.stock-note')).toHaveText('1 were ordered since you opened this. 2 left now.');
    await expect(stockField(r)).toHaveValue('2');
  },
  async 'Still marked sold out'(page, { server, roles }) {
    await apiSave(server, 'elena', roles.dishes.soldOut.code, { available: false }); // already marked in the demo set
    await openAdmin(page, server);
    const r = row(page, roles.dishes.soldOut.name);
    await stockField(r).fill('25');
    await saveStock(r).click();
    await expect(r.locator('.stock-note')).toHaveText(STILL);
  },
  // --- M5 ---
  async History(page, { server, roles }) {
    const { code, name } = roles.dishes.plain;
    await apiSave(server, 'elena', code, { stock: '30' });
    await apiSave(server, 'luis', code, { available: false });
    await openAdmin(page, server);
    await row(page, name).getByRole('button', { name: 'History' }).click();
    await expect(openPanel(page).locator('li')).toHaveText([
      'Status On sale → Sold out, Luis, 11:30',
      /^Stock \d+ → 30, Elena, 11:30$/,
      /^Added( at setup|, Luis, 11:30)$/,
    ]);
  },
  // --- M4 ---
  async 'Edit form'(page, { server, roles }) {
    await openAdmin(page, server);
    const form = await openEdit(page, roles.dishes.plain.name);
    await expect(form.getByLabel('Name', { exact: true })).toHaveValue(roles.dishes.plain.name);
  },
  async 'Add form'(page, { server }) {
    await openAdmin(page, server);
    await page.getByRole('button', { name: 'Add dish' }).click();
    await expect(editor(page).getByLabel('Name', { exact: true })).toHaveValue('');
  },
  async 'Remove nuts warning'(page, { server, roles }) {
    await openAdmin(page, server);
    const form = await openEdit(page, roles.dishes.nuts.name);
    await form.getByRole('radio', { name: 'No' }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(confirmBox(page)).toContainText(`Remove Contains nuts from ${roles.dishes.nuts.name}?`);
  },
  async 'Remove vegan too'(page, { server }) {
    await openAdmin(page, server);
    const form = await openEdit(page, 'Garden salad');
    await form.getByLabel('vegetarian', { exact: true }).click(); // asks first, so it stays checked
    await expect(confirmBox(page)).toContainText('Remove vegan as well?');
  },
  async Conflict(page, { server, roles }) {
    const { code, name } = roles.dishes.plain;
    await openAdmin(page, server);
    const form = await openEdit(page, name);
    await apiSave(server, 'elena', code, { stock: '30' });
    await form.getByLabel('Price', { exact: true }).fill('4800');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form.locator('.msg[data-kind="warning"]')).toContainText('Elena changed this dish at 11:30:');
  },
  // --- M6 ---
  async Photo(page, { server, roles }) {
    await openAdmin(page, server);
    await savePhoto(page, roles.dishes.plain.name);
    await openEdit(page, roles.dishes.plain.name);
    await photoShown(page, /^\/photos\/\d+$/);
  },
  async 'Preparing photo'(page, { server, roles }) {
    await openAdmin(page, server);
    const file = await photoFile(page);
    await openEdit(page, roles.dishes.plain.name);
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = () => {}; }); // held: never called back
    await pick(page, 'Add photo', file);
    await expect(photoField(page)).toContainText('Preparing photo…');
    await expect(editor(page).getByRole('button', { name: 'Save' })).toBeDisabled();
  },
  async 'Photo not saved yet'(page, { server, roles }) {
    await openAdmin(page, server);
    const file = await photoFile(page);
    await openEdit(page, roles.dishes.plain.name);
    await pick(page, 'Add photo', file);
    await expect(photoNote(page)).toContainText(NOT_SAVED_YET);
    await photoShown(page, /^blob:/);
  },
  async 'Photo refused'(page, { server, roles }) {
    await openAdmin(page, server);
    await savePhoto(page, roles.dishes.plain.name);
    await openEdit(page, roles.dishes.plain.name);
    await pick(page, 'Replace photo', GIF);
    await expect(photoField(page).locator('.field-error')).toHaveText(PHOTO_MSG);
    await photoShown(page, /^\/photos\/\d+$/);
  },
};

for (const set of Object.keys(SETS)) {
  for (const { state } of ADMIN_STATES) {
    for (const width of WIDTHS) {
      test(`${state} at ${width}${set === 'demo' ? '' : ' (long text)'}`, async ({ page }) => {
        await page.clock.setFixedTime(new Date(MOMENT));
        await page.setViewportSize({ width, height: 900 });
        if (!reach[state]) throw new Error(`no setup yet for menu admin state "${state}"`);
        const target = FRESH.has(state) ? await freshServer(set) : shared[set];
        guardRequests(page, target.server.baseUrl);
        await reach[state](page, target);
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        await checkState(page, { page: 'menu-admin', state, width, set });
      });
    }
  }
}

// --- Story M1 ---

test('FR-M1-02 signed out, /staff/menu goes to the board\'s sign-in and back after signing in', async ({ page }) => {
  guardRequests(page, server.baseUrl);
  await page.goto(server.baseUrl + '/staff/menu');
  await expect(page).toHaveURL(/\/staff#menu$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('li.dish-row')).toHaveCount(0);
  await fillSignIn(page);
  await expect(page).toHaveURL(server.baseUrl + '/staff/menu');
  await expect(page.locator('li.dish-row')).toHaveCount(12);
});

test('FR-M1-02 a sign-in that ends sends the next poll to the sign-in screen with "Your sign-in ended"', async ({ page }) => {
  await openAdmin(page);
  await page.context().clearCookies();
  await expect(page).toHaveURL(/\/staff#menu-ended$/, { timeout: 5000 });
  await expect(page.locator('#sign-in-message')).toHaveText(ENDED);
  await fillSignIn(page);
  await expect(page).toHaveURL(server.baseUrl + '/staff/menu');
});

test('FR-M1-04 the board links to Menu and menu admin links back to the Board', async ({ page }) => {
  await giveCookie(page, server);
  await page.goto(server.baseUrl + '/staff');
  const menuLink = page.getByRole('navigation', { name: 'Staff' }).getByRole('link', { name: 'Menu' });
  await expect(menuLink).toHaveAttribute('href', '/staff/menu');
  await menuLink.click();
  await expect(page).toHaveURL(server.baseUrl + '/staff/menu');
  await expect(page.getByRole('link', { name: 'Menu' })).toHaveAttribute('aria-current', 'page');
  const board = page.getByRole('navigation', { name: 'Staff' }).getByRole('link', { name: 'Board' });
  await expect(board).toHaveAttribute('href', '/staff');
  await board.click();
  await expect(page).toHaveURL(server.baseUrl + '/staff');
});

test('FR-M1-05 FR-M1-06 FR-AX-04 each row shows every field, its status and why, in text', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const names = await page.locator('li.dish-row h2').allTextContents();
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    const m1 = row(page, 'Chicken casado');
    await expect(m1).toContainText('Rice, beans, chicken, salad and plantain.');
    await expect(m1).toContainText('rice, beans, chicken, salad, plantain');
    await expect(m1.locator('.price')).toHaveText('₡4,500');
    await expect(m1.locator('.tag')).toHaveText(['gluten free', 'nut free']);
    await expect(m1.locator('.dish-label')).toHaveText('On sale · 40 left');
    await expect(m1).toContainText('No end date');
    await expect(m1.locator('.nuts')).toHaveCount(0);
    await expect(row(page, 'Fish casado').locator('.dish-label')).toHaveText('Sold out · marked by staff · 20 left');
    await expect(row(page, 'Horchata').locator('.nuts')).toHaveText('Contains nuts');
    await expect(row(page, 'Piña natural')).toContainText('Ends 31 Dec');
  });
});

test('FR-M1-07 FR-AX-04 a dish whose end date passed shows "Ended {date} · hidden from customers"', async ({ page }) => {
  await withServer(async (s) => {
    setDish(s, 'D3', { endDate: '2026-11-27' });
    await openAdmin(page, s);
    await expect(row(page, 'Piña natural')).toContainText('Ended 27 Nov · hidden from customers');
  });
});

test('FR-M1-08 stock taken by an order shows in the row within 5 s with no action', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    await expect(row(page, 'Chicken casado').locator('.dish-label')).toHaveText('On sale · 40 left');
    await placeTracked(s); // 1 × M1
    await expect(row(page, 'Chicken casado').locator('.dish-label')).toHaveText('On sale · 39 left', { timeout: 5000 });
  });
});

test('FR-M1-09 FR-AX-03 a failed poll keeps the list and shows "Updates stopped", announced, until one works', async ({ page }) => {
  await openAdmin(page);
  await page.route(LIST, (route) => route.abort());
  await expect(stale(page)).toHaveText('Updates stopped. Last update 11:30', { timeout: 5000 });
  await expect(page.locator('#announce')).toHaveText('Updates stopped. Last update 11:30');
  await expect(page.locator('li.dish-row')).toHaveCount(12);
  await page.unroute(LIST);
  await expect(stale(page)).toBeHidden({ timeout: 5000 });
  await expect(page.locator('#announce')).toHaveText('Updates are back.');
});

test('FR-M1-09 a poll that never answers shows "Updates stopped" and keeps the list', async ({ page }) => {
  await openAdmin(page);
  await page.route(LIST, () => {}); // never answered
  await expect(stale(page)).toHaveText('Updates stopped. Last update 11:30', { timeout: 8000 });
  await expect(page.locator('li.dish-row')).toHaveCount(12);
  await page.unroute(LIST);
  await expect(stale(page)).toBeHidden({ timeout: 8000 });
});

// --- Story M2 ---

test('SC-008 Mark sold out and Back in stock are one press each, with no form and one POST', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await m1.getByRole('button', { name: 'Mark sold out' }).click();
    await expect(m1.locator('.dish-label')).toHaveText('Sold out · marked by staff · 40 left');
    expect(posts).toEqual([{ version: 1, changes: { available: false } }]);
    const m3 = row(page, 'Fish casado');
    await m3.getByRole('button', { name: 'Back in stock' }).click();
    await expect(m3.locator('.dish-label')).toHaveText('On sale · 20 left');
    expect(posts).toHaveLength(2);
    expect(posts[1]).toEqual({ version: 1, changes: { available: true } });
    await expect(page.locator('form.step')).toHaveCount(0);
  });
});

test('FR-M2-03 Back in stock at 0 left asks how many in the row, refuses 0, and sells it at 15', async ({ page }) => {
  await withServer(async (s) => {
    setDish(s, 'T1', { available: false, stock: 0 });
    const posts = countPosts(page);
    await openAdmin(page, s);
    const t1 = row(page, 'Tres leches');
    await t1.getByRole('button', { name: 'Back in stock' }).click();
    const step = t1.locator('form.step');
    await expect(step.getByLabel('How many are left?')).toBeFocused();
    await expect(step.getByRole('button', { name: 'Save' })).toBeVisible();
    await expect(step.getByRole('button', { name: 'Cancel' })).toBeVisible();
    expect(posts).toHaveLength(0);
    await step.getByLabel('How many are left?').fill('0');
    await step.getByRole('button', { name: 'Save' }).click();
    await expect(step.locator('.field-error')).toHaveText(STOCK_REQUIRED);
    await expect(page.locator('#alert')).toHaveText(STOCK_REQUIRED);
    await step.getByLabel('How many are left?').fill('15');
    await step.getByRole('button', { name: 'Save' }).click();
    await expect(t1.locator('.dish-label')).toHaveText('On sale · 15 left');
    expect(posts.at(-1)).toEqual({ version: 1, stockSeen: 0, changes: { available: true, stock: '15' } });
  });
});

test('FR-M2-05 FR-M4-11 FR-AX-02 a bad count is named under the field, linked, typed text kept and focused', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await stockField(m1).fill('1.5');
    await saveStock(m1).click();
    const error = m1.locator('.field-error');
    await expect(error).toHaveText(STOCK_FORMAT);
    await expect(stockField(m1)).toHaveAttribute('aria-invalid', 'true');
    const id = await error.getAttribute('id');
    await expect(stockField(m1)).toHaveAttribute('aria-describedby', new RegExp(`\\b${id}\\b`));
    await expect(stockField(m1)).toHaveValue('1.5');
    await expect(stockField(m1)).toBeFocused();
    await expect(page.locator('#alert')).toHaveText(STOCK_FORMAT);
  });
});

test('FR-M2-07 FR-AX-03 a count saved on a dish marked sold out says it is still marked, politely', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m3 = row(page, 'Fish casado');
    await stockField(m3).fill('25');
    await saveStock(m3).click();
    await expect(m3.locator('.stock-note')).toHaveText(STILL);
    await expect(m3.locator('.dish-label')).toHaveText('Sold out · marked by staff · 25 left');
    await expect(page.locator('#announce')).toHaveText(`${SAVED}. ${STILL}`);
  });
});

test('FR-M2-09 FR-AX-03 an order after the field opened refuses the count, shows how many, and Save again saves', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const s1 = row(page, 'Beef empanada');
    await stockField(s1).fill('10');
    await placeTracked(s, [{ dishCode: 'S1', quantity: 1 }]);
    await saveStock(s1).click();
    const text = '1 were ordered since you opened this. 2 left now.';
    await expect(s1.locator('.stock-note')).toHaveText(text);
    await expect(page.locator('#alert')).toHaveText(text);
    await expect(stockField(s1)).toHaveValue('2');
    await stockField(s1).fill('10');
    await saveStock(s1).click();
    await expect(s1.locator('.dish-label')).toHaveText('On sale · 10 left');
    await expect(page.locator('#announce')).toHaveText(SAVED);
  });
});

test('FR-M1-08 elena\'s Mark sold out shows in luis\'s list within 5 s', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const elena = await signIn(s, 'elena');
    const res = await staffFetch(s, '/api/staff/menu/M1', { method: 'POST', cookie: elena, body: { version: 1, changes: { available: false } } });
    expect(res.status).toBe(200);
    await expect(row(page, 'Chicken casado').locator('.dish-label')).toHaveText('Sold out · marked by staff · 40 left', { timeout: 5000 });
  });
});

test('edge case the dish changes while its form is open: a poll keeps the typed count', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await stockField(m1).fill('17');
    await placeTracked(s); // 1 × M1: the list now says 39
    await nextPolls(page, 2);
    await expect(stockField(m1)).toHaveValue('17');
    await expect(stockField(m1)).toBeFocused();
  });
});

test('edge case sign-in ends while a change is on its way: a 401 goes to sign-in and nothing is resent', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    // The sign-in ends on the server just as the save leaves the page.
    await page.route(SAVE_ROUTE, (route) => {
      const db = openDb(s.dataDir);
      db.prepare("UPDATE Session SET endsAt = '2000-01-01T00:00:00.000Z'").run();
      db.close();
      return route.continue();
    });
    await openAdmin(page, s);
    await row(page, 'Chicken casado').getByRole('button', { name: 'Mark sold out' }).click();
    await expect(page).toHaveURL(/\/staff#menu-ended$/);
    await expect(page.locator('#sign-in-message')).toHaveText(ENDED);
    await page.unroute(SAVE_ROUTE);
    await fillSignIn(page);
    await expect(page).toHaveURL(s.baseUrl + '/staff/menu');
    await expect(row(page, 'Chicken casado').locator('.dish-label')).toHaveText('On sale · 40 left');
    await nextPolls(page, 2);
    expect(posts).toHaveLength(1);
  });
});

test('FR-AX-01 mark sold out, back in stock and set the stock with the keyboard only', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await tabTo(page, m1.getByRole('button', { name: 'Mark sold out' }));
    await page.keyboard.press('Enter');
    await expect(m1.getByRole('button', { name: 'Back in stock' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(m1.getByRole('button', { name: 'Mark sold out' })).toBeFocused();
    await expect(m1.locator('.dish-label')).toHaveText('On sale · 40 left');
    await tabTo(page, stockField(m1));
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('33');
    await page.keyboard.press('Enter');
    await expect(m1.locator('.dish-label')).toHaveText('On sale · 33 left');
  });
});

// --- Story M5 ---

test('FR-M5-03 History lists each change newest first in words, ends with "Added at setup", and focus goes back on close', async ({ page }) => {
  await withServer(async (s) => {
    // Price, tags and end date have no control until M3 and M4, so their rows are written directly (002's precedent).
    setDish(s, 'D2', { price: 1200, tags: ['vegan', 'vegetarian'], endDate: '2026-12-31', version: 2 });
    const db = openDb(s.dataDir);
    const add = db.prepare(
      "INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version) VALUES ('D2', ?, ?, ?, 'luis', '2026-11-30T17:10:00.000Z', 2)",
    );
    add.run('price', '1000', '1200');
    add.run('tags', '["vegan","vegetarian","gluten free","nut free"]', '["vegan","vegetarian"]');
    add.run('endDate', 'null', '"2026-12-31"');
    db.close();
    await apiSave(s, 'elena', 'D2', { available: false });
    await apiSave(s, 'luis', 'D2', { stock: '0' });
    await openAdmin(page, s);
    const opener = row(page, 'Iced tea').getByRole('button', { name: 'History' });
    await opener.click();
    const panel = openPanel(page);
    await expect(panel.getByRole('heading', { name: 'Iced tea history' })).toBeVisible();
    await expect(panel.locator('li')).toHaveText([
      'Stock 50 → 0, Luis, 11:30',
      'Status On sale → Sold out, Elena, 11:30',
      'End date No end date → 31 Dec, Luis, 11:10',
      'Tags vegan, vegetarian, gluten free, nut free → vegan, vegetarian, Luis, 11:10',
      'Price ₡1,000 → ₡1,200, Luis, 11:10',
      'Added at setup',
    ]);
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

test('FR-M5-09 FR-M5-10 FR-AX-03 elena saves first: luis sees who changed what, keeps his count, nothing is resent, and Save again saves', async ({ page, browser }) => {
  await withServer(async (s) => {
    const other = await browser.newContext();
    const elenaPage = await other.newPage();
    try {
      const posts = countPosts(page);
      await openAdmin(page, s, 'luis');
      await openAdmin(elenaPage, s, 'elena');
      const mine = row(page, 'Garden salad');
      await stockField(mine).fill('25');
      const hers = row(elenaPage, 'Garden salad');
      await stockField(hers).fill('0');
      await saveStock(hers).click();
      await expect(hers.locator('.dish-label')).toHaveText('Sold out · 0 left');
      await saveStock(mine).click();
      const conflict = mine.locator('.msg[data-kind="warning"]');
      await expect(conflict.locator('p')).toHaveText('Elena changed this dish at 11:30:');
      await expect(conflict.locator('li')).toHaveText(['stock 20 → 0']);
      await expect(page.locator('#alert')).toHaveText('Elena changed this dish at 11:30: stock 20 → 0');
      await expect(mine.locator('.dish-label')).toHaveText('Sold out · 0 left');
      await expect(stockField(mine)).toHaveValue('25');
      await nextPolls(page, 2);
      expect(posts).toHaveLength(1);
      await saveStock(mine).click();
      await expect(mine.locator('.dish-label')).toHaveText('On sale · 25 left');
      expect(posts[1]).toEqual({ version: 2, stockSeen: 0, changes: { stock: '25' } });
    } finally {
      await other.close();
    }
  });
});

test('FR-M5-08 M5 scenario 6 both press Mark sold out on the same version: the second sees "Elena already marked it sold out"', async ({ page, browser }) => {
  await withServer(async (s) => {
    const other = await browser.newContext();
    const elenaPage = await other.newPage();
    try {
      await openAdmin(page, s, 'luis');
      await openAdmin(elenaPage, s, 'elena');
      let release;
      const held = new Promise((r) => (release = r));
      await page.route(SAVE_ROUTE, async (route) => {
        await held;
        await route.continue();
      });
      const mine = row(page, 'Chicken casado');
      await mine.getByRole('button', { name: 'Mark sold out' }).click();
      const hers = row(elenaPage, 'Chicken casado');
      await hers.getByRole('button', { name: 'Mark sold out' }).click();
      await expect(hers.locator('.dish-label')).toHaveText('Sold out · marked by staff · 40 left');
      release();
      const text = 'Elena already marked it sold out at 11:30';
      await expect(mine.locator('.msg[data-kind="warning"]')).toHaveText(text);
      await expect(page.locator('#alert')).toHaveText(text);
      await expect(mine.locator('.dish-label')).toHaveText('Sold out · marked by staff · 40 left');
    } finally {
      await other.close();
    }
  });
});

test('FR-AX-01 open and close the history with the keyboard only', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const opener = row(page, 'Iced tea').getByRole('button', { name: 'History' });
    await tabTo(page, opener);
    await page.keyboard.press('Enter');
    const panel = openPanel(page);
    await expect(panel.locator('li')).toHaveText(['Added at setup']);
    expect(await panel.evaluate((p) => p.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(openPanel(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

// --- Story M3 ---

const endField = (r) => r.getByLabel('Last day on sale');
const endForm = (r) => r.locator('form.end-form');

test('FR-M3-01 Set end date opens a date field from today, and Save shows "Ends {date}"', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await expect(m1).toContainText('No end date');
    await m1.getByRole('button', { name: 'Set end date' }).click();
    await expect(endField(m1)).toBeFocused();
    await expect(endField(m1)).toHaveAttribute('type', 'date');
    await expect(endField(m1)).toHaveAttribute('min', '2026-11-30');
    await expect(endField(m1)).toHaveValue('2026-11-30');
    await endField(m1).fill('2026-12-05');
    await endForm(m1).getByRole('button', { name: 'Save' }).click();
    await expect(m1).toContainText('Ends 5 Dec');
    await expect(endForm(m1)).toHaveCount(0);
    expect(posts).toEqual([{ version: 1, changes: { endDate: '2026-12-05' } }]);
  });
});

test('FR-M3-02 FR-AX-02 a past day is named under the field with the typed day kept', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await m1.getByRole('button', { name: 'Set end date' }).click();
    await endField(m1).fill('2026-11-29');
    await endForm(m1).getByRole('button', { name: 'Save' }).click();
    const error = m1.locator('.field-error');
    await expect(error).toHaveText('Pick today or a later date');
    await expect(endField(m1)).toHaveValue('2026-11-29');
    await expect(endField(m1)).toHaveAttribute('aria-invalid', 'true');
    await expect(endField(m1)).toHaveAttribute('aria-describedby', new RegExp(`\\b${await error.getAttribute('id')}\\b`));
    await expect(endField(m1)).toBeFocused();
    await expect(page.locator('#alert')).toHaveText('Pick today or a later date');
  });
});

test('FR-M3-03 an Ended row has Change end date and Remove end date, and Remove shows "No end date"', async ({ page }) => {
  await withServer(async (s) => {
    setDish(s, 'D3', { endDate: '2026-11-27' });
    await openAdmin(page, s);
    const d3 = row(page, 'Piña natural');
    await expect(d3).toContainText('Ended 27 Nov · hidden from customers');
    await expect(d3.getByRole('button', { name: 'Set end date' })).toHaveCount(0);
    await d3.getByRole('button', { name: 'Change end date' }).click();
    await expect(endField(d3)).toHaveValue('2026-11-30');
    await endForm(d3).getByRole('button', { name: 'Cancel' }).click();
    await expect(endForm(d3)).toHaveCount(0);
    await d3.getByRole('button', { name: 'Remove end date' }).click();
    await expect(d3).toContainText('No end date');
    await expect(d3).not.toContainText('Ended');
    await expect(d3.getByRole('button', { name: 'Set end date' })).toBeVisible();
  });
});

test('FR-AX-01 set, change and remove an end date with the keyboard only', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const m1 = row(page, 'Chicken casado');
    await tabTo(page, m1.getByRole('button', { name: 'Set end date' }));
    await page.keyboard.press('Enter');
    await expect(endField(m1)).toBeFocused();
    // Arrow keys step the parts of the date: the first part up, the next part, up again.
    for (const key of ['ArrowUp', 'ArrowRight', 'ArrowUp']) await page.keyboard.press(key);
    const picked = await endField(m1).inputValue();
    expect(picked > '2026-11-30').toBe(true);
    await page.keyboard.press('Enter');
    const label = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${picked}T00:00:00Z`));
    await expect(m1).toContainText(`Ends ${label}`);
    await expect(m1.getByRole('button', { name: 'Change end date' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(endField(m1)).toHaveValue(picked);
    await page.keyboard.press('Escape');
    await expect(endForm(m1)).toHaveCount(0);
    await expect(m1.getByRole('button', { name: 'Change end date' })).toBeFocused();
    await tabTo(page, m1.getByRole('button', { name: 'Remove end date' }));
    await page.keyboard.press('Enter');
    await expect(m1).toContainText('No end date');
    await expect(m1.getByRole('button', { name: 'Set end date' })).toBeFocused();
  });
});

// --- Story M4 ---

test('FR-M4-01 Edit opens a panel with labelled fields holding the current values and the characters left', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const form = await openEdit(page, 'Chicken casado');
    await expect(openPanel(page).getByRole('heading', { name: 'Edit Chicken casado' })).toBeVisible();
    const name = form.getByLabel('Name', { exact: true });
    await expect(name).toHaveValue('Chicken casado');
    await expect(name).toHaveAttribute('maxlength', '60');
    await expect(form.getByLabel('Description', { exact: true })).toHaveValue('Rice, beans, chicken, salad and plantain.');
    await expect(form.getByLabel('Description', { exact: true })).toHaveAttribute('maxlength', '300');
    await expect(form.getByLabel('Ingredients', { exact: true })).toHaveValue('rice, beans, chicken, salad, plantain');
    await expect(form.getByLabel('Price', { exact: true })).toHaveValue('4500');
    for (const tag of ['gluten free', 'nut free']) await expect(form.getByLabel(tag, { exact: true })).toBeChecked();
    for (const tag of ['vegan', 'vegetarian', 'spicy']) await expect(form.getByLabel(tag, { exact: true })).not.toBeChecked();
    await expect(form.getByRole('radio', { name: 'No' })).toBeChecked();
    await expect(form.locator('#name-count')).toHaveText('46 characters left');
    await expect(form.locator('#description-count')).toHaveText('259 characters left');
    await expect(name).toHaveAttribute('aria-describedby', /\bname-count\b/);
    await name.fill('Casado');
    await expect(form.locator('#name-count')).toHaveText('54 characters left');
    await expect(form.getByRole('button', { name: 'Save' })).toBeVisible();
    await expect(form.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });
});

test('FR-M4-02 FR-M4-14 Add dish opens the same fields empty, Contains nuts unanswered, and adds the dish', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const opener = page.locator('#add-dish');
    await opener.click();
    const form = editor(page);
    await expect(openPanel(page).getByRole('heading', { name: 'Add dish' })).toBeVisible();
    for (const label of ['Name', 'Description', 'Ingredients', 'Price', 'Stock left']) {
      await expect(form.getByLabel(label, { exact: true })).toHaveValue('');
    }
    await expect(form.getByRole('radio', { name: 'Yes' })).not.toBeChecked();
    await expect(form.getByRole('radio', { name: 'No' })).not.toBeChecked();
    await form.getByLabel('Name', { exact: true }).fill('Gallo pinto');
    await form.getByLabel('Description', { exact: true }).fill('Rice and black beans fried with onion and cilantro.');
    await form.getByLabel('Ingredients', { exact: true }).fill('rice, black beans, onion, cilantro');
    await form.getByLabel('Price', { exact: true }).fill('2,500');
    await form.getByLabel('Stock left', { exact: true }).fill('20');
    await form.getByRole('button', { name: 'Add dish' }).click();
    await expect(form.locator('.field-error')).toHaveText(['Choose Yes or No for Contains nuts']);
    await form.getByLabel('vegan', { exact: true }).check();
    await form.getByRole('radio', { name: 'No' }).check();
    await form.getByRole('button', { name: 'Add dish' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(row(page, 'Gallo pinto').locator('.dish-label')).toHaveText('On sale · 20 left');
    await expect(row(page, 'Gallo pinto').locator('.tag')).toHaveText(['vegan', 'vegetarian']);
    await expect(opener).toBeFocused();
    expect(posts.at(-1)).toEqual({
      fields: {
        name: 'Gallo pinto', description: 'Rice and black beans fried with onion and cilantro.',
        ingredients: 'rice, black beans, onion, cilantro', price: '2,500', tags: ['vegan', 'vegetarian'],
        containsNuts: false, stock: '20', endDate: null,
      },
    });
  });
});

test('FR-M4-11 FR-AX-02 every problem is named under its field, linked, typed values kept, focus on the first', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const form = await openEdit(page, 'Chicken casado');
    await form.getByLabel('Name', { exact: true }).fill('');
    await form.getByLabel('Price', { exact: true }).fill('4.5');
    await form.getByRole('radio', { name: 'Yes' }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form.locator('.field-error')).toHaveText([
      'Enter a name', 'Enter a price in whole colones from 1 to 999,999', NUTS_CONFLICT, NUTS_CONFLICT,
    ]);
    for (const [field, label] of [['name', 'Name'], ['price', 'Price']]) {
      const input = form.getByLabel(label, { exact: true });
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', new RegExp(`\\b${field}-error\\b`));
    }
    for (const id of ['tags', 'containsNuts']) {
      await expect(form.locator(`fieldset#${id}`)).toHaveAttribute('aria-describedby', new RegExp(`\\b${id}-error\\b`));
    }
    await expect(form.getByLabel('Price', { exact: true })).toHaveValue('4.5');
    await expect(form.getByRole('radio', { name: 'Yes' })).toBeChecked();
    await expect(form.getByLabel('Name', { exact: true })).toBeFocused();
    await expect(page.locator('#alert')).toContainText('Enter a name');
  });
});

test('FR-M4-12 a description with markup shows as text on menu admin and on the menu', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const form = await openEdit(page, 'Chicken casado');
    await form.getByLabel('Description', { exact: true }).fill('<b>Hot</b>');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(row(page, 'Chicken casado')).toContainText('<b>Hot</b>');
    await expect(page.locator('main b')).toHaveCount(0);
    await page.goto(s.baseUrl + '/');
    await expect(page.getByText('<b>Hot</b>')).toBeVisible();
    await expect(page.locator('main b')).toHaveCount(0);
  });
});

test('FR-M4-15 SC-010 clearing Contains nuts asks first: Keep warning sends nothing, Remove saves', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const form = await openEdit(page, 'Horchata');
    await form.getByLabel('Price', { exact: true }).fill('1400');
    await form.getByRole('radio', { name: 'No' }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    const box = confirmBox(page);
    await expect(box.getByRole('heading')).toHaveText('Remove Contains nuts from Horchata?');
    await expect(box.getByRole('button', { name: 'Keep warning' })).toBeFocused();
    await box.getByRole('button', { name: 'Keep warning' }).click();
    await expect(confirmBox(page)).toHaveCount(0);
    await expect(form.getByRole('radio', { name: 'Yes' })).toBeChecked();
    await expect(form.getByLabel('Price', { exact: true })).toHaveValue('1400');
    expect(posts).toHaveLength(0);
    await form.getByRole('radio', { name: 'No' }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await confirmBox(page).getByRole('button', { name: 'Remove' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(row(page, 'Horchata').locator('.nuts')).toHaveCount(0);
    await expect(row(page, 'Horchata').locator('.price')).toHaveText('₡1,400');
    expect(posts).toEqual([{ version: 1, changes: { price: '1400', containsNuts: false } }]);
  });
});

test('FR-M4-19 picking vegan checks vegetarian, and clearing vegetarian on a vegan dish asks first', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    let form = await openEdit(page, 'Chicken casado');
    await form.getByLabel('vegan', { exact: true }).check();
    await expect(form.getByLabel('vegetarian', { exact: true })).toBeChecked();
    await form.getByRole('button', { name: 'Cancel' }).click();
    form = await openEdit(page, 'Garden salad');
    const vegan = form.getByLabel('vegan', { exact: true });
    const vegetarian = form.getByLabel('vegetarian', { exact: true });
    await vegetarian.click(); // asks first, so it stays checked for now
    const box = confirmBox(page);
    await expect(box.getByRole('heading')).toHaveText('Remove vegan as well?');
    await expect(box.getByRole('button', { name: 'Keep both' })).toBeFocused();
    await box.getByRole('button', { name: 'Keep both' }).click();
    await expect(vegan).toBeChecked();
    await expect(vegetarian).toBeChecked();
    await vegetarian.click();
    await confirmBox(page).getByRole('button', { name: 'Remove both' }).click();
    await expect(vegan).not.toBeChecked();
    await expect(vegetarian).not.toBeChecked();
  });
});

test('FR-M5-14 Save with nothing changed sends nothing and closes the form', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const form = await openEdit(page, 'Chicken casado');
    await form.getByLabel('Price', { exact: true }).fill('4500');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(row(page, 'Chicken casado').getByRole('button', { name: 'Edit' })).toBeFocused();
    expect(posts).toHaveLength(0);
  });
});

test('FR-M5-10 FR-AX-03 a price save after elena saved the stock shows the conflict in the form, keeps 5200, and Save again saves', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const form = await openEdit(page, 'Fish casado');
    await apiSave(s, 'elena', 'M3', { stock: '0' });
    await form.getByLabel('Price', { exact: true }).fill('5200');
    await form.getByRole('button', { name: 'Save' }).click();
    const conflict = form.locator('.msg[data-kind="warning"]');
    await expect(conflict.locator('p')).toHaveText('Elena changed this dish at 11:30:');
    await expect(conflict.locator('li')).toHaveText(['stock 20 → 0']);
    await expect(page.locator('#alert')).toHaveText('Elena changed this dish at 11:30: stock 20 → 0');
    await expect(form.getByLabel('Price', { exact: true })).toHaveValue('5200');
    await nextPolls(page, 2);
    expect(posts).toHaveLength(1);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(row(page, 'Fish casado').locator('.price')).toHaveText('₡5,200');
    expect(posts[1]).toEqual({ version: 2, changes: { price: '5200' } });
  });
});

test('FR-AX-01 edit and add a dish with the keyboard only, and focus goes back on close', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    // Edit: change the price, then Escape closes with focus back on Edit.
    const edit = row(page, 'Chicken casado').getByRole('button', { name: 'Edit' });
    await tabTo(page, edit);
    await page.keyboard.press('Enter');
    await expect(editor(page).getByLabel('Name', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(openPanel(page)).toHaveCount(0);
    await expect(edit).toBeFocused();
    // Add: every field by keyboard.
    const opener = page.locator('#add-dish');
    await tabTo(page, opener);
    await page.keyboard.press('Enter');
    const form = editor(page);
    await expect(form.getByLabel('Name', { exact: true })).toBeFocused();
    await page.keyboard.type('Olla de carne');
    await tabTo(page, form.getByLabel('Description', { exact: true }));
    await page.keyboard.type('Beef and vegetable soup.');
    await tabTo(page, form.getByLabel('Ingredients', { exact: true }));
    await page.keyboard.type('beef, cassava, corn');
    await tabTo(page, form.getByLabel('Price', { exact: true }));
    await page.keyboard.type('3800');
    await tabTo(page, form.getByLabel('gluten free', { exact: true }));
    await page.keyboard.press('Space');
    await tabTo(page, form.getByRole('radio', { name: 'Yes' }));
    await page.keyboard.press('ArrowDown');
    await expect(form.getByRole('radio', { name: 'No' })).toBeChecked();
    await tabTo(page, form.getByLabel('Stock left', { exact: true }));
    await page.keyboard.type('12');
    await tabTo(page, form.getByRole('button', { name: 'Add dish' }));
    await page.keyboard.press('Enter');
    await expect(openPanel(page)).toHaveCount(0);
    await expect(row(page, 'Olla de carne').locator('.tag')).toHaveText(['gluten free']);
    await expect(opener).toBeFocused();
  });
});

// --- Story M6 ---

test('FR-M6-01 FR-AX-03 Add photo, Replace photo and Remove photo each save one POST with only the photo; Undo and Cancel send nothing', async ({ page }) => {
  await withServer(async (s) => {
    await addGallo(s);
    const posts = countPosts(page);
    await openAdmin(page, s);
    const jpeg = await photoFile(page);
    const png = await photoFile(page, { type: 'image/png', name: 'photo.png' });
    let form = await openEdit(page, 'Gallo pinto');
    const field = photoField(page);
    await expect(field.locator('legend')).toHaveText('Photo');
    await expect(field).toContainText('No photo');
    await expect(field.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);
    await pick(page, 'Add photo', jpeg);
    await photoShown(page, /^blob:/);
    await expect(photoNote(page)).toContainText(NOT_SAVED_YET);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    await expect(page.locator('#announce')).toHaveText('Saved');
    expect(posts).toHaveLength(1);
    expect(posts[0].version).toBe(1);
    expect(Object.keys(posts[0].changes)).toEqual(['photo']);
    expect(posts[0].changes.photo).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);

    form = await openEdit(page, 'Gallo pinto');
    await photoShown(page, /^\/photos\/\d+$/);
    await expect(field.getByRole('button', { name: 'Remove photo' })).toBeVisible();
    await expect(photoNote(page)).toHaveCount(0);
    await pick(page, 'Replace photo', png);
    await photoShown(page, /^blob:/);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts).toHaveLength(2);
    expect(posts[1].version).toBe(2);
    expect(Object.keys(posts[1].changes)).toEqual(['photo']);

    form = await openEdit(page, 'Gallo pinto');
    await field.getByRole('button', { name: 'Remove photo' }).click();
    await expect(field).toContainText('No photo');
    await expect(photoNote(page)).toContainText(NOT_SAVED_YET);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts[2]).toEqual({ version: 3, changes: { photo: null } });

    // Undo photo change puts the photo the form opened with back, and Save then sends nothing.
    form = await openEdit(page, 'Gallo pinto');
    await pick(page, 'Add photo', jpeg);
    await field.getByRole('button', { name: 'Undo photo change' }).click();
    await expect(field).toContainText('No photo');
    await expect(photoNote(page)).toHaveCount(0);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    // Cancel after a pick sends nothing and keeps no photo.
    form = await openEdit(page, 'Gallo pinto');
    await pick(page, 'Add photo', jpeg);
    await form.getByRole('button', { name: 'Cancel' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts).toHaveLength(3);
    await openEdit(page, 'Gallo pinto');
    await expect(field).toContainText('No photo');
  });
});

test('FR-M6-04 FR-M6-05 SC-013 a 4000 × 3000 JPEG arrives 1200 × 900 and an 800 × 600 PNG arrives 800 × 600', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    await savePhoto(page, 'Chicken casado', await photoFile(page, { width: 4000, height: 3000 }));
    const cookie = await signIn(s, 'luis');
    const photoOf = async () => (await (await staffFetch(s, '/api/staff/menu', { cookie })).json()).dishes.find((d) => d.code === 'M1').photo;
    let src = await photoOf();
    expect(await servedSize(page, src)).toEqual([1200, 900]);
    expect((await fetch(s.baseUrl + src)).headers.get('content-type')).toBe('image/jpeg');
    await savePhoto(page, 'Chicken casado', await photoFile(page, { type: 'image/png', name: 'photo.png' }));
    src = await photoOf();
    expect(await servedSize(page, src)).toEqual([800, 600]);
    expect((await fetch(s.baseUrl + src)).headers.get('content-type')).toBe('image/png');
  });
});

test('FR-M6-06 SC-013 FR-AX-03 a GIF, a renamed text file, a PNG still over 1 MB and a 413 are refused with the message, keeping the old photo', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    await savePhoto(page, 'Chicken casado');
    const noise = await photoFile(page, { width: 1200, height: 1200, type: 'image/png', noise: true, name: 'noise.png' });
    const text = { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('This is not a photo, only text with a .jpg name.') };
    const form = await openEdit(page, 'Chicken casado');
    const input = photoField(page).getByLabel('Replace photo', { exact: true });
    for (const file of [GIF, text, noise]) {
      await page.locator('#alert').evaluate((a) => (a.textContent = ''));
      await pick(page, 'Replace photo', file);
      await expect(photoField(page).locator('.field-error')).toHaveText(PHOTO_MSG);
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', /photo-error/);
      await expect(page.locator('#alert')).toHaveText(PHOTO_MSG);
      await photoShown(page, /^\/photos\/\d+$/);
      await expect(photoNote(page)).toHaveCount(0);
    }
    expect(posts).toHaveLength(1);
    // A 413 from the server shows the same message, and the picked photo stays in the form.
    await page.route(SAVE_ROUTE, (route) => route.fulfill({ status: 413, json: { reason: 'too_large' } }));
    await pick(page, 'Replace photo', await photoFile(page));
    await expect(photoField(page).locator('.field-error')).toHaveCount(0);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(photoField(page).locator('.field-error')).toHaveText(PHOTO_MSG);
    await expect(page.locator('#alert')).toHaveText(PHOTO_MSG);
    await photoShown(page, /^blob:/);
    expect(posts).toHaveLength(2);
  });
});

test('FR-M6-07 History shows Photo added, Photo replaced and Photo removed', async ({ page }) => {
  await withServer(async (s) => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');
    await apiSave(s, 'luis', 'M1', { photo: jpeg });
    await apiSave(s, 'luis', 'M1', { photo: jpeg });
    await apiSave(s, 'luis', 'M1', { photo: null });
    await openAdmin(page, s);
    await row(page, 'Chicken casado').getByRole('button', { name: 'History' }).click();
    await expect(openPanel(page).locator('li')).toHaveText([
      'Photo removed, Luis, 11:30', 'Photo replaced, Luis, 11:30', 'Photo added, Luis, 11:30', 'Added at setup',
    ]);
  });
});

test('FR-M6-08 FR-AX-03 a photo save after elena saved the price shows the conflict, keeps the photo, and Save again saves it', async ({ page }) => {
  await withServer(async (s) => {
    const code = await addGallo(s);
    const posts = countPosts(page);
    await openAdmin(page, s);
    const file = await photoFile(page);
    const form = await openEdit(page, 'Gallo pinto');
    await pick(page, 'Add photo', file);
    await apiSave(s, 'elena', code, { price: '2700' });
    await form.getByRole('button', { name: 'Save' }).click();
    const conflict = form.locator('.msg[data-kind="warning"]');
    await expect(conflict.locator('p')).toHaveText('Elena changed this dish at 11:30:');
    await expect(conflict.locator('li')).toHaveText(['price ₡2,500 → ₡2,700']);
    await expect(page.locator('#alert')).toHaveText('Elena changed this dish at 11:30: price ₡2,500 → ₡2,700');
    await photoShown(page, /^blob:/);
    await expect(photoNote(page)).toContainText(NOT_SAVED_YET);
    await nextPolls(page, 2);
    expect(posts).toHaveLength(1);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts).toHaveLength(2);
    expect(posts[1].version).toBe(2);
    expect(Object.keys(posts[1].changes)).toEqual(['photo']);
  });
});

test('FR-M6-09 FR-M6-10 FR-M6-11 FR-M6-12 SC-012 a menu opened before the save shows the photo after a reload, from this server, with the dish name', async ({ page }) => {
  await withServer(async (s) => {
    await addGallo(s);
    const elsewhere = [];
    const watch = (p) => p.on('request', (r) => {
      const u = new URL(r.url());
      if (u.origin !== s.baseUrl && u.protocol !== 'blob:' && u.protocol !== 'data:') elsewhere.push(r.url());
    });
    watch(page);
    const menu = await page.context().newPage();
    watch(menu);
    await menu.goto(s.baseUrl + '/');
    const card = (name) => menu.locator('article.dish', { has: menu.getByRole('heading', { name, exact: true }) });
    await expect(card('Gallo pinto')).toBeVisible();
    await expect(card('Gallo pinto').locator('img')).toHaveCount(0);
    const height = await card('Chicken casado').evaluate((e) => e.getBoundingClientRect().height);

    await openAdmin(page, s);
    await savePhoto(page, 'Gallo pinto');
    await menu.reload();
    const img = card('Gallo pinto').locator('.dish-photo img');
    await expect(img).toHaveAttribute('alt', 'Gallo pinto');
    await expect(img).toHaveAttribute('src', /^\/photos\/\d+$/);
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    await expect(card('Chicken casado').locator('img')).toHaveCount(0);
    expect(await card('Chicken casado').evaluate((e) => e.getBoundingClientRect().height)).toBe(height);

    await openEdit(page, 'Gallo pinto');
    await expect(photoField(page).locator('img')).toHaveAttribute('alt', 'Gallo pinto');
    expect(elsewhere).toEqual([]);
  });
});

test('FR-AX-01 Add photo, Replace photo, Remove photo and Undo photo change with the keyboard only', async ({ page }) => {
  await withServer(async (s) => {
    const posts = countPosts(page);
    await openAdmin(page, s);
    const file = await photoFile(page);
    // Playwright starts catching file choosers when the first listener is added; adding one now
    // means the first Enter can't come before that.
    page.on('filechooser', () => {});
    const chooseWith = (label) => test.step(`choose with ${label}`, async () => {
      await tabTo(page, photoField(page).getByLabel(label, { exact: true }));
      const chooser = page.waitForEvent('filechooser');
      await page.keyboard.press('Enter');
      await (await chooser).setFiles(file);
      await photoShown(page, /^blob:/);
    });
    const edit = row(page, 'Chicken casado').getByRole('button', { name: 'Edit' });
    await tabTo(page, edit);
    await page.keyboard.press('Enter');
    await chooseWith('Add photo');
    await tabTo(page, photoField(page).getByRole('button', { name: 'Undo photo change' }));
    await page.keyboard.press('Enter');
    await expect(photoField(page)).toContainText('No photo');
    await chooseWith('Add photo');
    await tabTo(page, editor(page).getByRole('button', { name: 'Save' }));
    await page.keyboard.press('Enter');
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts).toHaveLength(1);

    await tabTo(page, edit);
    await page.keyboard.press('Enter');
    await chooseWith('Replace photo');
    await tabTo(page, photoField(page).getByRole('button', { name: 'Undo photo change' }));
    await page.keyboard.press('Enter');
    await photoShown(page, /^\/photos\/\d+$/);
    await tabTo(page, photoField(page).getByRole('button', { name: 'Remove photo' }));
    await page.keyboard.press('Enter');
    await expect(photoField(page)).toContainText('No photo');
    await tabTo(page, editor(page).getByRole('button', { name: 'Save' }));
    await page.keyboard.press('Enter');
    await expect(openPanel(page)).toHaveCount(0);
    expect(posts).toHaveLength(2);
    expect(posts[1].changes).toEqual({ photo: null });
  });
});

async function liveRegions(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const text = (n) => (n.role?.value === 'StaticText'
    ? n.name.value
    : (n.childIds ?? []).map((id) => byId.get(id)).filter((c) => c && !c.ignored).map(text).join(''));
  return nodes.filter((n) => !n.ignored).flatMap((n) => {
    const live = n.properties?.find((p) => p.name === 'live')?.value.value;
    return live && live !== 'off' ? [`${live}: ${text(n)}`] : [];
  });
}

test('FR-AX-03 the open dish form exposes a refused change, a refused photo and a conflict to screen readers', async ({ page }) => {
  await withServer(async (s) => {
    await openAdmin(page, s);
    const form = await openEdit(page, 'Chicken casado');
    const exposed = (text) => expect.poll(() => liveRegions(page), { message: text }).toContain(`assertive: ${text}`);
    await form.getByLabel('Name', { exact: true }).fill('');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#alert')).toHaveText('Enter a name');
    await exposed('Enter a name');
    await pick(page, 'Add photo', GIF);
    await expect(page.locator('#alert')).toHaveText(PHOTO_MSG);
    await exposed(PHOTO_MSG);
    await form.getByLabel('Name', { exact: true }).fill('Chicken casado');
    await apiSave(s, 'elena', 'M1', { stock: '39' });
    await form.getByLabel('Price', { exact: true }).fill('4600');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#alert')).toHaveText('Elena changed this dish at 11:30: stock 40 → 39');
    await exposed('Elena changed this dish at 11:30: stock 40 → 39');
  });
});
