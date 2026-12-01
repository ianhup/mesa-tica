// Every tracking state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them"), then the story checks. The long-text set joins with 004.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, placeTracked, moveOrder } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet } from './data-sets.js';

const TRACKING_STATES = STATES.filter((s) => s.page === 'tracking');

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
// reads as at MOMENT (005 data-model.md, Demo set).
async function resetServerClock() {
  const { updated } = await (await staffFetch(server, '/api/staff/orders', { cookie: apiCookie })).json();
  await server.clock.advance(Date.parse(MOMENT) - Date.parse(updated.at));
}

test.afterAll(async () => {
  await server?.close();
  // A state with no setup can never be checked. (Each failing state also fails its own test.)
  const missing = TRACKING_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`tracking states never checked: ${missing.join(', ')}`);
});

// State name → async (page, { server, roles }) that opens /track/… and brings it to that state.
// Each story phase (C1 to C5) adds its states.
const reach = {};

for (const { state } of TRACKING_STATES) {
  for (const width of WIDTHS) {
    test(`${state} at ${width}`, async ({ page }) => {
      guardRequests(page, server.baseUrl);
      await page.clock.setFixedTime(new Date(MOMENT));
      await page.setViewportSize({ width, height: 900 });
      if (!reach[state]) throw new Error(`no setup yet for tracking state "${state}"`);
      await resetServerClock();
      await reach[state](page, { server, roles });
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      await checkState(page, { page: 'tracking', state, width, set: 'demo' });
    });
  }
}

// --- Helpers shared by the reach entries and the story checks ---

const TRACK = '**/api/track/**';
const statusLabel = (page) => page.locator('.status.status-lg');
const orderCard = (page) => page.locator('section.order');
const NOT_VALID = 'This link is not valid';

// Opens /track/<path> and waits for the order or a block.
async function gotoTrack(page, path) {
  await page.goto(`${server.baseUrl}/track/${path}`);
}

// Opens a demo order's link and waits for its status.
async function openOrder(page, role) {
  await gotoTrack(page, roles.tracking[role]);
  await expect(statusLabel(page)).toBeVisible();
}

// A token with one character changed.
const changed = (token) => (token[0] === 'A' ? 'B' : 'A') + token.slice(1);

// --- Story C1 ---

reach.Loading = async (page) => {
  await page.route(TRACK, () => {}); // held: never answered
  await gotoTrack(page, roles.tracking.received);
  await expect(page.locator('.block[data-kind="loading"]')).toHaveText('Loading your order…');
};
reach['Link not valid'] = async (page) => {
  await gotoTrack(page, changed(roles.tracking.received));
  await expect(page.locator('main')).toContainText(NOT_VALID);
};
reach.Received = async (page) => {
  await openOrder(page, 'received');
  await expect(statusLabel(page)).toHaveText('Received');
};

test('FR-C1-01 a fresh browser with no cookies opens the order from its link', async ({ browser }) => {
  const context = await browser.newContext();
  try {
    expect(await context.cookies()).toEqual([]);
    const page = await context.newPage();
    await openOrder(page, 'received');
    await expect(orderCard(page)).toContainText(`#${roles.orders.received}`);
  } finally {
    await context.close();
  }
});

test('FR-C1-03 the page shows the number, time placed, lines, total and status', async ({ page }) => {
  await resetServerClock();
  await openOrder(page, 'received');
  const card = orderCard(page);
  await expect(card.getByRole('heading')).toHaveText(`Order #${roles.orders.received}`);
  await expect(card).toContainText('Placed 11:30');
  await expect(card.locator('li')).toHaveText(['1 × Chicken casado', '1 × Cheese empanada', '2 × Iced tea']);
  await expect(card).toContainText('₡7,900');
  await expect(statusLabel(page)).toHaveText('Received');
  await expect(statusLabel(page)).toHaveAttribute('data-status', 'Received');
});

test('FR-C1-06 a missing, wrong, changed or cut-short token shows "This link is not valid" and no order data', async ({ page }) => {
  const token = roles.tracking.received;
  for (const path of ['', '1', changed(token), token.slice(0, -1)]) {
    await gotoTrack(page, path);
    const main = page.locator('main');
    await expect(main).toContainText(NOT_VALID);
    await expect(main).toContainText('confirmation');
    const text = await page.locator('body').textContent();
    for (const bit of [`#${roles.orders.received}`, 'Chicken casado', 'Iced tea', '₡', 'Received', 'Placed']) {
      expect(text, `/track/${path}`).not.toContain(bit);
    }
    await expect(page.locator('.status')).toHaveCount(0);
  }
});

// --- Story C2 ---

const stale = (page) => page.locator('#stale');
const outOfDate = (page) => page.locator('.status-area .out-of-date');
const fresh = (page) => page.locator('p.fresh');
const announce = (page) => page.locator('#announce');
const CANT_LOAD = "Can't load your order right now. Trying again.";
const UNAVAILABLE = /^Updates unavailable\. Last checked \d\d:\d\d:\d\d$/;

reach["Can't load"] = async (page) => {
  await page.route(TRACK, (route) => route.abort());
  await gotoTrack(page, roles.tracking.received);
  await expect(page.locator('main')).toContainText(CANT_LOAD);
};
reach.Stale = async (page) => {
  await openOrder(page, 'received');
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toHaveText(UNAVAILABLE, { timeout: 5000 });
  await expect(outOfDate(page)).toHaveText('May be out of date');
};

// A fresh order of the server's own, so the demo orders stay as they are.
async function freshOrder(page) {
  const order = await placeTracked(server);
  await page.goto(`${server.baseUrl}/track/${order.token}`);
  await expect(statusLabel(page)).toBeVisible();
  return order;
}

// Every GET to /api/track/: when it started and ended, and the most that were out at once.
function countChecks(page) {
  const log = { starts: [], ends: [], most: 0, out: 0 };
  const isCheck = (req) => req.method() === 'GET' && req.url().includes('/api/track/');
  page.on('request', (req) => {
    if (!isCheck(req)) return;
    log.starts.push(Date.now());
    log.most = Math.max(log.most, ++log.out);
  });
  const end = (req) => {
    if (!isCheck(req)) return;
    log.out--;
    log.ends.push(Date.now());
  };
  page.on('requestfinished', end);
  page.on('requestfailed', end);
  return log;
}

// Logs, in DOM order, each render of the order ("render Ready") and each show or clear of the warning.
async function watchPage(page) {
  await page.evaluate(() => {
    window.__log = [];
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.target.id === 'stale' && r.attributeName === 'hidden') window.__log.push(r.target.hidden ? 'clear' : 'stale');
        if (r.type === 'childList' && r.target.id === 'view') {
          window.__log.push(`render ${document.querySelector('.status-lg')?.textContent ?? ''}`.trim());
        }
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  });
}
const pageLog = (page) => page.evaluate(() => window.__log);

// Pauses the page clock just after now; nothing fires until runFor.
async function pause(page) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10);
}

// Holds every check until release() is called.
async function holdChecks(page) {
  let release;
  const gate = new Promise((r) => (release = r));
  let seen = 0;
  await page.route(TRACK, async (route) => {
    seen++;
    await gate;
    await route.continue().catch(() => {});
  });
  return { release, seen: () => seen };
}

test('FR-C2-01 a check goes out about every 2 s with no action, never two at once', async ({ page }) => {
  const log = countChecks(page);
  await freshOrder(page);
  await page.waitForTimeout(7000);
  expect(log.starts.length).toBeGreaterThanOrEqual(4);
  expect(log.most).toBe(1);
  for (let i = 1; i < log.starts.length; i++) {
    const wait = log.starts[i] - log.ends[i - 1];
    expect(wait).toBeGreaterThan(1800);
    expect(wait).toBeLessThan(2600);
  }
});

test('FR-C2-02 a staff move shows within 5 s with no reload', async ({ page }) => {
  const { number } = await freshOrder(page);
  await page.evaluate(() => (window.__sameDocument = true));
  await moveOrder(server, apiCookie, number, 'Preparing');
  await expect(statusLabel(page)).toHaveText('Preparing', { timeout: 5000 });
  expect(await page.evaluate(() => window.__sameDocument)).toBe(true);
});

test('FR-C2-03 "Last checked {time}" moves on with each good check', async ({ page }) => {
  await freshOrder(page);
  await expect(fresh(page)).toHaveText(/^Last checked \d\d:\d\d:\d\d$/);
  const first = await fresh(page).textContent();
  await expect(fresh(page)).not.toHaveText(first, { timeout: 5000 });
  await expect(fresh(page)).toHaveText(/^Last checked \d\d:\d\d:\d\d$/);
});

test('FR-C2-04 a check that never answers fails after 5 s', async ({ page }) => {
  await page.clock.install({ time: new Date(MOMENT) });
  await freshOrder(page);
  await pause(page);
  const held = await holdChecks(page);
  for (let i = 0; i < 30 && !held.seen(); i++) await page.clock.runFor(100);
  expect(held.seen()).toBe(1);
  await page.clock.runFor(4800);
  await page.waitForTimeout(300);
  await expect(stale(page)).toBeHidden();
  await page.clock.runFor(300);
  await expect(stale(page)).toHaveText(UNAVAILABLE);
  held.release();
});

test('FR-C2-04 with every answer held 4 s and the page in view, the warning never shows', async ({ page }) => {
  await freshOrder(page);
  await watchPage(page);
  const log = countChecks(page);
  await page.route(TRACK, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => {});
  });
  await page.waitForTimeout(14000);
  expect(log.ends.length).toBeGreaterThanOrEqual(2);
  expect(await pageLog(page)).not.toContain('stale');
  await expect(stale(page)).toBeHidden();
});

test('FR-C2-05 FR-AX-02 failed checks keep the status with "Updates unavailable" and "May be out of date", announced', async ({ page }) => {
  await freshOrder(page);
  await expect(announce(page)).toHaveAttribute('aria-live', 'polite');
  const label = (await fresh(page).textContent()).replace('Last checked ', '');
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  const shown = (await fresh(page).textContent()).replace('Last checked ', '');
  expect(shown >= label).toBe(true);
  await expect(stale(page)).toHaveText(`Updates unavailable. Last checked ${shown}`);
  await expect(outOfDate(page)).toHaveText('May be out of date');
  await expect(statusLabel(page)).toHaveText('Received');
  await expect(announce(page)).toHaveText(`Updates unavailable. Last checked ${shown}`);
});

test('FR-C2-06 FR-C2-07 FR-AX-02 after the gap, the current order shows first, then the warning clears', async ({ page }) => {
  const { number } = await freshOrder(page);
  await watchPage(page);
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  await moveOrder(server, apiCookie, number, 'Preparing', 'Ready');
  await page.unroute(TRACK);
  const held = await holdChecks(page);
  await expect.poll(held.seen, { timeout: 5000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await expect(stale(page)).toBeVisible();
  await expect(statusLabel(page)).toHaveText('Received');
  held.release();
  await expect(stale(page)).toBeHidden({ timeout: 5000 });
  await expect(statusLabel(page)).toHaveText('Ready');
  const log = await pageLog(page);
  const after = log.slice(log.lastIndexOf('stale') + 1);
  expect(after.slice(0, 2)).toEqual(['render Ready', 'clear']);
  await expect(announce(page)).toContainText('Your order is now Ready');
  await expect(announce(page)).toContainText('Updates are back');
});

test('spec C2 scenario 5 a good check then a failed one brings the warning back with the new time', async ({ page }) => {
  await freshOrder(page);
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  const first = await stale(page).textContent();
  await page.unroute(TRACK);
  await expect(stale(page)).toBeHidden({ timeout: 5000 });
  await page.waitForTimeout(1100); // the next good check is labelled at least a second later
  await expect(fresh(page)).not.toHaveText(first.replace('Updates unavailable. ', ''), { timeout: 5000 });
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  const again = await stale(page).textContent();
  expect(again).not.toBe(first);
  expect(again).toBe(`Updates unavailable. ${await fresh(page).textContent()}`);
});

test('edge case a status that skips steps while offline shows only the newest one', async ({ page }) => {
  const { number } = await freshOrder(page);
  await moveOrder(server, apiCookie, number, 'Preparing');
  await expect(statusLabel(page)).toHaveText('Preparing', { timeout: 5000 });
  await watchPage(page);
  await page.route(TRACK, (route) => route.abort());
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  await moveOrder(server, apiCookie, number, 'Ready', 'Collected');
  await page.unroute(TRACK);
  await expect(statusLabel(page)).toHaveText('Collected', { timeout: 5000 });
  expect(await pageLog(page)).not.toContain('render Ready');
});

test('FR-C2-08 a failed first check shows "Can\'t load", never "not valid", and the order once a check works', async ({ page }) => {
  let first = true;
  await page.route(TRACK, (route) => {
    if (first) {
      first = false;
      return route.abort();
    }
    return route.continue();
  });
  const { token } = await placeTracked(server);
  await page.goto(`${server.baseUrl}/track/${token}`);
  await expect(page.locator('main')).toContainText(CANT_LOAD);
  await expect(page.locator('main')).not.toContainText(NOT_VALID);
  await expect(statusLabel(page)).toHaveText('Received', { timeout: 5000 });
  await expect(page.locator('main')).not.toContainText(CANT_LOAD);
});

test('FR-C2-09 back from the background after 11 minutes: the warning at once, a check right away, cleared only when it works', async ({ page }) => {
  await page.clock.install({ time: new Date(MOMENT) });
  await freshOrder(page);
  await pause(page);
  const held = await holdChecks(page);
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + 11 * 60e3);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(stale(page)).toHaveText(UNAVAILABLE);
  await expect.poll(held.seen).toBe(1);
  await page.waitForTimeout(300);
  await expect(stale(page)).toBeVisible();
  held.release();
  await expect(stale(page)).toBeHidden();
});

test('research R5 a 404 stops the checks', async ({ page }) => {
  await freshOrder(page);
  await page.route(TRACK, (route) => route.fulfill({ status: 404, json: { reason: 'not_found' } }));
  await expect(page.locator('main')).toContainText(NOT_VALID, { timeout: 5000 });
  const log = countChecks(page);
  await page.waitForTimeout(4500);
  expect(log.starts.length).toBe(0);
});

test('research R5 checks go on after Collected and Cancelled', async ({ page }) => {
  for (const role of ['collected', 'cancelled']) {
    const log = countChecks(page);
    await openOrder(page, role);
    await page.waitForTimeout(4500);
    expect(log.starts.length, role).toBeGreaterThanOrEqual(3);
    page.removeAllListeners('request');
  }
});

test('SC-002 SC-006 over 20 cut-and-restore rounds, the warning shows within 5 s and clears with the current status within 5 s', async ({ page }) => {
  await page.clock.install({ time: new Date(MOMENT) });
  const { number } = await freshOrder(page);
  await pause(page);
  const moves = { 5: 'Preparing', 10: 'Ready', 15: 'Collected' };
  let status = 'Received';
  for (let round = 1; round <= 20; round++) {
    await page.route(TRACK, (route) => route.abort());
    await page.clock.runFor(2500); // the next check goes out within 2 s and fails
    await expect(stale(page), `round ${round}`).toBeVisible();
    if (moves[round]) {
      status = moves[round];
      await moveOrder(server, apiCookie, number, status);
    }
    await page.unroute(TRACK);
    await page.clock.runFor(2500);
    await expect(stale(page), `round ${round}`).toBeHidden();
    await expect(statusLabel(page), `round ${round}`).toHaveText(status);
  }
});

test('FR-AX-02 a status change is announced once, only when the status differs', async ({ page }) => {
  const { number } = await freshOrder(page);
  await moveOrder(server, apiCookie, number, 'Preparing');
  await expect(announce(page)).toHaveText('Your order is now Preparing.', { timeout: 5000 });
  await page.evaluate(() => (document.getElementById('announce').textContent = ''));
  const log = countChecks(page);
  await expect.poll(() => log.ends.length, { timeout: 7000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(200);
  await expect(announce(page)).toHaveText('');
});
