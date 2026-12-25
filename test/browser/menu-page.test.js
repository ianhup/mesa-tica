// Every menu state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them") with the demo set and the long-text set, then the story checks.
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, openDb, signIn, staffFetch } from '../helpers.js';
import { STATES, WIDTHS, MOMENT, CLOSED_MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet, longTextSet, photoFile } from './data-sets.js';

const MENU_STATES = STATES.filter((s) => s.page === 'menu');
const CART_KEY = 'mesa-tica.cart';

let open; // server at MOMENT, with the demo set
let closed; // server at CLOSED_MOMENT, seed menu only
let roles;
// The long-text set's pair: { open, closed, roles }, both servers running longTextSet.
const long = {};

async function serverAt(now) {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  return startServer({ dataDir, now });
}

test.beforeAll(async () => {
  [open, closed] = await Promise.all([serverAt(MOMENT), serverAt(CLOSED_MOMENT)]);
  // Only the open server gets the demo set: from 002 on demoSet places orders, which the
  // closed server refuses. The closed states need only the seed menu.
  roles = await demoSet(open);
  // The long set places orders too, so its closed server is filled at MOMENT and then moved
  // to CLOSED_MOMENT. The 99 × plain cart is placed by Confirmed, Last order kept and Copy
  // failed at both widths; plain's stock is raised so it never runs out (it shows no label).
  [long.open, long.closed] = await Promise.all([serverAt(MOMENT), serverAt(MOMENT)]);
  [long.roles] = await Promise.all([longTextSet(long.open), longTextSet(long.closed)]);
  await long.closed.clock.set(CLOSED_MOMENT);
  for (const s of [long.open, long.closed]) {
    const db = openDb(s.dataDir);
    db.prepare('UPDATE Dish SET stock = 99999 WHERE code = ?').run(long.roles.dishes.plain.code);
    db.close();
  }
});

test.afterAll(async () => {
  await Promise.all([open, closed, long.open, long.closed].map((s) => s?.close()));
  // Every state runs at both widths with both sets; a state with no setup can never be checked.
  // (Each failing state also fails its own test.)
  const missing = MENU_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`menu states never checked at 1280 and 390 with the demo and long sets: ${missing.join(', ')}`);
});

// --- Helpers shared by the reach entries and the story checks ---

const dish = (page, name) => page.locator('article.dish', { has: page.getByRole('heading', { name, exact: true }) });

// Opens the menu and waits for the dishes.
async function gotoMenu(page, server) {
  await page.goto(server.baseUrl + '/');
  await expect(page.locator('article.dish').first()).toBeVisible();
}

// Puts a cart in localStorage before the page's scripts run.
async function storeCart(page, cart) {
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('stored')) {
      localStorage.setItem(key, value);
      sessionStorage.setItem('stored', '1');
    }
  }, [CART_KEY, JSON.stringify(cart)]);
}

const PHONE = (page) => page.viewportSize().width < 960; // under 60em
const addButton = (page, name) => page.getByRole('button', { name: `Add ${name}`, exact: true });
const cartLine = (page, name) => page.locator('#cart li.cart-line', { has: page.getByText(name, { exact: true }) });
const describedText = (locator) =>
  locator.evaluate((e) => e.getAttribute('aria-describedby').split(/\s+/)
    .map((id) => document.getElementById(id)).filter((d) => d?.checkVisibility()).map((d) => d.textContent.trim()));

// At phone width the cart is in a dialog behind View cart (research R10).
async function showCart(page) {
  if (PHONE(page) && !(await page.locator('#cart-dialog').evaluate((d) => d.open))) {
    await page.getByRole('button', { name: 'View cart' }).click();
  }
  await expect(page.locator('#cart')).toBeVisible();
}

async function addDishes(page, cart, roles) {
  for (const { dishCode, quantity } of cart) {
    const name = Object.values(roles.dishes).find((d) => d.code === dishCode)?.name ??
      (await page.locator(`article.dish[data-code="${dishCode}"] .dish-name`).textContent());
    for (let i = 0; i < quantity; i++) await addButton(page, name).click();
  }
}

// Presses Tab until the locator has focus.
async function tabTo(page, locator) {
  for (let i = 0; i < 150; i++) {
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

const PLACING = 'Placing your order…';
const TOO_MANY = 'Too many orders from this connection. Try again in a few minutes.';
const NOT_CONFIRMED = 'Not confirmed yet. Press Place order to try again.';
const LAST_KEY = 'mesa-tica.lastConfirmation';
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const orderPosts = (page) => {
  const bodies = [];
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/api/orders') && bodies.push(JSON.parse(r.postData())));
  return bodies;
};

// Fills the demo cart, opens it, and presses Place order.
async function pressPlaceOrder(page, server, roles) {
  await gotoMenu(page, server);
  await addDishes(page, roles.cart, roles);
  await showCart(page);
  await page.locator('#place-order').click();
}

async function confirmDemoOrder(page, server, roles) {
  await pressPlaceOrder(page, server, roles);
  await expect(page.locator('#cart .confirmation')).toContainText('Pay at pickup');
}

// The menu answer of the closed server, made to say open, so Place order can be pressed.
async function menuSaysOpen(page) {
  await page.route('**/api/menu', async (route) => {
    const res = await route.fetch();
    route.fulfill({ response: res, json: { ...(await res.json()), open: true, closesAt: '21:00', nextOpening: null } });
  });
}

// States that save a dish photo get their own server with their data set, so the Open state and
// its reference image never see a photo (004 T284). Closed after each test.
const spare = [];
const OWN = new Set(['Dish with photo']);
async function ownServers(set) {
  const s = await serverAt(MOMENT);
  spare.push(s);
  return { open: s, closed: s, roles: await (set === 'demo' ? demoSet : longTextSet)(s) };
}
test.afterEach(async () => {
  while (spare.length) await spare.pop().close();
});

// State name → async (page, { open, closed, roles }) that opens the menu page and brings it to
// that state. Each story phase (A1 to A5) adds its states.
const reach = {
  async Submitting(page, { open, roles }) {
    await page.route('**/api/orders', () => {}); // the answer never comes
    await pressPlaceOrder(page, open, roles);
    await expect(page.locator('#cart-locked')).toHaveText(PLACING);
  },
  async 'Not confirmed yet'(page, { open, roles }) {
    await page.route('**/api/orders', (route) => route.abort());
    await pressPlaceOrder(page, open, roles);
    await expect(page.locator('#cart-locked')).toHaveText(NOT_CONFIRMED);
  },
  async 'Menu changed (conflict)'(page, { open }) {
    await storeCart(page, { lines: [{ dishCode: 'M1', quantity: 1, price: 4000, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 }], submissionId: null, locked: false });
    await gotoMenu(page, open);
    await showCart(page);
    await page.locator('#place-order').click();
    await expect(page.locator('#cart-message')).toContainText('Chicken casado now costs ₡4,500 (was ₡4,000)');
  },
  async 'Refused: closed'(page, { closed, roles }) {
    await menuSaysOpen(page);
    await pressPlaceOrder(page, closed, roles);
    await expect(page.locator('#cart-message')).toHaveText('We are closed. Opens tomorrow at 10:00');
  },
  // 001 FR-A3-28: the server's 429 is given by page.route, so no server is ever at its limit.
  async 'Refused: too many orders'(page, { open, roles }) {
    await page.route('**/api/orders', (route) => route.fulfill({ status: 429, json: { reason: 'too_many_orders' } }));
    await pressPlaceOrder(page, open, roles);
    await expect(page.locator('#cart-message')).toHaveText(TOO_MANY);
  },
  async Confirmed(page, { open, roles }) {
    await confirmDemoOrder(page, open, roles);
  },
  async 'Last order kept'(page, { open, roles }) {
    await confirmDemoOrder(page, open, roles);
    await page.reload();
    await expect(page.locator('#last-order')).toContainText('Your last order');
  },
  async 'Copy failed'(page, { open, roles }) {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('not allowed'));
    });
    await confirmDemoOrder(page, open, roles);
    await page.locator('#cart').getByRole('button', { name: 'Copy link' }).click();
    await expect(page.locator('#cart .copy-result')).toHaveText('Copy the link by hand');
  },
  async 'Empty cart'(page, { open }) {
    await gotoMenu(page, open);
    await showCart(page);
    await expect(page.locator('#cart')).toContainText('Your cart is empty');
  },
  async 'Quantity refused'(page, { open, roles }) {
    await gotoMenu(page, open);
    await addButton(page, roles.dishes.plain.name).click();
    await showCart(page);
    const field = page.getByLabel(`Quantity of ${roles.dishes.plain.name}`);
    await field.fill('1.5');
    await field.press('Enter');
    await expect(cartLine(page, roles.dishes.plain.name).locator('.field-error')).toHaveText('Enter a whole number from 1 to 99');
    await expect(field).toHaveValue('1');
  },
  async Loading(page, { open }) {
    await page.route('**/api/menu', () => {}); // never answered
    await page.goto(open.baseUrl + '/');
    await expect(page.locator('.block[data-kind="loading"]')).toBeVisible();
  },
  async 'Menu error'(page, { open }) {
    await page.route('**/api/menu', (route) => route.abort());
    await page.goto(open.baseUrl + '/');
    await expect(page.locator('.block[data-kind="error"]')).toContainText('The menu could not load');
  },
  async 'No dishes'(page, { open }) {
    await page.route('**/api/menu', async (route) => {
      const res = await route.fetch();
      route.fulfill({ response: res, json: { ...(await res.json()), dishes: [] } });
    });
    await page.goto(open.baseUrl + '/');
    await expect(page.locator('#dishes .block[data-kind="empty"]')).toContainText('No dishes available right now');
  },
  async Open(page, { open }) {
    await gotoMenu(page, open);
  },
  async Closed(page, { closed }) {
    await gotoMenu(page, closed);
  },
  async 'Sold out dish'(page, { open, roles }) {
    await gotoMenu(page, open);
    await dish(page, roles.dishes.soldOut.name).scrollIntoViewIfNeeded();
  },
  async 'No matches'(page, { open }) {
    await gotoMenu(page, open);
    await page.getByLabel('Search the menu').fill('pizza');
    await expect(page.locator('#dishes .block[data-kind="empty"]')).toContainText('No dishes match');
  },
  async 'Contains nuts'(page, { open, roles }) {
    await gotoMenu(page, open);
    await dish(page, roles.dishes.nuts.name).locator('.nuts').scrollIntoViewIfNeeded();
  },
  // 004 M6: a JPEG saved on the Chicken casado through the staff save route, then the menu loaded.
  async 'Dish with photo'(page, { open }) {
    await gotoMenu(page, open);
    const photo = (await photoFile(page)).buffer.toString('base64');
    const cookie = await signIn(open, 'luis');
    const { dishes } = await (await staffFetch(open, '/api/staff/menu', { cookie })).json();
    const { version } = dishes.find((d) => d.code === 'M1');
    const res = await staffFetch(open, '/api/staff/menu/M1', { method: 'POST', cookie, body: { version, changes: { photo } } });
    if (res.status !== 200) throw new Error(`photo save got ${res.status}: ${await res.text()}`);
    await page.reload();
    const img = page.locator('article.dish[data-code="M1"] .dish-photo img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  },
  // 001 FR-A1-12: the Open setup; the Iced tea has no photo in either set.
  async 'Dish without photo'(page, { open }) {
    await gotoMenu(page, open);
    const placeholder = page.locator('article.dish[data-code="D2"] .dish-photo .dish-photo-placeholder');
    await placeholder.scrollIntoViewIfNeeded();
    await expect(placeholder).toBeVisible();
  },
  async 'Low stock'(page, { open, roles }) {
    await gotoMenu(page, open);
    const label = dish(page, roles.dishes.lowStock.name).locator('.dish-label[data-kind="low"]');
    await expect(label).toHaveText('Only 3 left');
    await label.scrollIntoViewIfNeeded();
  },
};

for (const set of ['demo', 'long']) {
  for (const { state } of MENU_STATES) {
    for (const width of WIDTHS) {
      test(`${state} at ${width}${set === 'demo' ? '' : ' (long text)'}`, async ({ page }) => {
        const servers = OWN.has(state) ? await ownServers(set) : set === 'demo' ? { open, closed, roles } : long;
        guardRequests(page, [servers.open.baseUrl, servers.closed.baseUrl]);
        await page.clock.setFixedTime(new Date(MOMENT));
        await page.setViewportSize({ width, height: 900 });
        if (!reach[state]) throw new Error(`no setup yet for menu state "${state}"`);
        await reach[state](page, servers);
        // A message fades in; axe would measure its contrast half-way.
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        await checkState(page, { page: 'menu', state, width, set });
      });
    }
  }
}

// --- Story A1 ---

test('FR-A1-03 the sold-out dish says "Sold out" in text', async ({ page }) => {
  await gotoMenu(page, open);
  await expect(dish(page, roles.dishes.soldOut.name).locator('.dish-label')).toHaveText('Sold out');
  await expect(dish(page, roles.dishes.plain.name)).not.toContainText('Sold out');
});

test('FR-A1-06 the open server shows "Open now" and the closing time', async ({ page }) => {
  await gotoMenu(page, open);
  await expect(page.locator('#open-status')).toHaveText('Open now · Closes at 21:00');
});

test('FR-A1-09 the closed server shows "Closed. Opens tomorrow at 10:00"', async ({ page }) => {
  await gotoMenu(page, closed);
  await expect(page.locator('#open-status')).toHaveText('Closed. Opens tomorrow at 10:00');
});

test('FR-A1-01 every card shows name, description, ingredients, price and tags', async ({ page }) => {
  await gotoMenu(page, open);
  await expect(page.locator('article.dish')).toHaveCount(12);
  const m1 = dish(page, roles.dishes.plain.name);
  await expect(m1).toContainText('Rice, beans, chicken, salad and plantain.');
  await expect(m1).toContainText('Ingredients: rice, beans, chicken, salad, plantain');
  await expect(m1.locator('.price')).toHaveText('₡4,500');
  await expect(m1.locator('.tag')).toHaveText(['gluten free', 'nut free']);
});

test('FR-A2-07 Menu error: Try again loads the menu and keeps the stored cart', async ({ page }) => {
  const cart = { lines: [{ dishCode: 'M1', quantity: 2, price: 4500, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 }], submissionId: null, locked: false };
  await storeCart(page, cart);
  await page.route('**/api/menu', (route) => route.abort());
  await page.goto(open.baseUrl + '/');
  await expect(page.locator('.block[data-kind="error"]')).toBeVisible();
  await page.unroute('**/api/menu');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('article.dish')).toHaveCount(12);
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), CART_KEY))).toEqual(cart);
});

// --- Iteration 2: photos on the dish cards (FR-A1-11 to -13, research R20, R21) ---

// Its own server at MOMENT with the demo set, so no other menu state sees a photo, and a canvas
// JPEG put on each dish in codes ('all': every dish) through openDb. Closed after the test.
async function photoServer(page, codes) {
  const s = await ownServers('demo');
  const { buffer } = await photoFile(page);
  const db = openDb(s.open.dataDir);
  try {
    const all = codes === 'all' ? db.prepare('SELECT code FROM Dish').all().map((r) => r.code) : codes;
    for (const code of all) {
      const id = db.prepare("INSERT INTO DishPhoto (type, bytes) VALUES ('image/jpeg', ?)").run(buffer).lastInsertRowid;
      db.prepare('UPDATE Dish SET photoId = ? WHERE code = ?').run(id, code);
    }
  } finally {
    db.close();
  }
  return s.open;
}

const card = (page, code) => page.locator(`article.dish[data-code="${code}"]`);
const frameSize = (c) => c.locator('.dish-photo').evaluate((f) => {
  const r = f.getBoundingClientRect();
  return [r.width, r.height];
});
const photoPaths = (page) => {
  const paths = [];
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname;
    if (p.startsWith('/photos/')) paths.push(p);
  });
  return paths;
};

test('FR-A1-11 a dish with a photo shows one img above its name, from this server, with the dish name as its text', async ({ page }) => {
  const s = await photoServer(page, ['M1']);
  const elsewhere = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== s.baseUrl && u.protocol !== 'blob:' && u.protocol !== 'data:') elsewhere.push(r.url());
  });
  await gotoMenu(page, s);
  const m1 = card(page, 'M1');
  await expect(m1.locator('img')).toHaveCount(1);
  const img = m1.locator('.dish-photo img');
  await expect(img).toHaveAttribute('alt', 'Chicken casado');
  const src = await img.getAttribute('src');
  expect(src).toMatch(/^\/photos\/\d+$/);
  expect(await img.evaluate((i) => i.src)).toBe(s.baseUrl + src);
  expect(await m1.evaluate((c) => {
    const frame = c.querySelector('.dish-photo');
    const name = c.querySelector('h2');
    return Boolean(frame.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      frame.getBoundingClientRect().bottom <= name.getBoundingClientRect().top;
  })).toBe(true);
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect(elsewhere).toEqual([]);
});

for (const width of WIDTHS) {
  test(`FR-A1-12 at ${width} a dish with no photo shows the hidden placeholder in a frame the size of a photo's`, async ({ page }) => {
    const s = await photoServer(page, ['M1']);
    await page.setViewportSize({ width, height: 900 });
    await gotoMenu(page, s);
    const d2 = card(page, 'D2');
    const placeholder = d2.locator('.dish-photo .dish-photo-placeholder');
    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    await expect(d2.locator('img')).toHaveCount(0);
    await expect(card(page, 'M1').locator('.dish-photo img')).toHaveCount(1);
    const size = await frameSize(card(page, 'M1'));
    expect(size[0]).toBeGreaterThan(0);
    // Within a pixel: the grid's columns can differ by a fraction of one.
    const [w, h] = await frameSize(d2);
    expect(Math.abs(w - size[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(h - size[1])).toBeLessThanOrEqual(1);
  });
}

test('FR-A1-12 a photo answered 404 is replaced by the placeholder, and the card keeps its name, price and Add', async ({ page }) => {
  const s = await photoServer(page, ['M1']);
  await page.route('**/photos/*', (route) => route.fulfill({ status: 404, json: { reason: 'not_found' } }));
  await gotoMenu(page, s);
  const m1 = card(page, 'M1');
  await m1.scrollIntoViewIfNeeded();
  await expect(m1.locator('.dish-photo .dish-photo-placeholder')).toHaveCount(1);
  await expect(m1.locator('img')).toHaveCount(0);
  await expect(m1.locator('.dish-name')).toHaveText('Chicken casado');
  await expect(m1.locator('.price')).toHaveText('₡4,500');
  await expect(addButton(page, 'Chicken casado')).toBeEnabled();
});

test('FR-A1-13 every photo is lazy with width 1200 and height 900, and at 390 the last one loads only after a scroll', async ({ page }) => {
  const s = await photoServer(page, 'all');
  const asked = photoPaths(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await gotoMenu(page, s);
  const imgs = page.locator('article.dish .dish-photo img');
  await expect(imgs).toHaveCount(12);
  for (const img of await imgs.all()) {
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('width', '1200');
    await expect(img).toHaveAttribute('height', '900');
  }
  const first = imgs.first();
  await expect.poll(() => first.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  const last = page.locator('article.dish').last();
  const lastSrc = await last.locator('img').getAttribute('src');
  expect(asked).not.toContain(lastSrc);
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => asked.includes(lastSrc)).toBe(true);
});

test('FR-A1-13 with every photo held, names, prices and Add show and work, and the card does not move when its photo arrives', async ({ page }) => {
  const s = await photoServer(page, 'all');
  let release;
  const released = new Promise((done) => (release = done));
  const held = photoPaths(page);
  await page.route('**/photos/*', async (route) => {
    await released;
    await route.continue();
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await gotoMenu(page, s);
  const cards = page.locator('article.dish');
  await expect(cards).toHaveCount(12);
  for (const c of await cards.all()) {
    await expect(c.locator('.dish-name')).not.toBeEmpty();
    await expect(c.locator('.price')).toHaveText(/^₡/);
    await expect(c.locator('button.add')).toBeAttached();
  }
  await expect.poll(() => held.length).toBeGreaterThan(0);
  const m1 = card(page, 'M1');
  await addButton(page, 'Chicken casado').click();
  await expect(cartLine(page, 'Chicken casado')).toBeVisible();
  // Measured after the click, which may scroll Add into view (005 iteration 2 made the cards taller).
  const before = await m1.boundingBox();
  release();
  const img = m1.locator('.dish-photo img');
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect(await m1.boundingBox()).toEqual(before);
});

test('FR-AX-01 Tab never stops on a photo or a placeholder', async ({ page }) => {
  const s = await photoServer(page, ['M1']);
  await gotoMenu(page, s);
  const lastAdd = page.locator('article.dish button.add').last();
  let reachedLast = false;
  for (let i = 0; i < 80 && !reachedLast; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const a = document.activeElement;
      return { photo: a.tagName === 'IMG' || Boolean(a.closest('.dish-photo')), name: a.textContent.trim().slice(0, 40) };
    });
    expect(stop.photo, `Tab stopped on "${stop.name}"`).toBe(false);
    reachedLast = await lastAdd.evaluate((e) => e === document.activeElement);
  }
  expect(reachedLast).toBe(true);
});

// --- Story A2 ---

test('FR-A2-04 FR-A2-05 each cart line shows name, unit price, quantity field and subtotal', async ({ page }) => {
  await gotoMenu(page, open);
  await addDishes(page, roles.cart, roles);
  const expected = [['Chicken casado', '₡4,500', '1', '₡4,500'], ['Cheese empanada', '₡1,400', '1', '₡1,400'], ['Iced tea', '₡1,000', '2', '₡2,000']];
  for (const [name, unit, quantity, subtotal] of expected) {
    const line = cartLine(page, name);
    await expect(line.locator('.unit-price')).toHaveText(unit);
    await expect(page.getByLabel(`Quantity of ${name}`)).toHaveValue(quantity);
    await expect(line.locator('.subtotal')).toHaveText(subtotal);
  }
  await expect(page.locator('#cart-total')).toHaveText('₡7,900');
  const tea = page.getByLabel('Quantity of Iced tea');
  await tea.fill('3');
  await tea.press('Enter');
  await expect(page.locator('#cart-total')).toHaveText('₡8,900');
  await page.getByRole('button', { name: 'Remove Cheese empanada' }).click();
  await expect(page.locator('#cart-total')).toHaveText('₡7,500');
  await page.reload();
  await expect(page.locator('#cart-total')).toHaveText('₡7,500');
});

test('FR-A2-08 Place order is off with "Your cart is empty" as its reason', async ({ page }) => {
  await gotoMenu(page, open);
  const place = page.locator('#place-order');
  await expect(place).toBeDisabled();
  expect(await describedText(place)).toEqual(['Your cart is empty']);
  await addButton(page, roles.dishes.plain.name).click();
  await expect(place).toBeEnabled();
});

test('FR-A1-10 on the closed server the cart can be filled and Place order is off with the closed reason', async ({ page }) => {
  await gotoMenu(page, closed);
  await addButton(page, roles.dishes.plain.name).click();
  await expect(cartLine(page, roles.dishes.plain.name)).toBeVisible();
  const place = page.locator('#place-order');
  await expect(place).toBeDisabled();
  expect(await describedText(place)).toEqual(['Closed. Opens tomorrow at 10:00']);
});

test('FR-A1-04 the sold-out Add is off and points to "Sold out"', async ({ page }) => {
  await gotoMenu(page, open);
  const add = addButton(page, roles.dishes.soldOut.name);
  await expect(add).toBeDisabled();
  expect(await describedText(add)).toEqual(['Sold out']);
});

test('FR-AX-02 the live region announces the new total and the quantity correction', async ({ page }) => {
  await gotoMenu(page, open);
  await addButton(page, roles.dishes.plain.name).click();
  await expect(page.locator('#announce')).toHaveText('Cart total ₡4,500');
  const field = page.getByLabel(`Quantity of ${roles.dishes.plain.name}`);
  await field.fill('2');
  await field.press('Enter');
  await expect(page.locator('#announce')).toHaveText('Cart total ₡9,000');
  await field.fill('abc');
  await field.press('Enter');
  await expect(page.locator('#announce')).toHaveText('Enter a whole number from 1 to 99');
});

test('FR-AX-01 add, quantity and remove with the keyboard only', async ({ page }) => {
  await gotoMenu(page, open);
  const visibleFocus = () => page.evaluate(() => document.activeElement.matches(':focus-visible'));
  const add = addButton(page, roles.dishes.plain.name);
  await tabTo(page, add);
  expect(await visibleFocus()).toBe(true);
  await page.keyboard.press('Enter');
  const field = page.getByLabel(`Quantity of ${roles.dishes.plain.name}`);
  await tabTo(page, field);
  expect(await visibleFocus()).toBe(true);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('4');
  await page.keyboard.press('Enter');
  await expect(page.locator('#cart-total')).toHaveText('₡18,000');
  const remove = page.getByRole('button', { name: `Remove ${roles.dishes.plain.name}` });
  await tabTo(page, remove);
  expect(await visibleFocus()).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('#cart')).toContainText('Your cart is empty');
  await expect(page.locator('#cart-heading')).toBeFocused();
});

test('R10 at 390 View cart opens the dialog with focus on its heading; Escape and Close return focus to the bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await gotoMenu(page, open);
  await addButton(page, roles.dishes.plain.name).click();
  await expect(page.locator('.cart-bar')).toContainText('1 item · ₡4,500');
  const view = page.getByRole('button', { name: 'View cart' });
  const dialog = page.locator('#cart-dialog');
  await view.click();
  await expect(dialog).toHaveAttribute('open');
  await expect(page.locator('#cart-heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toHaveAttribute('open');
  await expect(view).toBeFocused();
  await view.click();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).not.toHaveAttribute('open');
  await expect(view).toBeFocused();
});

// --- Story A3 ---

test('FR-A3-06 while the answer is held, Place order is off and the cart locked, each naming #cart-locked', async ({ page }) => {
  await page.route('**/api/orders', () => {});
  await pressPlaceOrder(page, open, roles);
  await expect(page.locator('#cart-locked')).toHaveText(PLACING);
  const off = page.locator('#place-order, #cart input, #cart-lines button, article.dish button');
  expect(await off.count()).toBeGreaterThan(10);
  for (const control of await off.all()) {
    await expect(control).toBeDisabled();
    expect(await describedText(control)).toContain(PLACING);
  }
});

test('FR-A3-18 the confirmation shows the number, Received, the link, Copy link, the tip and Pay at pickup', async ({ page }) => {
  await confirmDemoOrder(page, open, roles);
  const c = page.locator('#cart .confirmation');
  await expect(c.locator('.order-number')).toHaveText(/^Order #\d+$/);
  await expect(c.locator('.status')).toHaveText('Received');
  await expect(c.getByLabel('Tracking link')).toHaveValue(new RegExp(`^${open.baseUrl}/track/[A-Za-z0-9_-]{22}$`));
  await expect(c.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(c).toContainText('Save this link: paste it into a note or bookmark the tracking page.');
  await expect(c).toContainText('Pay at pickup');
  await expect(page.locator('#cart')).toContainText('Your cart is empty');
  expect((await stored(page, CART_KEY)).lines).toEqual([]);
});

for (const width of WIDTHS) {
  test(`FR-AX-01 at ${width} Place order by keyboard moves focus to the confirmation`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoMenu(page, open);
    await addDishes(page, roles.cart, roles);
    await showCart(page);
    await tabTo(page, page.locator('#place-order'));
    await page.keyboard.press('Enter');
    const c = page.locator('#cart .confirmation');
    await expect(c).toContainText('Pay at pickup');
    await expect(c.locator('.order-number')).toBeFocused();
    expect(await page.evaluate(() => document.activeElement.matches(':focus-visible'))).toBe(true);
  });
}

test('FR-A3-19 Copy link says "Link copied", and on failure selects the link with "Copy the link by hand"', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await confirmDemoOrder(page, open, roles);
  const link = await page.locator('#cart').getByLabel('Tracking link').inputValue();
  await page.locator('#cart').getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('#cart .copy-result')).toHaveText('Link copied');
  await expect(page.locator('#announce')).toHaveText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await page.locator('#cart').getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('#cart .copy-result')).toHaveText('Copy the link by hand');
  const field = page.locator('#cart').getByLabel('Tracking link');
  await expect(field).toBeFocused();
  expect(await field.evaluate((f) => f.value.slice(f.selectionStart, f.selectionEnd))).toBe(link);
  await expect(field).toHaveAttribute('readonly');
});

test('FR-A3-20 a lost answer shows Not confirmed yet, keeps the cart locked, and the retry sends the same submissionId', async ({ page }) => {
  const posts = orderPosts(page);
  await page.route('**/api/orders', (route) => route.abort());
  await pressPlaceOrder(page, open, roles);
  await expect(page.locator('#cart-locked')).toHaveText(NOT_CONFIRMED);
  await expect(page.locator('#announce')).toHaveText(NOT_CONFIRMED);
  await expect(page.getByLabel('Quantity of Iced tea')).toBeDisabled();
  await expect(page.locator('#place-order')).toBeEnabled();
  await page.reload();
  await showCart(page);
  await expect(page.locator('#cart-locked')).toHaveText(NOT_CONFIRMED);
  await page.unroute('**/api/orders');
  await page.locator('#place-order').click();
  await expect(page.locator('#cart .confirmation')).toBeVisible();
  expect(posts.length).toBe(2);
  expect(posts[1].submissionId).toBe(posts[0].submissionId);
  expect(posts[1].items).toEqual(posts[0].items);
});

test('FR-A3-25 after a reload the last order shows with Dismiss, and Dismiss removes it', async ({ page }) => {
  await confirmDemoOrder(page, open, roles);
  const number = await page.locator('#cart .order-number').textContent();
  await page.reload();
  const card = page.locator('#last-order');
  await expect(card).toContainText(number);
  await expect(card.locator('.status')).toHaveText('Received');
  await card.getByRole('button', { name: 'Dismiss' }).click();
  await expect(card).toBeHidden();
  expect(await stored(page, LAST_KEY)).toBeNull();
  await page.reload();
  await expect(page.locator('article.dish').first()).toBeVisible();
  await expect(page.locator('#last-order')).toBeHidden();
});

test('FR-A3-25 a retry answered with a later status still shows and stores Received', async ({ page }) => {
  await page.route('**/api/orders', (route) => route.fulfill({
    json: { number: 77, trackingLink: '/track/AbCdEfGhIjKlMnOpQrStUv', status: 'Preparing', submittedAt: MOMENT, total: 7900 },
  }));
  await confirmDemoOrder(page, open, roles);
  await expect(page.locator('#cart .confirmation .status')).toHaveText('Received');
  expect(await stored(page, LAST_KEY)).toEqual({ number: 77, trackingLink: '/track/AbCdEfGhIjKlMnOpQrStUv', status: 'Received' });
});

for (const status of [500, 404]) {
  test(`FR-A3-24 a ${status} from POST /api/orders unlocks the cart and says "Something went wrong. Try again."`, async ({ page }) => {
    await page.route('**/api/orders', (route) => route.fulfill({ status, json: { reason: status === 500 ? 'server_error' : 'not_found' } }));
    await pressPlaceOrder(page, open, roles);
    await expect(page.locator('#cart-message')).toHaveText('Something went wrong. Try again.');
    await expect(page.locator('#cart-locked')).toBeHidden();
    await expect(page.getByLabel('Quantity of Iced tea')).toBeEnabled();
    expect((await stored(page, CART_KEY)).locked).toBe(false);
    expect((await stored(page, CART_KEY)).submissionId).toMatch(/^[0-9a-f]{32}$/);
  });
}

test('FR-A3-26 no request URL or body ever holds the kept token', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sent = [];
  page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
  await confirmDemoOrder(page, open, roles);
  const token = (await stored(page, LAST_KEY)).trackingLink.split('/').pop();
  await page.reload();
  await page.locator('#last-order').getByRole('button', { name: 'Copy link' }).click();
  await page.locator('#last-order').getByRole('button', { name: 'Dismiss' }).click();
  await page.reload();
  await expect(page.locator('article.dish').first()).toBeVisible();
  expect(sent.length).toBeGreaterThan(4);
  for (const s of sent) expect(s).not.toContain(token);
});

test('FR-AX-02 the change list, Not confirmed yet and the confirmation are announced', async ({ page }) => {
  await storeCart(page, { lines: [{ dishCode: 'M1', quantity: 1, price: 4000, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 }], submissionId: null, locked: false });
  await gotoMenu(page, open);
  await page.route('**/api/orders', (route) => route.abort());
  await page.locator('#place-order').click();
  await expect(page.locator('#announce')).toHaveText(NOT_CONFIRMED);
  await page.unroute('**/api/orders');
  await page.locator('#place-order').click();
  await expect(page.locator('#announce')).toContainText('Chicken casado now costs ₡4,500 (was ₡4,000)');
  await expect(page.locator('#cart-total')).toHaveText('₡4,500');
  await page.locator('#place-order').click();
  await expect(page.locator('#announce')).toHaveText(/^Order #\d+ placed\. Status Received\. Pay at pickup\.$/);
});

test('FR-AX-02 at 390 the open phone cart exposes the cart total, a refused quantity, the menu changes, "Placing your order…" and the confirmation to screen readers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await storeCart(page, { lines: [{ dishCode: 'M1', quantity: 1, price: 4000, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 }], submissionId: null, locked: false });
  await gotoMenu(page, open);
  await showCart(page);
  const exposed = (text) => expect.poll(() => liveRegions(page), { message: text }).toContain(`polite: ${text}`);
  const field = page.getByLabel('Quantity of Chicken casado');
  await field.fill('2');
  await field.press('Enter');
  await exposed('Cart total ₡8,000');
  await field.fill('1.5');
  await field.press('Enter');
  await exposed('Enter a whole number from 1 to 99');
  await page.locator('#place-order').click();
  await expect(page.locator('#announce')).toContainText('Chicken casado now costs ₡4,500 (was ₡4,000)');
  await exposed(await page.locator('#announce').textContent());
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/api/orders', async (route) => {
    await held;
    await route.continue();
  });
  await page.locator('#place-order').click();
  await exposed(PLACING);
  release();
  await expect(page.locator('#announce')).toHaveText(/^Order #\d+ placed\. Status Received\. Pay at pickup\.$/);
  await expect(page.locator('#cart-dialog')).toHaveJSProperty('open', true);
  await exposed(await page.locator('#announce').textContent());
});

test('FR-A3-09 a closed refusal keeps the cart and shows the next opening', async ({ page }) => {
  await menuSaysOpen(page);
  await pressPlaceOrder(page, closed, roles);
  await expect(page.locator('#cart-message')).toHaveText('We are closed. Opens tomorrow at 10:00');
  await expect(page.locator('#cart-total')).toHaveText('₡7,900');
  await expect(page.locator('#place-order')).toBeDisabled();
});

test('FR-A3-28 FR-AX-02 a 429 too_many_orders unlocks the cart, shows and announces the message, and Place order resends the same submissionId', async ({ page }) => {
  const posts = orderPosts(page);
  await page.route('**/api/orders', (route) => route.fulfill({ status: 429, json: { reason: 'too_many_orders' } }));
  await pressPlaceOrder(page, open, roles);
  const alert = page.locator('#cart-message .msg[data-kind="error"]');
  await expect(alert).toHaveText(TOO_MANY);
  await expect(page.locator('#announce')).toHaveText(TOO_MANY);
  await expect(page.locator('#cart-locked')).toBeHidden();
  await expect(page.getByLabel('Quantity of Iced tea')).toBeEnabled();
  await expect(page.locator('#cart-total')).toHaveText('₡7,900');
  const kept = await stored(page, CART_KEY);
  expect(kept.locked).toBe(false);
  expect(kept.lines.map((l) => [l.dishCode, l.quantity])).toEqual(roles.cart.map((l) => [l.dishCode, l.quantity]));
  const place = page.locator('#place-order');
  await expect(place).toBeEnabled();
  await place.click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].submissionId).toBe(posts[0].submissionId);
});

test('FR-A3-24 a 429 with another reason still says "Something went wrong. Try again."', async ({ page }) => {
  await page.route('**/api/orders', (route) => route.fulfill({ status: 429, json: { reason: 'slow_down' } }));
  await pressPlaceOrder(page, open, roles);
  await expect(page.locator('#cart-message')).toHaveText('Something went wrong. Try again.');
});

const focused = (page) => page.evaluate(() => {
  const e = document.activeElement;
  return e?.id ? `#${e.id}` : e?.tagName;
});

for (const width of WIDTHS) {
  test(`FR-AX-01 at ${width} focus goes back to Place order after menu changed, Not confirmed yet and too many orders, and to the cart heading after closed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await storeCart(page, { lines: [{ dishCode: 'M1', quantity: 1, price: 4000, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 }], submissionId: null, locked: false });
    await gotoMenu(page, open);
    await showCart(page);
    const place = page.locator('#place-order');
    const answer = async (handler) => {
      await page.unroute('**/api/orders');
      await page.route('**/api/orders', handler);
    };
    await place.click();
    await expect(page.locator('#cart-message')).toContainText('Chicken casado now costs ₡4,500 (was ₡4,000)');
    await expect.poll(() => focused(page), { message: 'menu changed' }).toBe('#place-order');
    await answer((route) => route.abort());
    await place.click();
    await expect(page.locator('#cart-locked')).toHaveText(NOT_CONFIRMED);
    await expect.poll(() => focused(page), { message: 'Not confirmed yet' }).toBe('#place-order');
    await answer((route) => route.fulfill({ status: 429, json: { reason: 'too_many_orders' } }));
    await place.click();
    await expect(page.locator('#cart-message')).toHaveText(TOO_MANY);
    await expect.poll(() => focused(page), { message: 'too many orders' }).toBe('#place-order');
    await answer((route) => route.fulfill({ status: 422, json: { reason: 'closed', nextOpening: { day: 'tomorrow', time: '10:00', at: '2026-12-01T16:00:00.000Z' } } }));
    await place.click();
    await expect(page.locator('#cart-message')).toHaveText('We are closed. Opens tomorrow at 10:00');
    await expect(place).toBeDisabled();
    await expect.poll(() => focused(page), { message: 'closed' }).toBe('#cart-heading');
  });
}

// --- Story A4 ---

const search = (page) => page.getByLabel('Search the menu');
const filter = (page, tag) => page.locator('button.filter', { hasText: new RegExp(`^${tag}$`) });

test('FR-A4-06 "No dishes match" and Clear search and tags empties the search and unpicks the tags', async ({ page }) => {
  await gotoMenu(page, open);
  await filter(page, 'vegan').click();
  await expect(filter(page, 'vegan')).toHaveAttribute('aria-pressed', 'true');
  await search(page).fill('pizza');
  const block = page.locator('#dishes .block[data-kind="empty"]');
  await expect(block).toContainText('No dishes match');
  await expect(page.locator('article.dish')).toHaveCount(0);
  await block.getByRole('button', { name: 'Clear search and tags' }).click();
  await expect(search(page)).toHaveValue('');
  for (const f of await page.locator('button.filter').all()) await expect(f).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('article.dish')).toHaveCount(12);
  await expect(search(page)).toBeFocused();
});

test('FR-A4-08 the Horchata card says "Contains nuts" in text and no filter offers it', async ({ page }) => {
  await gotoMenu(page, open);
  await expect(dish(page, roles.dishes.nuts.name).locator('.nuts')).toHaveText('Contains nuts');
  await expect(dish(page, roles.dishes.plain.name).locator('.nuts')).toHaveCount(0);
  await expect(page.locator('button.filter')).toHaveText(['vegan', 'vegetarian', 'gluten free', 'spicy', 'nut free']);
  for (const t of await page.locator('button.filter').allTextContents()) expect(t).not.toMatch(/nuts/i);
});

test('FR-AX-03 "{n} dishes shown" is announced after a search and a tag change', async ({ page }) => {
  await gotoMenu(page, open);
  await search(page).fill('chicken');
  await expect(page.locator('#announce')).toHaveText('2 dishes shown');
  await expect(page.locator('article.dish')).toHaveCount(2);
  await search(page).fill('');
  await filter(page, 'vegan').click();
  await expect(page.locator('#announce')).toHaveText('4 dishes shown');
  await expect(page.locator('article.dish')).toHaveCount(4);
});

test('FR-AX-01 search and tags with the keyboard only', async ({ page }) => {
  await gotoMenu(page, open);
  const visibleFocus = () => page.evaluate(() => document.activeElement.matches(':focus-visible'));
  await tabTo(page, search(page));
  expect(await visibleFocus()).toBe(true);
  await page.keyboard.type('casado');
  await expect(page.locator('article.dish')).toHaveCount(3);
  await tabTo(page, filter(page, 'vegetarian'));
  expect(await visibleFocus()).toBe(true);
  await page.keyboard.press('Space');
  await expect(filter(page, 'vegetarian')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('article.dish')).toHaveCount(1);
  await expect(dish(page, 'Vegetarian casado')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(filter(page, 'vegetarian')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('article.dish')).toHaveCount(3);
});

// --- Story A5 ---

test('FR-A5-10 the Beef empanada card shows "Only 3 left" and the Chicken casado card shows no count', async ({ page }) => {
  await gotoMenu(page, open);
  await expect(dish(page, roles.dishes.lowStock.name).locator('.dish-label[data-kind="low"]')).toHaveText('Only 3 left');
  await expect(dish(page, roles.dishes.plain.name)).not.toContainText(/left/);
});

test('FR-A5-02 typing 4 in the Beef empanada quantity keeps the previous value with "Only 3 left" next to the field', async ({ page }) => {
  await gotoMenu(page, open);
  const name = roles.dishes.lowStock.name;
  await addButton(page, name).click();
  await showCart(page);
  const field = page.getByLabel(`Quantity of ${name}`);
  await field.fill('4');
  await field.press('Enter');
  await expect(cartLine(page, name).locator('.field-error')).toHaveText('Only 3 left');
  await expect(field).toHaveValue('1');
  await expect(page.locator('#announce')).toHaveText('Only 3 left');
  await expect(page.locator('#cart-total')).toHaveText('₡1,500');
});

test('FR-A5-02 at 390 Add past the stock left or past 99 shows the limit on the dish card next to Add', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const plain = roles.dishes.plain;
  await storeCart(page, { lines: [{ dishCode: plain.code, quantity: 99, price: 4500, name: plain.name, containsNuts: false, tags: ['gluten free', 'nut free'], stock: 999 }], submissionId: null, locked: false });
  await gotoMenu(page, open);
  const low = roles.dishes.lowStock.name;
  for (let i = 0; i < 4; i++) await addButton(page, low).click();
  const lowError = dish(page, low).locator('.add-row .field-error');
  await expect(lowError).toHaveText('Only 3 left');
  await expect(lowError).toBeInViewport();
  await addButton(page, plain.name).click();
  const plainError = dish(page, plain.name).locator('.add-row .field-error');
  await expect(plainError).toHaveText('Enter a whole number from 1 to 99');
  await expect(plainError).toBeInViewport();
  const lines = (await stored(page, CART_KEY)).lines;
  expect(lines.map((l) => [l.dishCode, l.quantity])).toEqual([[plain.code, 99], [roles.dishes.lowStock.code, 3]]);
});
