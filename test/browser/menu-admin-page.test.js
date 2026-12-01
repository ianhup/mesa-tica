// Every menu admin state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them"), then the story checks. The long-text pass is 004 T222.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, setDish, placeTracked, openDb, STAFF } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet } from './data-sets.js';

const ADMIN_STATES = STATES.filter((s) => s.page === 'menu-admin');

let server; // at MOMENT, with the demo set; the state loop only reads it
let roles;
let apiCookie; // for reading the server clock

test.beforeAll(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: MOMENT });
  roles = await demoSet(server);
  apiCookie = await signIn(server, 'luis');
});

// The server clock keeps running from MOMENT; set it back so every label reads as at MOMENT.
async function resetServerClock() {
  const { updated } = await (await staffFetch(server, '/api/staff/orders', { cookie: apiCookie })).json();
  await server.clock.advance(Date.parse(MOMENT) - Date.parse(updated.at));
}

test.afterAll(async () => {
  await server?.close();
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

// States that save for real get their own server with the demo set, so the shared one never changes.
const FRESH = new Set(['Saved', 'Stock changed by orders', 'Still marked sold out']);
const spare = [];
async function demoServer() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const s = await startServer({ dataDir, now: MOMENT });
  spare.push(s);
  return { server: s, roles: await demoSet(s) };
}
test.afterEach(async () => {
  while (spare.length) await spare.pop().close();
});

// Counts the saves the page sends (SC-008, FR-M5-14).
function countPosts(page) {
  const posts = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/api\/staff\/menu\//.test(new URL(req.url()).pathname)) posts.push(req.postDataJSON());
  });
  return posts;
}

const SAVED = 'Saved';
const STILL = 'Still marked sold out. Press Back in stock to sell it.';
const STOCK_FORMAT = 'Enter a whole number from 0 to 999';
const STOCK_REQUIRED = 'How many are left? Enter a number from 1 to 999';
const SAVE_ROUTE = '**/api/staff/menu/*';
const stockField = (r) => r.getByLabel('Stock left', { exact: true });
const saveStock = (r) => r.locator('form.stock-form').getByRole('button', { name: 'Save' });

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
  async List(page, { server }) {
    await openAdmin(page, server);
    await expect(page.locator('li.dish-row')).toHaveCount(12);
  },
  async 'On sale'(page, { server, roles }) {
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.plain.name).locator('.dish-label')).toHaveText('On sale · 38 left');
    await row(page, roles.dishes.plain.name).scrollIntoViewIfNeeded();
  },
  async 'Sold out, marked'(page, { server, roles }) {
    await openAdmin(page, server);
    await expect(row(page, roles.dishes.soldOut.name).locator('.dish-label')).toHaveText('Sold out · marked by staff · 20 left');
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
    await expect(r.locator('.dish-label')).toHaveText('Sold out · marked by staff · 38 left');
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
    await openAdmin(page, server);
    const r = row(page, roles.dishes.soldOut.name);
    await stockField(r).fill('25');
    await saveStock(r).click();
    await expect(r.locator('.stock-note')).toHaveText(STILL);
  },
};

for (const { state } of ADMIN_STATES) {
  for (const width of WIDTHS) {
    test(`${state} at ${width}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(MOMENT));
      await page.setViewportSize({ width, height: 900 });
      if (!reach[state]) throw new Error(`no setup yet for menu admin state "${state}"`);
      const target = FRESH.has(state) ? await demoServer() : { server, roles };
      guardRequests(page, target.server.baseUrl);
      if (!FRESH.has(state)) await resetServerClock();
      await reach[state](page, target);
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      await checkState(page, { page: 'menu-admin', state, width, set: 'demo' });
    });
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
