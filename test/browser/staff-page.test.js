// Every staff state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them"), then the story checks. The long-text set joins with 004.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, placeOrder, STAFF } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet } from './data-sets.js';

const STAFF_STATES = STATES.filter((s) => s.page === 'staff');

let server; // at MOMENT, with the demo set
let roles;
let apiCookie; // for reading the server clock

test.beforeAll(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: MOMENT });
  roles = await demoSet(server);
  apiCookie = await signIn(server, 'luis');
});

// The server clock keeps running from MOMENT; set it back so every time label on a screenshot
// reads as at MOMENT (005 data-model.md, Demo set: server clock 2026-11-30T17:30:00Z).
async function resetServerClock() {
  const { updated } = await (await staffFetch(server, '/api/staff/orders', { cookie: apiCookie })).json();
  await server.clock.advance(Date.parse(MOMENT) - Date.parse(updated.at));
}

test.afterAll(async () => {
  await server?.close();
  // A state with no setup can never be checked. (Each failing state also fails its own test.)
  const missing = STAFF_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`staff states never checked: ${missing.join(', ')}`);
});

// --- Helpers shared by the reach entries and the story checks ---

const ORDERS = '**/api/staff/orders?*';
const column = (page, status) => page.locator('section.column', { has: page.getByRole('heading', { name: new RegExp(`^${status}`) }) });
const card = (page, number) => page.locator('article.order-card', { has: page.getByRole('heading', { name: `#${number}`, exact: true }) });
const filter = (page, name) => page.getByRole('button', { name, exact: true });
const message = (page) => page.locator('#sign-in-message');

async function gotoStaff(page) {
  await page.goto(server.baseUrl + '/staff');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
}

async function fillSignIn(page, user = 'luis', password = STAFF[user].password) {
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

// Signs in through the page and waits for the board.
async function signInPage(page, user = 'luis') {
  await gotoStaff(page);
  await fillSignIn(page, user);
  await expect(page.locator('#fresh')).toContainText('Last update');
}

// Resolves when the page has had n more answers from the orders route.
function nextPolls(page, n = 1) {
  let left = n;
  return new Promise((resolve) => {
    const on = (res) => {
      if (res.url().includes('/api/staff/orders') && --left === 0) {
        page.off('response', on);
        resolve();
      }
    };
    page.on('response', on);
  });
}

// Answers the orders route with the real answer changed by edit(body, url). Anything but a 200
// (the page's first request, before sign-in, gets 401) goes through as it is.
async function editOrders(page, edit) {
  await page.route(ORDERS, async (route) => {
    const res = await route.fetch();
    if (res.status() !== 200) return route.fulfill({ response: res });
    route.fulfill({ response: res, json: edit(await res.json(), new URL(route.request().url())) });
  });
}

// Presses Tab until the locator has focus.
async function tabTo(page, locator) {
  for (let i = 0; i < 60; i++) {
    if (await locator.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control');
}

const WRONG = 'Wrong username or password';
const TOO_MANY = 'Too many tries. Wait 15 minutes.';
const ENDED = 'Your sign-in ended. Sign in again.';
const SIGNED_OUT = 'You signed out.';

// State name → async (page, { server, roles }) that opens /staff and brings it to that state.
// Each story phase (B1 to B4) adds its states.
const reach = {
  async 'Sign in'(page) {
    await gotoStaff(page);
  },
  async 'Sign-in refused'(page) {
    await gotoStaff(page);
    await fillSignIn(page, 'luis', 'not-the-password');
    await expect(message(page)).toHaveText(WRONG);
  },
  async 'Too many tries'(page) {
    await page.route('**/api/staff/sign-in', (route) => route.fulfill({ status: 429, json: { reason: 'too_many_tries' } }));
    await gotoStaff(page);
    await fillSignIn(page);
    await expect(message(page)).toHaveText(TOO_MANY);
  },
  async 'Sign-in ended'(page) {
    await signInPage(page);
    await page.context().clearCookies();
    await expect(message(page)).toHaveText(ENDED, { timeout: 5000 });
  },
  async 'Signed out'(page) {
    await signInPage(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(message(page)).toHaveText(SIGNED_OUT);
  },
  async Loading(page) {
    let first = true; // the page's first request finds no sign-in; every later one is held
    await page.route(ORDERS, (route) => {
      if (first) {
        first = false;
        return route.continue();
      }
    });
    await gotoStaff(page);
    await fillSignIn(page);
    await expect(page.locator('#orders .block[data-kind="loading"]')).toBeVisible();
  },
  async Board(page, { roles }) {
    await signInPage(page);
    await expect(card(page, roles.orders.received)).toBeVisible();
  },
  async 'Empty column'(page, { roles }) {
    await editOrders(page, (body) => ({ ...body, orders: body.orders.filter((o) => o.number === roles.orders.received) }));
    await signInPage(page);
    await expect(column(page, 'Preparing')).toContainText('No orders Preparing');
  },
  async 'Empty filter'(page) {
    await editOrders(page, (body, url) => (url.searchParams.get('filter') === 'collected' ? { ...body, orders: [] } : body));
    await signInPage(page);
    await filter(page, 'Collected').click();
    await expect(page.locator('#orders')).toContainText('No Collected orders');
  },
  async Stale(page, { roles }) {
    await signInPage(page);
    await expect(card(page, roles.orders.received)).toBeVisible();
    await page.route(ORDERS, (route) => route.abort());
    await expect(page.locator('#stale')).toHaveText('Updates stopped. Last update 11:30', { timeout: 5000 });
  },
};

for (const { state } of STAFF_STATES) {
  for (const width of WIDTHS) {
    test(`${state} at ${width}`, async ({ page }) => {
      guardRequests(page, server.baseUrl);
      await page.clock.setFixedTime(new Date(MOMENT));
      await page.setViewportSize({ width, height: 900 });
      if (!reach[state]) throw new Error(`no setup yet for staff state "${state}"`);
      await resetServerClock();
      await reach[state](page, { server, roles });
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      await checkState(page, { page: 'staff', state, width, set: 'demo' });
    });
  }
}

// --- Story B1 ---

test('FR-B1-02 the page has no sign-up link and no account control', async ({ page }) => {
  await gotoStaff(page);
  const controls = page.locator('a, button');
  for (const text of await controls.allTextContents()) expect(text).not.toMatch(/sign up|register|account|create|new user/i);
  await signInPage(page);
  for (const text of await controls.allTextContents()) expect(text).not.toMatch(/sign up|register|account|create|new user/i);
});

test('FR-B1-04 a wrong password shows "Wrong username or password", keeps the username and clears the password', async ({ page }) => {
  await gotoStaff(page);
  await fillSignIn(page, 'luis', 'not-the-password');
  await expect(message(page)).toHaveText(WRONG);
  await expect(page.getByLabel('Username')).toHaveValue('luis');
  await expect(page.getByLabel('Password')).toHaveValue('');
  await expect(page.locator('#orders article')).toHaveCount(0);
});

test('FR-B1-08 after sign-in Active is pressed and the Received, Preparing and Ready columns show', async ({ page }) => {
  await signInPage(page);
  await expect(filter(page, 'Active')).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Collected', 'Cancelled', 'All']) await expect(filter(page, name)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('section.column h2')).toHaveText([/^Received/, /^Preparing/, /^Ready/]);
});

test('FR-B1-13 a new order shows within 5 s, and a picked Cancelled filter stays pressed through the next poll', async ({ page }) => {
  await signInPage(page);
  const { number } = await placeOrder(server, [{ dishCode: 'M2', quantity: 1 }]);
  await expect(card(page, number)).toBeVisible({ timeout: 5000 });
  await filter(page, 'Cancelled').click();
  await nextPolls(page, 2);
  await expect(filter(page, 'Cancelled')).toHaveAttribute('aria-pressed', 'true');
  await expect(filter(page, 'Active')).toHaveAttribute('aria-pressed', 'false');
  await expect(card(page, number)).toHaveCount(0);
});

test('FR-B1-14 "Last update {time}" moves on each poll', async ({ page }) => {
  let polls = 0;
  await editOrders(page, (body) => ({ ...body, updated: { ...body.updated, label: `11:3${Math.min(++polls, 9)}` } }));
  await signInPage(page);
  const first = await page.locator('#fresh').textContent();
  await nextPolls(page);
  await expect(page.locator('#fresh')).not.toHaveText(first);
  await expect(page.locator('#fresh')).toHaveText(/^Last update 11:3\d$/);
});

test('FR-B1-15 FR-B1-16 SC-008 FR-AX-02 a failed poll keeps the board with "Updates stopped", and the next good one clears it with the current board', async ({ page }) => {
  await signInPage(page);
  const kept = card(page, roles.orders.received);
  await expect(kept).toBeVisible();
  const label = (await page.locator('#fresh').textContent()).replace('Last update ', '');

  await page.route(ORDERS, (route) => route.abort());
  await expect(page.locator('#stale')).toHaveText(`Updates stopped. Last update ${label}`, { timeout: 5000 });
  await expect(page.locator('#announce')).toHaveText(`Updates stopped. Last update ${label}`);
  await expect(kept).toBeVisible();

  const { number } = await placeOrder(server, [{ dishCode: 'M2', quantity: 1 }]);
  await page.unroute(ORDERS);
  await expect(card(page, number)).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#stale')).toBeHidden();
  await expect(page.locator('#announce')).toContainText(/Updates are back|New order/);
});

test('FR-AX-02 a new order on the board is announced in the polite region', async ({ page }) => {
  await signInPage(page);
  await expect(page.locator('#announce')).toHaveAttribute('aria-live', 'polite');
  const { number } = await placeOrder(server, [{ dishCode: 'M2', quantity: 1 }]);
  await expect(page.locator('#announce')).toHaveText(`New order #${number}`, { timeout: 5000 });
});

test('FR-B1-17 Sign out shows "You signed out." and the next orders request gets 401', async ({ page }) => {
  await signInPage(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(message(page)).toHaveText(SIGNED_OUT);
  await expect(page.locator('#orders article')).toHaveCount(0);
  const status = await page.evaluate(() => fetch('/api/staff/orders').then((r) => r.status));
  expect(status).toBe(401);
});

test('FR-AX-03 column headings and cards show the status as text', async ({ page }) => {
  await signInPage(page);
  for (const status of ['Received', 'Preparing', 'Ready']) {
    await expect(column(page, status).locator('h2 .status')).toHaveText(status);
  }
  await expect(card(page, roles.orders.received).locator('.status')).toHaveText('Received');
});

test('FR-AX-01 sign in, the filters and Sign out with the keyboard only', async ({ page }) => {
  await gotoStaff(page);
  await tabTo(page, page.getByLabel('Username'));
  await page.keyboard.type('luis');
  await page.keyboard.press('Tab');
  await page.keyboard.type(STAFF.luis.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('#fresh')).toContainText('Last update');

  await tabTo(page, filter(page, 'Collected'));
  await page.keyboard.press('Enter');
  await expect(filter(page, 'Collected')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(filter(page, 'Cancelled')).toHaveAttribute('aria-pressed', 'true');

  await tabTo(page, page.getByRole('button', { name: 'Sign out' }));
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText(SIGNED_OUT);
  await expect(page.getByRole('heading', { name: /sign in/i })).toBeFocused();
});
