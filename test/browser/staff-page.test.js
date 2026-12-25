// Every staff state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them") with the demo set and the long-text set, then the story checks.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, placeOrder, openDb, STAFF } from '../helpers.js';
import { STATES, WIDTHS, MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet, longTextSet, NOTE } from './data-sets.js';

const STAFF_STATES = STATES.filter((s) => s.page === 'staff');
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
  }
  use('demo');
});
test.beforeEach(() => use('demo'));

// The server clock keeps running from MOMENT; set it back so every time label on a screenshot
// reads as at MOMENT (005 data-model.md, Demo set: server clock 2026-11-30T17:30:00Z).
async function resetServerClock() {
  const { updated } = await (await staffFetch(server, '/api/staff/orders', { cookie: apiCookie })).json();
  await server.clock.advance(Date.parse(MOMENT) - Date.parse(updated.at));
}

test.afterAll(async () => {
  for (const { server: s } of Object.values(shared)) await s.close();
  // Every state runs at both widths with both sets; a state with no setup can never be checked.
  // (Each failing state also fails its own test.)
  const missing = STAFF_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`staff states never checked at 1280 and 390 with the demo and long sets: ${missing.join(', ')}`);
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
const exposed = (page, live, text) => expect.poll(() => liveRegions(page), { message: text }).toContain(`${live}: ${text}`);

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
  async Board(page, { roles, set }) {
    await signInPage(page);
    await expect(card(page, roles.orders.received)).toBeVisible();
    // The long set's 50 Received orders, all in the one column.
    if (set === 'long') await expect(column(page, 'Received').locator('article.order-card')).toHaveCount(50);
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

// In the long pass the reach entries and their helpers run on the long server and its roles:
// 50 Received orders, Ready #99999 with 99 × plain, the 200-character reason and note.
for (const set of Object.keys(SETS)) {
  for (const { state } of STAFF_STATES) {
    for (const width of WIDTHS) {
      test(`${state} at ${width}${set === 'demo' ? '' : ' (long text)'}`, async ({ page }) => {
        use(set);
        guardRequests(page, server.baseUrl);
        await page.clock.setFixedTime(new Date(MOMENT));
        await page.setViewportSize({ width, height: 900 });
        if (!reach[state]) throw new Error(`no setup yet for staff state "${state}"`);
        await resetServerClock();
        await reach[state](page, { server, roles, set });
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        await checkState(page, { page: 'staff', state, width, set });
      });
    }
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

// --- Story B2 ---

const panel = (page) => page.locator('#panel');
const historyLines = (page) => panel(page).locator('.history li');

// Opens an order from its card on the board and waits for the panel.
async function openOrder(page, number) {
  await card(page, number).getByRole('button', { name: `#${number}`, exact: true }).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('heading', { name: `Order #${number}` })).toBeVisible();
}

// Runs sql on the demo server's DB.
function sql(text, ...args) {
  const db = openDb(server.dataDir);
  try {
    return db.prepare(text).run(...args);
  } finally {
    db.close();
  }
}
const orderStatus = (number) => {
  const db = openDb(server.dataDir);
  try {
    return db.prepare('SELECT status FROM "Order" WHERE number = ?').get(number).status;
  } finally {
    db.close();
  }
};
const RICE = 'We ran out of rice today. Sorry!';

reach['Order open'] = async (page, { roles }) => {
  await signInPage(page);
  await openOrder(page, roles.orders.received);
};

test('FR-B2-01 opening #1 shows its number, time placed, each line with quantity, unit price and subtotal, the total and the status', async ({ page }) => {
  await signInPage(page);
  const n = roles.orders.received;
  await openOrder(page, n);
  await expect(panel(page).locator('header .status')).toHaveText('Received');
  await expect(historyLines(page).first()).toHaveText('Placed 11:30');
  await expect(panel(page).locator('.panel-lines li')).toHaveText([
    /^1 × Chicken casado\s*₡4,500 each\s*₡4,500$/,
    /^1 × Cheese empanada\s*₡1,400 each\s*₡1,400$/,
    /^2 × Iced tea\s*₡1,000 each\s*₡2,000$/,
  ]);
  await expect(panel(page).locator('.panel-total')).toHaveText(/Total\s*₡7,900/);
});

test('FR-B2-04 a cancelled order shows the reason in a quoted block with who and when', async ({ page }) => {
  const n = roles.orders.cancelled;
  const wrote = orderStatus(n) === 'Received'; // the demo set cancels #5 itself from T101 on
  if (wrote) {
    sql('UPDATE "Order" SET status = ?, version = 2, cancellationReason = ? WHERE number = ?', 'Cancelled', RICE, n);
    sql(`INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt, reason)
         VALUES (?, 'Received', 'Cancelled', 'luis', '2026-11-30T17:20:00.000Z', ?)`, n, RICE);
  }
  try {
    const label = wrote
      ? '11:20'
      : (await (await staffFetch(server, `/api/staff/orders/${n}`, { cookie: apiCookie })).json()).history.at(-1).time.label;
    await signInPage(page);
    await filter(page, 'Cancelled').click();
    await openOrder(page, n);
    await expect(panel(page).locator('blockquote.reason')).toHaveText(RICE);
    await expect(panel(page).locator('.cancelled-by')).toHaveText(`Cancelled by Luis at ${label}`);
  } finally {
    if (wrote) {
      sql('DELETE FROM StatusChange WHERE orderNumber = ?', n);
      sql('UPDATE "Order" SET status = ?, version = 1, cancellationReason = NULL WHERE number = ?', 'Received', n);
    }
  }
});

test('FR-B2-03 FR-B2-05 an open order shows a change saved elsewhere within 5 s, with its history', async ({ page }) => {
  const n = roles.orders.received;
  await signInPage(page);
  await openOrder(page, n);
  try {
    sql('UPDATE "Order" SET status = ?, version = 2 WHERE number = ?', 'Preparing', n);
    sql(`INSERT INTO StatusChange (orderNumber, fromStatus, toStatus, employeeId, changedAt)
         VALUES (?, 'Received', 'Preparing', 'luis', '2026-11-30T17:10:00.000Z')`, n);
    await expect(panel(page).locator('header .status')).toHaveText('Preparing', { timeout: 5000 });
    await expect(historyLines(page)).toHaveText(['Placed 11:30', 'Received → Preparing, Luis, 11:10']);
  } finally {
    sql('DELETE FROM StatusChange WHERE orderNumber = ?', n);
    sql('UPDATE "Order" SET status = ?, version = 1 WHERE number = ?', 'Received', n);
  }
});

test('FR-AX-01 open and close an order with the keyboard; Back to board and Escape return focus to the card', async ({ page }) => {
  await signInPage(page);
  const n = roles.orders.received;
  const opener = card(page, n).getByRole('button', { name: `#${n}`, exact: true });
  await tabTo(page, opener);
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await tabTo(page, panel(page).getByRole('button', { name: 'Back to board' }));
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeHidden();
  await expect(opener).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(opener).toBeFocused();
});

// --- Story B3 ---

const STATUS = '**/api/staff/orders/*/status';
const NOT_SAVED = 'Not saved. Check the connection.';
const moveButton = (page, name) => panel(page).locator('#panel-moves').getByRole('button', { name, exact: true });
const moveNames = (page) => panel(page).locator('#panel-moves button').evaluateAll((bs) => bs.map((b) => b.querySelector('.idle').textContent));
const confirmDialog = (page) => page.locator('dialog.confirm');
const reasonField = (page) => panel(page).getByLabel('Reason for cancelling');
const panelMessage = (page) => panel(page).locator('#panel-message');

// Counts the status requests the page sends.
function countStatusRequests(page) {
  const sent = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/api\/staff\/orders\/\d+\/status$/.test(req.url())) sent.push(req);
  });
  return sent;
}

// Opens an order that is not on the Active board.
async function openFrom(page, filterName, number) {
  await filter(page, filterName).click();
  await expect(filter(page, filterName)).toHaveAttribute('aria-pressed', 'true');
  await openOrder(page, number);
}

// A new Received order, on the board of a signed-in page.
async function freshOrder(page) {
  const { number } = await placeOrder(server, [{ dishCode: 'M2', quantity: 1 }]);
  await expect(card(page, number)).toBeVisible({ timeout: 5000 });
  return number;
}

// Puts a demo order back as Received at version 1 with no history.
function putBack(number) {
  sql('DELETE FROM StatusChange WHERE orderNumber = ?', number);
  sql('UPDATE "Order" SET status = ?, version = 1, cancellationReason = NULL WHERE number = ?', 'Received', number);
}

// The Ready state shows the customer's pickup tap (spec Screen States), played by the routes.
reach.Ready = async (page, { roles }) => {
  const n = roles.orders.ready;
  const tapped = { at: '2026-11-30T17:28:00.000Z', label: '11:28' };
  await editOrders(page, (body) => ({ ...body, orders: body.orders.map((o) => (o.number === n ? { ...o, customerConfirmed: tapped } : o)) }));
  await page.route(`**/api/staff/orders/${n}`, async (route) => {
    const res = await route.fetch();
    route.fulfill({ response: res, json: { ...(await res.json()), customerConfirmed: tapped } });
  });
  await signInPage(page);
  await openOrder(page, n);
  await expect(moveButton(page, 'Mark collected')).toBeVisible();
  await expect(panel(page).locator('.picked-up')).toHaveText('Customer says picked up, 11:28');
};
reach.Collected = async (page, { roles }) => {
  await signInPage(page);
  await openFrom(page, 'Collected', roles.orders.collected);
  await expect(panel(page).locator('header .status')).toHaveText('Collected');
};
reach.Cancelled = async (page, { roles }) => {
  await signInPage(page);
  await openFrom(page, 'Cancelled', roles.orders.cancelled);
  await expect(panel(page).locator('blockquote.reason')).toHaveText(roles.reason);
};
reach['Collect confirm'] = async (page, { roles }) => {
  await reach.Ready(page, { roles });
  await moveButton(page, 'Mark collected').click();
  await expect(confirmDialog(page)).toBeVisible();
};
reach['Cancel form'] = async (page, { roles, set }) => {
  await signInPage(page);
  await openOrder(page, roles.orders.received);
  await moveButton(page, 'Cancel').click();
  // The long pass fills all 200 characters, with the 60-character word.
  const reason = set === 'long' ? roles.reason : 'Out of rice';
  await reasonField(page).fill(reason);
  await expect(panel(page).locator('.count')).toHaveText(`${reason.length} / 200`);
};
reach['Change refused'] = async (page, { roles }) => {
  await signInPage(page);
  await openOrder(page, roles.orders.received);
  await moveButton(page, 'Cancel').click();
  await reasonField(page).fill('   ');
  await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
  await expect(panelMessage(page)).toHaveText('Enter a reason');
};
// Elena's change is played by the routes, so the demo set itself never changes.
reach.Conflict = async (page, { roles }) => {
  const n = roles.orders.received;
  const real = await (await staffFetch(server, `/api/staff/orders/${n}`, { cookie: apiCookie })).json();
  const theirs = {
    ...real,
    status: 'Preparing',
    version: real.version + 1,
    history: [...real.history, { fromStatus: 'Received', toStatus: 'Preparing', employee: 'Elena', time: { at: '2026-11-30T17:28:00.000Z', label: '11:28' }, reason: null }],
    moves: ['Ready', 'Cancelled'],
  };
  let conflicted = false;
  await page.route(`**/api/staff/orders/${n}`, (route) => (conflicted ? route.fulfill({ json: theirs }) : route.continue()));
  await page.route(STATUS, (route) => {
    conflicted = true;
    route.fulfill({ status: 409, json: { reason: 'conflict', order: theirs } });
  });
  await signInPage(page);
  await openOrder(page, n);
  await moveButton(page, 'Start preparing').click();
  await expect(panelMessage(page)).toHaveText('Elena changed this order to Preparing at 11:28');
};

test('FR-B3-03 the panel offers only the allowed moves for each status', async ({ page }) => {
  await signInPage(page);
  const want = [
    ['Active', roles.orders.received, ['Start preparing', 'Cancel']],
    ['Active', roles.orders.preparing, ['Mark ready', 'Cancel']],
    ['Active', roles.orders.ready, ['Mark collected', 'Cancel']],
    ['Collected', roles.orders.collected, []],
    ['Cancelled', roles.orders.cancelled, []],
  ];
  for (const [filterName, n, names] of want) {
    await openFrom(page, filterName, n);
    await expect.poll(() => moveNames(page)).toEqual(names);
    await panel(page).getByRole('button', { name: 'Back to board' }).click();
  }
});

test('FR-B3-13 Mark collected asks first; Go back and Escape send nothing and return focus to Mark collected', async ({ page }) => {
  const sent = countStatusRequests(page);
  await signInPage(page);
  await openOrder(page, roles.orders.ready);
  const collect = moveButton(page, 'Mark collected');
  for (const leave of ['Go back', 'Escape']) {
    await collect.click();
    await expect(confirmDialog(page)).toBeVisible();
    await expect(confirmDialog(page).getByRole('heading')).toHaveText(`Mark #${roles.orders.ready} collected?`);
    await expect(confirmDialog(page).getByRole('button')).toHaveText(['Go back', 'Confirm']);
    await expect(confirmDialog(page).getByRole('button', { name: 'Go back' })).toBeFocused();
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await confirmDialog(page).getByRole('button', { name: 'Go back' }).click();
    await expect(confirmDialog(page)).toBeHidden();
    await expect(collect).toBeFocused();
  }
  expect(sent).toHaveLength(0);
  await expect(panel(page).locator('header .status')).toHaveText('Ready');
});

test('FR-B3-04 the cancel form counts the reason as it is typed', async ({ page }) => {
  await signInPage(page);
  await openOrder(page, roles.orders.received);
  await moveButton(page, 'Cancel').click();
  await expect(reasonField(page)).toBeFocused();
  await expect(reasonField(page)).toHaveAttribute('maxlength', '200');
  const count = panel(page).locator('.count');
  await expect(count).toHaveText('0 / 200');
  await reasonField(page).pressSequentially('Out of rice');
  await expect(count).toHaveText('11 / 200');
  await panel(page).getByRole('button', { name: 'Keep order' }).click();
  await expect.poll(() => moveNames(page)).toEqual(['Start preparing', 'Cancel']);
  await expect(moveButton(page, 'Cancel')).toBeFocused();
});

test('FR-B3-09 FR-B3-10 FR-AX-02 a conflict shows who changed the order, the current history and moves, and sends nothing more', async ({ page }) => {
  const n = roles.orders.received;
  const sent = countStatusRequests(page);
  await signInPage(page);
  await openOrder(page, n);
  await page.route(`**/api/staff/orders/${n}`, (route) => route.abort()); // the panel keeps what it shows
  try {
    const elena = await signIn(server, 'elena');
    const res = await staffFetch(server, `/api/staff/orders/${n}/status`, { method: 'POST', cookie: elena, body: { version: 1, to: 'Preparing' } });
    expect(res.status).toBe(200);
    const label = (await res.json()).history.at(-1).time.label;
    await moveButton(page, 'Start preparing').click();
    const text = `Elena changed this order to Preparing at ${label}`;
    await expect(panelMessage(page)).toHaveText(text);
    await expect(page.locator('#alert')).toHaveText(text);
    await expect(panel(page).locator('header .status')).toHaveText('Preparing');
    await expect(historyLines(page)).toHaveText(['Placed 11:30', `Received → Preparing, Elena, ${label}`]);
    await expect.poll(() => moveNames(page)).toEqual(['Mark ready', 'Cancel']);
    await page.waitForTimeout(2500); // FR-B3-10: nothing is resent on its own
    expect(sent).toHaveLength(1);
  } finally {
    putBack(n);
  }
});

test('FR-B3-12 a typed reason stays in the field after a conflict until the panel closes', async ({ page }) => {
  const n = roles.orders.received;
  await signInPage(page);
  await openOrder(page, n);
  await page.route(`**/api/staff/orders/${n}`, (route) => route.abort());
  try {
    await moveButton(page, 'Cancel').click();
    await reasonField(page).fill('Out of rice');
    const elena = await signIn(server, 'elena');
    expect((await staffFetch(server, `/api/staff/orders/${n}/status`, { method: 'POST', cookie: elena, body: { version: 1, to: 'Preparing' } })).status).toBe(200);
    await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
    await expect(panelMessage(page)).toContainText('Elena changed this order to Preparing');
    await expect(reasonField(page)).toHaveValue('Out of rice');
    await page.unroute(`**/api/staff/orders/${n}`);
    await page.waitForTimeout(2500); // a poll does not clear it either
    await expect(reasonField(page)).toHaveValue('Out of rice');
    await panel(page).getByRole('button', { name: 'Back to board' }).click();
    await openOrder(page, n);
    await moveButton(page, 'Cancel').click();
    await expect(reasonField(page)).toHaveValue('');
  } finally {
    putBack(n);
  }
});

test('FR-B3-08 FR-AX-02 a double press sends one request, shows the busy button with every move off, and no conflict with yourself', async ({ page }) => {
  const sent = countStatusRequests(page);
  await signInPage(page);
  const n = await freshOrder(page);
  await openOrder(page, n);
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route(STATUS, async (route) => {
    await held;
    await route.continue();
  });
  // Found by its move, since a busy button's name is its busy text.
  const start = panel(page).locator('#panel-moves .move[data-to="Preparing"]');
  await expect(start).toHaveAccessibleName('Start preparing');
  // Both forced: a plain click() would wait for the disabled button and press it later.
  await Promise.all([start.click({ force: true }), start.click({ force: true })]);
  await expect(start).toHaveAttribute('data-busy', '');
  await expect(start.locator('.busy')).toBeVisible();
  await expect(start).toHaveAccessibleName('Saving…');
  for (const b of await panel(page).locator('#panel-moves button').all()) await expect(b).toBeDisabled();
  await page.waitForTimeout(300);
  expect(sent).toHaveLength(1);
  release();
  await expect(panel(page).locator('header .status')).toHaveText('Preparing');
  await expect(page.locator('#announce')).toHaveText(`Order #${n} is now Preparing`);
  await expect(panelMessage(page)).toBeHidden();
  await expect(moveButton(page, 'Mark ready')).toBeEnabled();
  expect(sent).toHaveLength(1);
});

test('FR-AX-02 a refused change is announced in the alert region', async ({ page }) => {
  await signInPage(page);
  await openOrder(page, roles.orders.received);
  await moveButton(page, 'Cancel').click();
  await reasonField(page).fill('   ');
  await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
  await expect(panelMessage(page)).toHaveText('Enter a reason');
  await expect(page.locator('#alert')).toHaveText('Enter a reason');
  await expect(reasonField(page)).toHaveValue('   ');
  await expect(panel(page).locator('header .status')).toHaveText('Received');
});

// FR-B3-14: no answer, a late answer and a server error, one case at a time.
const FAILURES = {
  abort: (route) => route.abort(),
  late: () => {}, // never answered: the page gives up after 5 s
  500: (route) => route.fulfill({ status: 500, json: { reason: 'server_error' } }),
};
const clearAlert = (page) => page.evaluate(() => (document.getElementById('alert').textContent = ''));

test('FR-B3-14 a move that fails to save leaves the panel as it was and says "Not saved"', async ({ page }) => {
  test.setTimeout(60000);
  await signInPage(page);
  await openOrder(page, roles.orders.received);
  for (const [name, fail] of Object.entries(FAILURES)) {
    await clearAlert(page);
    await page.route(STATUS, fail);
    await moveButton(page, 'Start preparing').click();
    await expect(page.locator('#alert'), name).toHaveText(NOT_SAVED, { timeout: 8000 });
    await expect(panel(page).locator('header .status'), name).toHaveText('Received');
    await expect.poll(() => moveNames(page)).toEqual(['Start preparing', 'Cancel']);
    await expect(moveButton(page, 'Start preparing'), name).toBeEnabled();
    await page.unroute(STATUS);
  }
});

test('FR-B3-14 a cancel that fails to save leaves the order Ready with the reason in the field', async ({ page }) => {
  test.setTimeout(60000);
  await signInPage(page);
  await openOrder(page, roles.orders.ready);
  await moveButton(page, 'Cancel').click();
  await reasonField(page).fill('Out of rice');
  for (const [name, fail] of Object.entries(FAILURES)) {
    await clearAlert(page);
    await page.route(STATUS, fail);
    await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
    await expect(page.locator('#alert'), name).toHaveText(NOT_SAVED, { timeout: 8000 });
    await expect(panel(page).locator('header .status'), name).toHaveText('Ready');
    await expect(reasonField(page), name).toHaveValue('Out of rice');
    await expect(panel(page).getByRole('button', { name: 'Confirm cancel' }), name).toBeEnabled();
    await page.unroute(STATUS);
  }
});

test('FR-B3-14 a sign-in that fails to save keeps the username and the password', async ({ page }) => {
  test.setTimeout(60000);
  await gotoStaff(page);
  for (const [name, fail] of Object.entries(FAILURES)) {
    await clearAlert(page);
    await page.route('**/api/staff/sign-in', fail);
    await fillSignIn(page);
    await expect(page.locator('#alert'), name).toHaveText(NOT_SAVED, { timeout: 8000 });
    await expect(page.getByLabel('Username'), name).toHaveValue('luis');
    await expect(page.getByLabel('Password'), name).toHaveValue(STAFF.luis.password);
    await page.unroute('**/api/staff/sign-in');
  }
});

test('FR-AX-01 every move, the confirm dialog and the cancel form with the keyboard only', async ({ page }) => {
  await signInPage(page);
  const status = panel(page).locator('header .status');
  const open = async (n) => {
    await tabTo(page, card(page, n).getByRole('button', { name: `#${n}`, exact: true }));
    await page.keyboard.press('Enter');
    await expect(panel(page)).toBeVisible();
  };

  const a = await freshOrder(page);
  await open(a);
  await tabTo(page, moveButton(page, 'Start preparing'));
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Preparing');
  await tabTo(page, moveButton(page, 'Mark ready'));
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Ready');
  await tabTo(page, moveButton(page, 'Mark collected'));
  await page.keyboard.press('Enter');
  await expect(confirmDialog(page).getByRole('button', { name: 'Go back' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(moveButton(page, 'Mark collected')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(confirmDialog(page).getByRole('button', { name: 'Confirm' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Collected');
  await expect.poll(() => moveNames(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();

  const b = await freshOrder(page);
  await open(b);
  await tabTo(page, moveButton(page, 'Cancel'));
  await page.keyboard.press('Enter');
  await expect(reasonField(page)).toBeFocused();
  await page.keyboard.type('Out of rice');
  await tabTo(page, panel(page).getByRole('button', { name: 'Keep order' }));
  await page.keyboard.press('Enter');
  await expect(moveButton(page, 'Cancel')).toBeFocused();
  await page.keyboard.press('Enter');
  await tabTo(page, panel(page).getByRole('button', { name: 'Confirm cancel' }));
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Cancelled');
  await expect(panel(page).locator('blockquote.reason')).toHaveText('Out of rice');
});

// --- Story B4 ---

const PROBLEMS = '**/api/staff/problems';
const HANDLED = '**/api/staff/problems/*/handled';
const problemsButton = (page) => page.locator('#problems');
const badge = (page) => page.locator('#problems .badge');
const problemsPanel = (page) => page.locator('#problems-panel');
const noteRow = (page, number) => problemsPanel(page).locator('li.note-row', { has: page.getByRole('heading', { name: `#${number}`, exact: true }) });

// One row from the demo server's DB.
function one(text, ...args) {
  const db = openDb(server.dataDir);
  try {
    const row = db.prepare(text).get(...args);
    return row && { ...row };
  } finally {
    db.close();
  }
}
const noteId = () => one('SELECT id FROM ProblemNote WHERE orderNumber = ?', roles.orders.collected).id;
// Puts the demo note on #4 back as unhandled.
const restoreNote = () =>
  sql('UPDATE ProblemNote SET handled = 0, handledBy = NULL, handledAt = NULL WHERE orderNumber = ?', roles.orders.collected);

async function openProblems(page) {
  await problemsButton(page).click();
  await expect(problemsPanel(page)).toBeVisible();
}

reach['Problems list'] = async (page, { roles }) => {
  await signInPage(page);
  await expect(badge(page)).toHaveText('1');
  await openProblems(page);
  await expect(noteRow(page, roles.orders.collected)).toContainText(roles.note);
};
reach['No problems'] = async (page) => {
  await editOrders(page, (body) => ({ ...body, openProblems: 0 }));
  await page.route(PROBLEMS, (route) => route.fulfill({ json: { notes: [] } }));
  await signInPage(page);
  await expect(badge(page)).toBeHidden();
  await openProblems(page);
  await expect(problemsPanel(page)).toContainText('No open problems');
};
// Elena's mark is played by the route, so the demo note itself stays unhandled.
reach['Note already handled'] = async (page, { roles }) => {
  await page.route(HANDLED, (route) =>
    route.fulfill({ status: 409, json: { reason: 'already_handled', handledBy: 'Elena', handledTime: { at: '2026-11-30T17:28:00.000Z', label: '11:28' } } }));
  await reach['Problems list'](page, { roles });
  await noteRow(page, roles.orders.collected).getByRole('button', { name: 'Mark handled' }).click();
  await expect(noteRow(page, roles.orders.collected).locator('.msg')).toHaveText('Elena already handled this at 11:28');
};

test('FR-B4-01 a pickup tap on #3 shows "Customer says picked up, {time}" on its card and its panel within 5 s', async ({ page }) => {
  const n = roles.orders.ready;
  await signInPage(page);
  await expect(card(page, n)).toBeVisible();
  try {
    sql('UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ?', '2026-11-30T17:28:00.000Z', n);
    await expect(card(page, n).locator('.picked-up')).toHaveText('Customer says picked up, 11:28', { timeout: 5000 });
    await openOrder(page, n);
    await expect(panel(page).locator('.picked-up')).toHaveText('Customer says picked up, 11:28', { timeout: 5000 });
    await expect(panel(page).locator('header .status')).toHaveText('Ready');
  } finally {
    sql('UPDATE "Order" SET customerConfirmedAt = NULL WHERE number = ?', n);
  }
});

test('FR-B4-03 the Problems button shows the number of unhandled notes, and no number with none', async ({ page }) => {
  await signInPage(page);
  await expect(badge(page)).toHaveText('1');
  await expect(problemsButton(page)).toHaveAccessibleName('Problems 1');
  try {
    sql("UPDATE ProblemNote SET handled = 1, handledBy = 'elena', handledAt = '2026-11-30T17:28:00.000Z' WHERE orderNumber = ?", roles.orders.collected);
    await expect(badge(page)).toBeHidden({ timeout: 5000 });
    await expect(problemsButton(page)).toHaveText('Problems');
    await expect(problemsButton(page)).toHaveAccessibleName('Problems');
  } finally {
    restoreNote();
  }
});

test('FR-B4-08 FR-AX-02 a new note shows in the open list on its next poll, and the badge "1" within 5 s, announced', async ({ page }) => {
  const n = roles.orders.ready;
  sql("UPDATE ProblemNote SET handled = 1, handledBy = 'elena', handledAt = '2026-11-30T17:28:00.000Z' WHERE orderNumber = ?", roles.orders.collected);
  try {
    await signInPage(page);
    await expect(badge(page)).toBeHidden();
    await openProblems(page);
    await expect(problemsPanel(page)).toContainText('No open problems');
    sql('INSERT INTO ProblemNote (orderNumber, text, sentAt) VALUES (?, ?, ?)', n, 'The empanadas were cold.', '2026-11-30T17:29:00.000Z');
    await expect(noteRow(page, n)).toContainText('The empanadas were cold.', { timeout: 5000 });
    await expect(badge(page)).toHaveText('1', { timeout: 5000 });
    await expect(page.locator('#announce')).toHaveText('1 open problem');
    await page.keyboard.press('Escape');
    await expect(badge(page)).toBeVisible();
  } finally {
    sql('DELETE FROM ProblemNote WHERE orderNumber = ?', n);
    restoreNote();
  }
});

test('FR-B4-04 FR-B4-05 the list shows each note with its order number, text, time sent, Open order and Mark handled', async ({ page }) => {
  const n = roles.orders.collected;
  await signInPage(page);
  await openProblems(page);
  const row = noteRow(page, n);
  await expect(problemsPanel(page).locator('li.note-row')).toHaveCount(1);
  await expect(row.getByRole('heading')).toHaveText(`#${n}`);
  await expect(row.locator('.note-text')).toHaveText(NOTE.text);
  await expect(row.locator('.sent')).toHaveText('Sent 11:25');
  await expect(row.getByRole('button', { name: 'Mark handled' })).toBeVisible();
  await row.getByRole('button', { name: 'Open order' }).click();
  await expect(panel(page).getByRole('heading', { name: `Order #${n}` })).toBeVisible();
  await expect(panel(page).locator('.notes li')).toHaveText([`${NOTE.text} Sent 11:25. Not handled yet.`]);
});

test('FR-B4-07 FR-AX-02 Mark handled on a note elena handled first shows "Elena already handled this at {time}"', async ({ page }) => {
  const n = roles.orders.collected;
  await signInPage(page);
  await openProblems(page);
  const row = noteRow(page, n);
  await expect(row).toBeVisible();
  await page.route(PROBLEMS, (route) => route.abort()); // the list keeps what it shows
  try {
    const elena = await signIn(server, 'elena');
    const res = await staffFetch(server, `/api/staff/problems/${noteId()}/handled`, { method: 'POST', cookie: elena });
    expect(res.status).toBe(200);
    const { handledTime } = await res.json();
    await row.getByRole('button', { name: 'Mark handled' }).click();
    const text = `Elena already handled this at ${handledTime.label}`;
    await expect(row.locator('.msg')).toHaveText(text);
    await expect(page.locator('#alert')).toHaveText(text);
    await page.unroute(PROBLEMS);
    await page.waitForTimeout(2500); // the next poll leaves the message next to the note
    await expect(row.locator('.msg')).toHaveText(text);
    await row.getByRole('button', { name: 'Open order' }).click();
    await expect(panel(page).locator('.notes li')).toHaveText([`${NOTE.text} Sent 11:25. Handled by Elena at ${handledTime.label}.`]);
  } finally {
    restoreNote();
  }
});

test('FR-AX-01 open the problems list, open an order from it and mark a note handled with the keyboard only', async ({ page }) => {
  const n = roles.orders.collected;
  await signInPage(page);
  try {
    await tabTo(page, problemsButton(page));
    await page.keyboard.press('Enter');
    await expect(problemsPanel(page)).toBeVisible();
    const row = noteRow(page, n);
    const openButton = row.getByRole('button', { name: 'Open order' });
    await tabTo(page, openButton);
    await page.keyboard.press('Enter');
    await expect(panel(page).getByRole('heading', { name: `Order #${n}` })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(openButton).toBeFocused();
    await tabTo(page, row.getByRole('button', { name: 'Mark handled' }));
    await page.keyboard.press('Enter');
    await expect(problemsPanel(page)).toContainText('No open problems');
    await expect(page.locator('#announce')).toHaveText(`Note on #${n} marked handled`);
    expect(one('SELECT handled, handledBy FROM ProblemNote WHERE orderNumber = ?', n)).toEqual({ handled: 1, handledBy: 'luis' });
    await page.keyboard.press('Escape');
    await expect(problemsPanel(page)).toBeHidden();
    await expect(problemsButton(page)).toBeFocused();
  } finally {
    restoreNote();
  }
});

test('FR-B3-14 a Mark handled that fails to save keeps the note, its button and the badge', async ({ page }) => {
  test.setTimeout(60000);
  const n = roles.orders.collected;
  await signInPage(page);
  await openProblems(page);
  const row = noteRow(page, n);
  for (const [name, fail] of Object.entries(FAILURES)) {
    await clearAlert(page);
    await page.route(HANDLED, fail);
    await row.getByRole('button', { name: 'Mark handled' }).click();
    await expect(page.locator('#alert'), name).toHaveText(NOT_SAVED, { timeout: 8000 });
    await expect(row.getByRole('button', { name: 'Mark handled' }), name).toBeEnabled();
    await expect(badge(page), name).toHaveText('1');
    expect(one('SELECT handled FROM ProblemNote WHERE orderNumber = ?', n).handled, name).toBe(0);
    await page.unroute(HANDLED);
  }
});

test('FR-AX-02 the open order panel exposes a saved status change, a refused change and a conflict to screen readers', async ({ page }) => {
  await signInPage(page);
  const n = await freshOrder(page);
  await openOrder(page, n);
  await moveButton(page, 'Start preparing').click();
  await expect(panel(page).locator('header .status')).toHaveText('Preparing');
  await exposed(page, 'polite', `Order #${n} is now Preparing`);
  await moveButton(page, 'Cancel').click();
  await reasonField(page).fill('   ');
  await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
  await expect(panelMessage(page)).toHaveText('Enter a reason');
  await exposed(page, 'assertive', 'Enter a reason');
  await panel(page).getByRole('button', { name: 'Keep order' }).click();
  await page.route(`**/api/staff/orders/${n}`, (route) => route.abort());
  const { version } = await (await staffFetch(server, `/api/staff/orders/${n}`, { cookie: apiCookie })).json();
  const elena = await signIn(server, 'elena');
  const res = await staffFetch(server, `/api/staff/orders/${n}/status`, { method: 'POST', cookie: elena, body: { version, to: 'Ready' } });
  expect(res.status).toBe(200);
  const label = (await res.json()).history.at(-1).time.label;
  await moveButton(page, 'Mark ready').click();
  const text = `Elena changed this order to Ready at ${label}`;
  await expect(panelMessage(page)).toHaveText(text);
  await exposed(page, 'assertive', text);
});

test('FR-AX-02 the open problems list exposes a handled note to screen readers', async ({ page }) => {
  const n = roles.orders.collected;
  await editOrders(page, (body) => ({ ...body, openProblems: 1 }));
  try {
    await signInPage(page);
    await openProblems(page);
    await noteRow(page, n).getByRole('button', { name: 'Mark handled' }).click();
    await expect(problemsPanel(page)).toContainText('No open problems');
    await exposed(page, 'polite', `Note on #${n} marked handled`);
  } finally {
    restoreNote();
  }
});

const focused = (page) => page.evaluate(() => {
  const e = document.activeElement;
  return e?.id ? `#${e.id}` : e?.dataset.to ? `move ${e.dataset.to}` : e?.tagName;
});

test('FR-AX-01 after a refused change, a conflict or no answer, focus is back on the reason field, the pressed button, or the order heading when that button is gone', async ({ page }) => {
  await signInPage(page);
  const n = await freshOrder(page);
  await openOrder(page, n);
  await page.route(`**/api/staff/orders/${n}`, (route) => route.abort());
  const elena = await signIn(server, 'elena');
  const elenaMoves = async (to) => {
    const { version } = await (await staffFetch(server, `/api/staff/orders/${n}`, { cookie: apiCookie })).json();
    const res = await staffFetch(server, `/api/staff/orders/${n}/status`, { method: 'POST', cookie: elena, body: { version, to } });
    expect(res.status).toBe(200);
    return (await res.json()).history.at(-1).time.label;
  };
  await moveButton(page, 'Cancel').click();
  await reasonField(page).fill('   ');
  await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
  await expect(panelMessage(page)).toHaveText('Enter a reason');
  await expect.poll(() => focused(page), { message: 'a reason of spaces' }).toBe('#cancel-reason');
  await reasonField(page).fill('Out of rice');
  let label = await elenaMoves('Preparing');
  await panel(page).getByRole('button', { name: 'Confirm cancel' }).click();
  await expect(panelMessage(page)).toHaveText(`Elena changed this order to Preparing at ${label}`);
  await expect.poll(() => focused(page), { message: 'a conflict on Confirm cancel' }).toBe('#confirm-cancel');
  await panel(page).getByRole('button', { name: 'Keep order' }).click();
  label = await elenaMoves('Ready');
  await moveButton(page, 'Mark ready').click();
  await expect(panelMessage(page)).toHaveText(`Elena changed this order to Ready at ${label}`);
  await expect.poll(() => focused(page), { message: 'a conflict that takes Mark ready away' }).toBe('#panel-heading');
  await page.route(STATUS, (route) => route.abort());
  await moveButton(page, 'Mark collected').click();
  await confirmDialog(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(panelMessage(page)).toHaveText(NOT_SAVED);
  await expect.poll(() => focused(page), { message: 'no answer' }).toBe('move Collected');
});
