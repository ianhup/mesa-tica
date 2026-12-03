// Every tracking state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them") with the demo set and the long-text set, then the story checks.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, openDb, signIn, staffFetch, placeTracked, moveOrder } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet, longTextSet } from './data-sets.js';

const TRACKING_STATES = STATES.filter((s) => s.page === 'tracking');
const SETS = { demo: demoSet, long: longTextSet };

// The server, roles and cookie of the set in use: the demo set, except in the long pass.
let server; // at MOMENT
let roles;
let apiCookie; // for reading the server clock
const shared = {}; // set → { server, roles, apiCookie }
const use = (set) => ({ server, roles, apiCookie } = shared[set]);

test.beforeAll(async () => {
  for (const [set, fill] of Object.entries(SETS)) {
    const dataDir = makeDataDir();
    runSetup(dataDir);
    const s = await startServer({ dataDir, now: MOMENT });
    shared[set] = { server: s, roles: await fill(s), apiCookie: await signIn(s, 'luis') };
    // The story checks place many fresh orders on this one server; the seed stock (S2 25, M1 40)
    // runs out. The tracking page never shows stock, so this changes nothing on any screenshot.
    const db = openDb(dataDir);
    db.exec('UPDATE Dish SET stock = 999');
    db.close();
  }
  use('demo');
});
test.beforeEach(() => use('demo'));

// The server clock keeps running from MOMENT; set it back so every time label on a screenshot
// reads as at MOMENT (005 data-model.md, Demo set). Read through the tracking API, which needs no
// session, so it works after a test has moved the clock past the end of luis's.
async function resetServerClock() {
  const { checked } = await (await fetch(`${server.baseUrl}/api/track/${roles.tracking.received}`)).json();
  await server.clock.advance(Date.parse(MOMENT) - Date.parse(checked.at));
}

test.afterAll(async () => {
  for (const { server: s } of Object.values(shared)) await s.close();
  // Every state runs at both widths with both sets; a state with no setup can never be checked.
  // (Each failing state also fails its own test.)
  const missing = TRACKING_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`tracking states never checked at 1280 and 390 with the demo and long sets: ${missing.join(', ')}`);
});

// State name → async (page, { server, roles }) that opens /track/… and brings it to that state.
// Each story phase (C1 to C5) adds its states.
const reach = {};

// In the long pass the reach entries and their helpers run on the long server and its roles:
// #99995 to #99999, the 200-character note and the 200-character reason with a 60-character word.
for (const set of Object.keys(SETS)) {
  for (const { state } of TRACKING_STATES) {
    for (const width of WIDTHS) {
      test(`${state} at ${width}${set === 'demo' ? '' : ' (long text)'}`, async ({ page }) => {
        use(set);
        guardRequests(page, server.baseUrl);
        await page.clock.setFixedTime(new Date(MOMENT));
        await page.setViewportSize({ width, height: 900 });
        if (!reach[state]) throw new Error(`no setup yet for tracking state "${state}"`);
        await resetServerClock();
        await reach[state](page, { server, roles });
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        await checkState(page, { page: 'tracking', state, width, set });
      });
    }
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

// --- Story C3 ---

const statusArea = (page) => page.locator('section.status-area');
const steps = (page) => page.locator('ol.steps li');
const STEPS = ['Received', 'Preparing', 'Ready', 'Collected'];
// FR-C3-01: the words and the time line for each status (contracts/tracking-api.md).
const WORDS = {
  Received: 'The restaurant has your order and will start it soon',
  Preparing: 'The kitchen is working on your meal',
  Ready: 'Your order is ready for pickup',
  Collected: 'You picked up your order. Enjoy your meal',
  Cancelled: 'The restaurant cancelled your order',
};
const TIME_LINE = {
  Received: (o) => `Placed ${o.placed.label}`,
  Preparing: (o) => `Preparing since ${o.statusTime.label}`,
  Ready: (o) => `Ready since ${o.statusTime.label}`,
  Collected: (o) => `Collected at ${o.statusTime.label}`,
  Cancelled: (o) => `Cancelled at ${o.statusTime.label}`,
};
const ROLE = { Received: 'received', Preparing: 'preparing', Ready: 'ready', Collected: 'collected', Cancelled: 'cancelled' };
const answer = async (role) => (await fetch(`${server.baseUrl}/api/track/${roles.tracking[role]}`)).json();

for (const status of ['Preparing', 'Ready', 'Collected', 'Cancelled']) {
  reach[status] = async (page) => {
    await openOrder(page, ROLE[status]);
    await expect(statusLabel(page)).toHaveText(status);
  };
}

test('FR-C3-01 FR-AX-03 each status shows its word, its explanation and its time line', async ({ page }) => {
  for (const [status, role] of Object.entries(ROLE)) {
    await resetServerClock();
    const o = await answer(role);
    await openOrder(page, role);
    await expect(statusLabel(page), status).toHaveText(status);
    await expect(statusArea(page).locator('.explain'), status).toHaveText(WORDS[status]);
    await expect(statusArea(page).locator('.since'), status).toHaveText(TIME_LINE[status](o));
  }
});

test('FR-C3-02 Ready shows the pickup words, the number large, the instructions and "Pay at pickup"', async ({ page }) => {
  const o = await answer('ready');
  await openOrder(page, 'ready');
  const area = statusArea(page);
  await expect(area).toContainText('Your order is ready for pickup');
  await expect(area.locator('.order-number')).toHaveText(`#${roles.orders.ready}`);
  const sizes = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.fontSize = 'var(--text-3xl)';
    document.body.append(probe);
    const want = getComputedStyle(probe).fontSize;
    probe.remove();
    return { want, got: getComputedStyle(document.querySelector('.status-area .order-number')).fontSize };
  });
  expect(sizes.got).toBe(sizes.want);
  await expect(area.locator('.instructions')).toHaveText(o.pickupInstructions);
  await expect(area.locator('.pay')).toHaveText('Pay at pickup: ₡2,800');
});

test('FR-C3-03 no pickup instructions on the other statuses', async ({ page }) => {
  for (const role of ['received', 'preparing', 'collected', 'cancelled']) {
    await openOrder(page, role);
    await expect(page.locator('.instructions'), role).toHaveCount(0);
    await expect(page.locator('main'), role).not.toContainText('Pay at pickup');
    await expect(page.locator('main'), role).not.toContainText('pickup counter');
  }
});

test('FR-C3-04 Cancelled shows the reason quoted and the contact', async ({ page }) => {
  const o = await answer('cancelled');
  await openOrder(page, 'cancelled');
  await expect(statusArea(page).locator('blockquote.reason')).toHaveText(o.cancellationReason);
  await expect(statusArea(page).locator('.contact')).toContainText(o.contact);
});

test('FR-C3-05 a reason with <b> and a URL makes no b or a element', async ({ page }) => {
  const reason = 'Sorry <b>bold</b> see https://example.com <a href="https://example.com">here</a>';
  const order = await placeTracked(server);
  await moveOrder(server, apiCookie, order.number, ['Cancelled', reason]);
  await page.goto(`${server.baseUrl}/track/${order.token}`);
  await expect(page.locator('blockquote.reason')).toHaveText(reason);
  await expect(page.locator('main b')).toHaveCount(0);
  await expect(page.locator('main a')).toHaveCount(0);
});

test('research R8 the steps follow the status, all done on Collected, none on Cancelled', async ({ page }) => {
  for (const [status, role] of Object.entries(ROLE)) {
    await openOrder(page, role);
    if (status === 'Cancelled') {
      await expect(page.locator('ol.steps')).toHaveCount(0);
      continue;
    }
    // The word beside each icon; the screen-reader text is 005's FR-D4-03.
    await expect(steps(page).locator('[aria-hidden="true"]'), status).toHaveText(STEPS);
    const at = STEPS.indexOf(status);
    for (const [i, name] of STEPS.entries()) {
      const want = status === 'Collected' || i < at ? 'done' : i === at ? 'current' : 'todo';
      const li = steps(page).nth(i);
      await expect(li, `${status}: ${name}`).toHaveAttribute('data-step', want);
      if (want === 'current') await expect(li).toHaveAttribute('aria-current', 'step');
      else await expect(li).not.toHaveAttribute('aria-current');
    }
  }
});

test('FR-C1-09 FR-AX-03 each status label holds the status as text, and no staff name is on the page', async ({ page }) => {
  for (const [status, role] of Object.entries(ROLE)) {
    await openOrder(page, role);
    await expect(statusLabel(page)).toHaveText(status);
    const text = await page.locator('body').textContent();
    for (const name of ['Luis', 'luis', 'Elena', 'elena']) expect(text, `${status}: ${name}`).not.toContain(name);
  }
});

// --- Story C4 ---

const gotItButton = (page) => page.getByRole('button', { name: 'I got it' });
const thanks = (page) => page.locator('.thanks');
const alertRegion = (page) => page.locator('#alert');
const THANKS = /^Thanks\. You said you got it at \d\d:\d\d\. The restaurant will mark it collected\.$/;
const NOT_SENT = 'Not sent. Try again.';
const isGet = (route) => route.request().method() === 'GET';

// A fresh Ready order like the demo one (2 × S2), so the demo orders stay as they are.
async function freshReady(page) {
  const order = await placeTracked(server, [{ dishCode: 'S2', quantity: 2 }]);
  await moveOrder(server, apiCookie, order.number, 'Preparing', 'Ready');
  await page.goto(`${server.baseUrl}/track/${order.token}`);
  await expect(statusLabel(page)).toHaveText('Ready');
  return order;
}

reach['Ready, tapped'] = async (page) => {
  await freshReady(page);
  await gotItButton(page).click();
  await expect(thanks(page)).toHaveText(THANKS);
};
reach['Not sent'] = async (page) => {
  await openOrder(page, 'ready');
  await page.route(TRACK, (route) => (isGet(route) ? route.continue() : route.abort()));
  await gotItButton(page).click();
  await expect(page.locator('main')).toContainText(NOT_SENT);
};

test('FR-C4-01 "I got it" shows only on Ready', async ({ page }) => {
  for (const [status, role] of Object.entries(ROLE)) {
    await openOrder(page, role);
    await expect(gotItButton(page), status).toHaveCount(status === 'Ready' ? 1 : 0);
  }
});

test('FR-C4-04 FR-AX-02 the tap shows the thanks line in place of the button, focused and announced; the status stays Ready', async ({ page }) => {
  const { number } = await freshReady(page);
  await gotItButton(page).click();
  await expect(thanks(page)).toHaveText(THANKS);
  await expect(gotItButton(page)).toHaveCount(0);
  await expect(statusLabel(page)).toHaveText('Ready');
  await expect(thanks(page)).toBeFocused();
  await expect(announce(page)).toHaveText(THANKS);
  // It stays, and keeps focus, through the next checks.
  await page.waitForTimeout(4500);
  await expect(thanks(page)).toBeFocused();
  // spec C4 scenario 4: once staff mark it Collected, the page shows Collected.
  await moveOrder(server, apiCookie, number, 'Collected');
  await expect(statusLabel(page)).toHaveText('Collected', { timeout: 5000 });
});

test('FR-C4-05 FR-AX-02 a tap after a cancel the page has not seen yet shows Cancelled with the reason, announced, no thanks', async ({ page }) => {
  const { number } = await freshReady(page);
  await page.route(TRACK, (route) => (isGet(route) ? undefined : route.continue())); // checks held
  await moveOrder(server, apiCookie, number, ['Cancelled', 'Kitchen fire, sorry']);
  await gotItButton(page).click();
  await expect(statusLabel(page)).toHaveText('Cancelled');
  await expect(page.locator('blockquote.reason')).toHaveText('Kitchen fire, sorry');
  await expect(thanks(page)).toHaveCount(0);
  await expect(gotItButton(page)).toHaveCount(0);
  await expect(announce(page)).toHaveText('Your order is now Cancelled.');
});

test('FR-C4-06 FR-AX-02 an aborted tap shows "Not sent. Try again." in the alert region and keeps the button', async ({ page }) => {
  await freshReady(page);
  await page.route(TRACK, (route) => (isGet(route) ? route.continue() : route.abort()));
  await gotItButton(page).click();
  await expect(alertRegion(page)).toHaveText(NOT_SENT);
  await expect(page.locator('main')).toContainText(NOT_SENT);
  await expect(gotItButton(page)).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator('main')).toContainText(NOT_SENT);
  await page.unroute(TRACK);
  await gotItButton(page).click();
  await expect(thanks(page)).toHaveText(THANKS);
  await expect(page.locator('main')).not.toContainText(NOT_SENT);
});

test('FR-C2-10 spec C4 scenario 8 with the checks failing, the tap still saves; the warning stays until a check works', async ({ page }) => {
  await freshReady(page);
  await page.route(TRACK, (route) => (isGet(route) ? route.abort() : route.continue()));
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  const warning = await stale(page).textContent();
  await gotItButton(page).click();
  await expect(thanks(page)).toHaveText(THANKS);
  await expect(stale(page)).toHaveText(warning);
  await page.waitForTimeout(2500);
  await expect(stale(page)).toBeVisible();
  await page.unroute(TRACK);
  await expect(stale(page)).toBeHidden({ timeout: 5000 });
  await expect(thanks(page)).toHaveText(THANKS);
});

test('edge case two pages on one link: a tap on one shows on the other within 5 s', async ({ page, context }) => {
  const { token } = await freshReady(page);
  const other = await context.newPage();
  await other.goto(`${server.baseUrl}/track/${token}`);
  await expect(gotItButton(other)).toBeVisible();
  await gotItButton(page).click();
  await expect(thanks(other)).toHaveText(THANKS, { timeout: 5000 });
  await expect(gotItButton(other)).toHaveCount(0);
});

test('FR-AX-01 "I got it" with the keyboard only', async ({ page }) => {
  await freshReady(page);
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    if (await gotItButton(page).evaluate((b) => b === document.activeElement)) break;
  }
  await expect(gotItButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(thanks(page)).toHaveText(THANKS);
  await expect(thanks(page)).toBeFocused();
});

// --- Story C5 ---

const noteCard = (page) => page.locator('section.note-card');
const noteField = (page) => page.getByLabel('What went wrong?');
const sendButton = (page) => page.getByRole('button', { name: 'Send' });
const noteMsg = (page) => page.locator('.note-msg');
const SENT_MSG = 'Sent. The restaurant will look at it.';
const SEEN_MSG = 'The restaurant has seen your note';
const ONE_TEA = [{ dishCode: 'D2', quantity: 1 }]; // C5's own orders, so the demo dishes keep their stock
const contactLine = (contact) => `To report a problem, contact the restaurant: ${contact}`;

// A fresh order at a status, opened.
async function freshAt(page, ...steps) {
  const order = await placeTracked(server, ONE_TEA);
  await moveOrder(server, apiCookie, order.number, ...steps);
  await page.goto(`${server.baseUrl}/track/${order.token}`);
  await expect(statusLabel(page)).toBeVisible();
  return order;
}

// A fresh order Collected yesterday at 11:30, with the server clock back at MOMENT (FR-C5-11).
async function collectedYesterday() {
  await resetServerClock();
  await server.clock.advance(-86400e3);
  const order = await placeTracked(server, ONE_TEA);
  await moveOrder(server, apiCookie, order.number, 'Preparing', 'Ready', 'Collected');
  await resetServerClock();
  return order;
}

async function markHandled(number) {
  const { notes } = await (await staffFetch(server, '/api/staff/problems', { cookie: apiCookie })).json();
  const { id } = notes.find((n) => n.orderNumber === number);
  const res = await staffFetch(server, `/api/staff/problems/${id}/handled`, { method: 'POST', cookie: apiCookie });
  expect(res.status).toBe(200);
}

// Every note POST the page sends.
function countNotes(page) {
  const sent = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith('/note')) sent.push(req.postData());
  });
  return sent;
}

reach['Note form'] = async (page) => {
  await openOrder(page, 'ready');
  await expect(noteCard(page)).toContainText('Problem with your order?');
  await expect(noteField(page)).toBeVisible();
};
reach['Note refused'] = async (page) => {
  await openOrder(page, 'ready');
  await sendButton(page).click();
  await expect(noteCard(page).locator('.field-error')).toHaveText('Write what went wrong');
};
reach['Note sent'] = async (page) => {
  await openOrder(page, 'collected');
  await expect(noteMsg(page)).toHaveText(SENT_MSG);
};
reach['Note seen'] = async (page) => {
  const { number, token } = await placeTracked(server, ONE_TEA);
  await moveOrder(server, apiCookie, number, 'Preparing', 'Ready', 'Collected');
  const res = await fetch(`${server.baseUrl}/api/track/${token}/note`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"The lid was loose and it spilled."}',
  });
  expect(res.status).toBe(200);
  await markHandled(number);
  await page.goto(`${server.baseUrl}/track/${token}`);
  await expect(noteMsg(page)).toHaveText(SEEN_MSG);
  // FR-D5-01: the spec's Screen States table gives Note seen the info message.
  await expect(noteMsg(page)).toHaveAttribute('data-kind', 'info');
};
reach['Note window closed'] = async (page) => {
  const { token } = await collectedYesterday();
  await page.goto(`${server.baseUrl}/track/${token}`);
  await expect(page.locator('main')).toContainText('To report a problem, contact the restaurant:');
};

test('FR-C5-01 the note field shows on Ready and Collected, not on Received, Preparing or Cancelled', async ({ page }) => {
  await openOrder(page, 'ready');
  await expect(noteCard(page)).toContainText('Problem with your order?');
  await expect(noteField(page)).toBeVisible();
  await expect(sendButton(page)).toBeVisible();
  await freshAt(page, 'Preparing', 'Ready', 'Collected');
  await expect(noteField(page)).toBeVisible();
  for (const role of ['received', 'preparing', 'cancelled']) {
    await openOrder(page, role);
    await expect(noteField(page), role).toHaveCount(0);
    await expect(page.locator('main'), role).not.toContainText('Problem with your order?');
  }
});

test('FR-C5-02 FR-AX-02 the count shows what is left; empty, spaces-only and over-200 notes are stopped before sending, announced', async ({ page }) => {
  const sent = countNotes(page);
  await freshAt(page, 'Preparing', 'Ready');
  const count = noteCard(page).locator('.count');
  await expect(count).toHaveText('200 characters left');
  await expect(noteField(page)).toHaveAttribute('aria-describedby', /note-count/);
  await noteField(page).fill('Hello');
  await expect(count).toHaveText('195 characters left');
  const error = noteCard(page).locator('.field-error');
  for (const [text, words] of [['', 'Write what went wrong'], ['     ', 'Write what went wrong'], ['x'.repeat(201), 'Keep it under 200 characters']]) {
    await noteField(page).evaluate((t, v) => {
      t.value = v;
      t.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
    await sendButton(page).click();
    await expect(error).toHaveText(words);
    await expect(noteField(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(alertRegion(page)).toHaveText(words);
  }
  expect(sent).toEqual([]);
});

test('FR-C5-06 FR-AX-02 a sent note shows its text, time and "Sent", the field is gone and focus moves to the message', async ({ page }) => {
  await freshAt(page, 'Preparing', 'Ready', 'Collected');
  await noteField(page).fill('One iced tea was missing');
  await sendButton(page).click();
  await expect(noteMsg(page)).toHaveText(SENT_MSG);
  await expect(noteCard(page).locator('.note-text')).toHaveText('One iced tea was missing');
  await expect(noteCard(page).locator('.sent')).toHaveText(/^Sent \d\d:\d\d$/);
  await expect(noteField(page)).toHaveCount(0);
  await expect(noteMsg(page)).toBeFocused();
  await expect(announce(page)).toHaveText(SENT_MSG);
  await page.waitForTimeout(2500);
  await expect(noteMsg(page)).toBeFocused();
});

test('FR-C5-07 FR-C5-08 FR-AX-02 once staff mark it handled, "seen" shows within 5 s with no staff name or reply, announced', async ({ page }) => {
  const { number } = await freshAt(page, 'Preparing', 'Ready');
  await noteField(page).fill('Wrong drink');
  await sendButton(page).click();
  await expect(noteMsg(page)).toHaveText(SENT_MSG);
  await markHandled(number);
  await expect(noteMsg(page)).toHaveText(SEEN_MSG, { timeout: 5000 });
  await expect(announce(page)).toHaveText(SEEN_MSG);
  const text = await page.locator('body').textContent();
  for (const bit of ['Luis', 'luis', 'Elena', 'Handled by', 'handled by']) expect(text).not.toContain(bit);
});

test('FR-C5-09 an aborted Send shows "Not sent. Try again." and keeps the typed text', async ({ page }) => {
  await freshAt(page, 'Preparing', 'Ready');
  await page.route(TRACK, (route) => (isGet(route) ? route.continue() : route.abort()));
  await noteField(page).fill('Cold soup');
  await sendButton(page).click();
  await expect(alertRegion(page)).toHaveText(NOT_SENT);
  await expect(noteCard(page)).toContainText(NOT_SENT);
  await expect(noteField(page)).toHaveValue('Cold soup');
  await page.waitForTimeout(2500); // a check in between keeps both
  await expect(noteField(page)).toHaveValue('Cold soup');
  await expect(noteCard(page)).toContainText(NOT_SENT);
});

test('spec C5 scenario 8 edge case midnight: a refused note keeps the typed text visible and shows the contact', async ({ page }) => {
  const { token } = await freshAt(page, 'Preparing', 'Ready', 'Collected');
  const { contact } = await (await fetch(`${server.baseUrl}/api/track/${roles.tracking.cancelled}`)).json();
  await page.route(TRACK, (route) => (isGet(route) ? undefined : route.continue())); // checks held
  try {
    await server.clock.advance(86400e3); // the next day: the window has closed
    await noteField(page).fill('Missing the salad');
    await sendButton(page).click();
    await expect(page.locator('main')).toContainText(contactLine(contact));
    await expect(noteCard(page).locator('.kept')).toHaveText('Missing the salad');
    await expect(noteField(page)).toHaveCount(0);
  } finally {
    await resetServerClock();
    await page.unroute(TRACK);
  }
  // A second note on an order that already has one is refused with the saved note shown.
  const other = await freshAt(page, 'Preparing', 'Ready');
  await page.route(TRACK, (route) => (isGet(route) ? undefined : route.continue()));
  await fetch(`${server.baseUrl}/api/track/${other.token}/note`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"First one"}',
  });
  await noteField(page).fill('Second one');
  await sendButton(page).click();
  await expect(noteCard(page).locator('.note-text')).toHaveText('First one');
  await expect(noteCard(page).locator('.kept')).toHaveText('Second one');
  expect(token).not.toBe(other.token);
});

test('FR-C5-11 a Collected order from an earlier day shows the contact and no field', async ({ page }) => {
  const { contact } = await (await fetch(`${server.baseUrl}/api/track/${roles.tracking.cancelled}`)).json();
  const { token } = await collectedYesterday();
  await page.goto(`${server.baseUrl}/track/${token}`);
  await expect(statusLabel(page)).toHaveText('Collected');
  await expect(page.locator('main')).toContainText(contactLine(contact));
  await expect(noteField(page)).toHaveCount(0);
});

test('FR-C3-05 a note with <b> and a URL makes no b or a element', async ({ page }) => {
  const text = 'The <b>bag</b> was open, see https://example.com <a href="https://example.com">x</a>';
  await freshAt(page, 'Preparing', 'Ready');
  await noteField(page).fill(text);
  await sendButton(page).click();
  await expect(noteCard(page).locator('.note-text')).toHaveText(text);
  await expect(page.locator('main b')).toHaveCount(0);
  await expect(page.locator('main a')).toHaveCount(0);
});

test('FR-C2-10 with the checks failing, Send still works', async ({ page }) => {
  await freshAt(page, 'Preparing', 'Ready');
  await page.route(TRACK, (route) => (isGet(route) ? route.abort() : route.continue()));
  await expect(stale(page)).toBeVisible({ timeout: 5000 });
  await noteField(page).fill('Sent while offline-ish');
  await sendButton(page).click();
  await expect(noteMsg(page)).toHaveText(SENT_MSG);
  await expect(stale(page)).toBeVisible();
});

test('FR-AX-01 write and send a note with the keyboard only', async ({ page }) => {
  await freshAt(page, 'Preparing', 'Ready', 'Collected');
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    if (await noteField(page).evaluate((t) => t === document.activeElement)) break;
  }
  await expect(noteField(page)).toBeFocused();
  await page.keyboard.type('Missing a spoon');
  await page.keyboard.press('Tab');
  await expect(sendButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(noteMsg(page)).toHaveText(SENT_MSG);
  await expect(noteMsg(page)).toBeFocused();
});
