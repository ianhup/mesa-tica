// What is shared across the four pages (005 contracts/browser-checks.md "design.test.js"):
// the same part's look on every page, the header and band, the layouts, the tracking page at
// 390 × 700, the confirm dialog, motion and forced colors. Test names carry the plan's IDs, so
// one story runs with -g "FR-D1-".
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, placeTracked, moveOrder, ROOT } from '../helpers.js';
import { MOMENT, CLOSED_MOMENT } from './states.js';
import { demoSet, longTextSet } from './data-sets.js';

// set → { server, roles }: one server per data set, both at MOMENT.
const shared = {};

test.beforeAll(async () => {
  for (const [set, fill] of Object.entries({ demo: demoSet, long: longTextSet })) {
    const dataDir = makeDataDir();
    runSetup(dataDir);
    const server = await startServer({ dataDir, now: MOMENT });
    shared[set] = { server, roles: await fill(server) };
  }
});

test.afterAll(async () => {
  for (const { server } of Object.values(shared)) await server.close();
});

// A server of its own, with setup's data only, for a check that saves something; closed after the test.
const spare = [];
test.afterEach(async () => {
  while (spare.length) await spare.pop().close();
});
async function freshServer() {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  const server = await startServer({ dataDir, now: MOMENT });
  spare.push(server);
  return server;
}
// A fresh server with one Collected order whose note can still be sent: { server, roles } for open().
async function noteOrder() {
  const server = await freshServer();
  const { number, token } = await placeTracked(server);
  await moveOrder(server, await signIn(server, 'luis'), number, 'Preparing', 'Ready', 'Collected');
  return { server, roles: { tracking: { note: token }, staff: { user: 'luis' }, orders: { note: number } } };
}

// Both clocks read MOMENT in every test; the server clock runs on between tests, so it is set back.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(MOMENT));
  for (const { server } of Object.values(shared)) await server.clock.set(MOMENT);
});

// The four pages by registry name. name is 'menu', 'tracking', 'staff' or 'menu-admin'; role is
// the tracking role ('received' … 'cancelled') for 'tracking'. Returns { server, roles }.
async function open(page, name, { width = 1280, height = 900, set = 'demo', role = 'received', signedIn = true } = {}) {
  const { server, roles } = typeof set === 'string' ? shared[set] : set;
  await page.setViewportSize({ width, height });
  if (!signedIn) await page.context().clearCookies();
  else if (name === 'staff' || name === 'menu-admin') {
    const [cookie, value] = (await signIn(server, roles.staff.user)).split('=');
    await page.context().addCookies([{ name: cookie, value, domain: new URL(server.baseUrl).hostname, path: '/api/staff', httpOnly: true, sameSite: 'Strict' }]);
  }
  const url = { menu: '/', tracking: `/track/${roles.tracking?.[role]}`, staff: '/staff', 'menu-admin': '/staff/menu' }[name];
  await page.goto(server.baseUrl + url);
  const ready = {
    menu: page.locator('article.dish').first(),
    tracking: page.locator('.status-lg'),
    staff: signedIn ? page.locator('#fresh') : page.getByRole('button', { name: 'Sign in' }),
    'menu-admin': page.locator('#fresh'),
  }[name];
  await expect(ready).toBeVisible();
  return { server, roles };
}

// The computed look of the first element the locator finds, to compare one part across pages.
// The board and menu admin redraw on each 2-second poll; a look taken from an element just
// replaced is empty, so it is taken again.
async function look(locator) {
  for (let i = 0; ; i++) {
    const l = await lookOnce(locator);
    if (l.color || i === 4) return l;
  }
}
async function lookOnce(locator) {
  await expect(locator.first()).toBeAttached();
  return locator.first().evaluate((el) => {
    const s = getComputedStyle(el);
    const before = getComputedStyle(el, '::before');
    const out = {};
    for (const p of ['color', 'background-color', 'border-radius', 'font-size', 'font-weight', 'padding']) out[p] = s.getPropertyValue(p);
    for (const side of ['top', 'right', 'bottom', 'left'])
      for (const p of ['width', 'style', 'color']) out[`border-${side}-${p}`] = s.getPropertyValue(`border-${side}-${p}`);
    out['::before mask-image'] = before.getPropertyValue('mask-image').replace(location.origin, ''); // same on every server
    out['::before background-color'] = before.getPropertyValue('background-color');
    return out;
  });
}

const PAGES = ['menu', 'tracking', 'staff', 'menu-admin'];
const WIDTHS = [1280, 390];

// The computed color of a token, as getComputedStyle writes colors.
function tokenColor(page, name) {
  return page.evaluate((n) => {
    const d = document.createElement('div');
    d.style.color = `var(${n})`;
    document.body.append(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  }, name);
}
const css = (locator, prop, pseudo = null) => locator.first().evaluate((e, [p, ps]) => getComputedStyle(e, ps).getPropertyValue(p), [prop, pseudo]);
const size = async (locator) => {
  const { width, height } = await box(locator);
  return { width, height };
};
const box = async (locator) => {
  const b = await locator.first().boundingBox();
  return b && Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)]));
};
const nav = (page) => page.getByRole('navigation', { name: 'Staff' });

// --- D1: one warm look on every page ---

test('FR-D1-03 the page background is --color-page on all four pages at 1280 and 390', async ({ page }) => {
  for (const name of PAGES) for (const width of WIDTHS) {
    await open(page, name, { width });
    expect(await css(page.locator('html'), 'background-color'), `${name} at ${width}`).toBe(await tokenColor(page, '--color-page'));
  }
});

test('FR-D1-04 Add, Place order, Sign in, Save, Start preparing and I got it are deep green primary buttons with light text', async ({ page }) => {
  const primary = async (locator, what) => {
    await page.mouse.move(0, 0);
    await expect(locator, what).toBeEnabled();
    await expect(locator, what).toHaveClass(/\bbtn-primary\b/);
    // toHaveCSS waits out the 150 ms change from the off look.
    await expect(locator, what).toHaveCSS('background-color', await tokenColor(page, '--color-primary'));
    await expect(locator, what).toHaveCSS('color', await tokenColor(page, '--color-on-primary'));
  };
  for (const width of WIDTHS) {
    await open(page, 'menu', { width });
    const add = page.locator('article.dish button.add').first();
    await primary(add, `Add at ${width}`);
    await add.click();
    await primary(page.locator('#place-order'), `Place order at ${width}`);
    await open(page, 'staff', { width, signedIn: false });
    await primary(page.getByRole('button', { name: 'Sign in' }), `Sign in at ${width}`);
    const { roles } = await open(page, 'staff', { width });
    await page.locator('.open-order', { hasText: `#${roles.orders.received}` }).click();
    await primary(page.locator('#panel-moves .move[data-to="Preparing"]'), `Start preparing at ${width}`);
    await open(page, 'menu-admin', { width });
    await page.locator('[data-action="edit"]').first().click();
    await primary(page.locator('#editor-save'), `Save at ${width}`);
    await open(page, 'tracking', { width, role: 'ready' });
    await primary(page.getByRole('button', { name: 'I got it' }), `I got it at ${width}`);
  }
});

test('FR-D1-05 the brand, prices, the cart count, the problems badge, a picked filter and the current step are terracotta', async ({ page }) => {
  for (const width of WIDTHS) {
    const at = (what) => `${what} at ${width}`;
    for (const name of PAGES) {
      await open(page, name, { width, role: 'preparing' });
      const hi = await tokenColor(page, '--color-highlight');
      expect(await css(page.locator('.brand'), 'color'), at(`${name} brand`)).toBe(hi);
      if (name === 'menu') {
        expect(await css(page.locator('article.dish .price'), 'color'), at('menu price')).toBe(hi);
        await page.locator('article.dish button.add').first().click();
        await expect(page.locator('#cart-count'), at('cart count')).toHaveClass(/\bbadge\b/);
        expect(await css(page.locator('#cart-count'), 'background-color'), at('cart count')).toBe(hi);
        const tag = page.locator('#filters .filter').first();
        await tag.click();
        await expect(tag).toHaveAttribute('aria-pressed', 'true');
        await page.mouse.move(0, 0);
        expect(await css(tag, 'background-color'), at('picked menu filter')).toBe(hi);
      }
      if (name === 'staff') {
        await expect(page.locator('#problems-badge')).toBeVisible();
        expect(await css(page.locator('#problems-badge'), 'background-color'), at('problems badge')).toBe(hi);
        await page.mouse.move(0, 0);
        expect(await css(page.locator('.filter[aria-pressed="true"]'), 'background-color'), at('picked board filter')).toBe(hi);
      }
      if (name === 'tracking') expect(await css(page.locator('ol.steps li[data-step="current"]'), 'color'), at('current step')).toBe(hi);
    }
  }
});

test('FR-D1-06 no error message, field error, error block or refused field has a terracotta border', async ({ page }) => {
  for (const name of PAGES) for (const width of WIDTHS) {
    await open(page, name, { width });
    const hi = await tokenColor(page, '--color-highlight');
    // The four error parts, put into the page as the pages build them (contracts/tokens-and-parts.md).
    const borders = await page.evaluate(() => {
      const main = document.querySelector('main');
      const add = (html) => {
        const t = document.createElement('template');
        t.innerHTML = html; // test-only markup, no user text
        const e = t.content.firstElementChild;
        main.prepend(e);
        return e;
      };
      const parts = {
        msg: add('<div class="msg" data-kind="error"><p>Not sent</p></div>'),
        'field-error': add('<p class="field-error">Too long</p>'),
        block: add('<div class="block" data-kind="error" role="alert"><p>The menu could not load</p></div>'),
        invalid: add('<div class="field"><label for="x-bad">Stock</label><input id="x-bad" aria-invalid="true"></div>').querySelector('input'),
      };
      return Object.fromEntries(Object.entries(parts).map(([k, e]) => {
        const s = getComputedStyle(e);
        return [k, ['top', 'right', 'bottom', 'left'].map((side) => s.getPropertyValue(`border-${side}-color`))];
      }));
    });
    for (const [part, colors] of Object.entries(borders)) expect(colors, `${name} ${part} at ${width}`).not.toContain(hi);
  }
});

test('FR-D1-11 the header and Mesa Tica have the same box and look on all four pages', async ({ page }) => {
  for (const width of WIDTHS) {
    let first = null;
    for (const name of PAGES) {
      await open(page, name, { width });
      const header = page.locator('header.site-header');
      const brand = header.locator('.brand');
      const hb = await box(header);
      const got = { header: { x: hb.x, y: hb.y, width: hb.width }, brand: await box(brand), headerLook: await look(header), brandLook: await look(brand) };
      expect(await brand.textContent()).toBe('Mesa Tica');
      if (first) expect(got, `${name} at ${width} is as on the menu`).toEqual(first);
      else first = got;
    }
  }
});

test('FR-D1-12 Board, Menu, Problems with its badge and Sign out are in the same place on /staff and /staff/menu', async ({ page }) => {
  for (const width of WIDTHS) {
    const places = {};
    for (const name of ['staff', 'menu-admin']) {
      await open(page, name, { width });
      const n = nav(page);
      const problems = n.locator('a, button', { hasText: 'Problems' });
      await expect(problems.locator('.badge')).toHaveText(/^\d+$/);
      places[name] = {
        board: await box(n.getByRole('link', { name: 'Board', exact: true })),
        menu: await box(n.getByRole('link', { name: 'Menu', exact: true })),
        problems: await box(problems),
        badge: await problems.locator('.badge').textContent(),
        signOut: await box(n.getByRole('button', { name: 'Sign out' })),
      };
    }
    // Within 1 px: the link and the button lay out their text a fraction of a pixel apart.
    for (const [k, b] of Object.entries(places.staff)) {
      const m = places['menu-admin'][k];
      if (typeof b === 'string') expect(m, `${k} at ${width}`).toBe(b);
      else for (const side of ['x', 'y', 'width', 'height']) expect(Math.abs(m[side] - b[side]), `${k} ${side} at ${width}`).toBeLessThanOrEqual(1);
    }
  }
  // On /staff/menu, Problems goes to the board with the problems list open.
  await nav(page).getByRole('link', { name: /^Problems/ }).click();
  await expect(page.getByRole('dialog', { name: 'Problems' })).toBeVisible();
  await expect(page).toHaveURL(/\/staff$/);
});

test('FR-D1-13 FR-D1-14 the oxcart band runs under the header on every page: full width, under no text, hidden, still', async ({ page }) => {
  for (const name of PAGES) {
    await open(page, name, { width: 1280 });
    const header = page.locator('header.site-header');
    for (const [pseudo, color] of [['::before', '--color-primary'], ['::after', '--color-highlight']]) {
      const what = `${name} header${pseudo}`;
      expect(await css(header, 'content', pseudo), what).toBe('""');
      expect(await css(header, 'mask-image', pseudo), what).toMatch(/^url\("[^"]*\/img\/oxcart-band\.svg"\)$/);
      expect(await css(header, 'background-color', pseudo), what).toBe(await tokenColor(page, color));
      expect(await css(header, 'transition-duration', pseudo), what).toBe('0s');
      expect(await css(header, 'animation-name', pseudo), what).toBe('none');
    }
    expect(await header.evaluate((h) => h.getAnimations({ subtree: true }).length), `${name} header animations`).toBe(0);
    const tree = await header.ariaSnapshot();
    expect(tree, `${name} header in the accessibility tree`).not.toMatch(/\bimg\b|- text:|- separator/);
    for (const width of [320, 390, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const m = await header.evaluate((h) => {
        const r = h.getBoundingClientRect();
        const band = getComputedStyle(h, '::before');
        const stripTop = r.bottom - Number.parseFloat(band.height);
        const boxes = [];
        const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          if (!t.textContent.trim() || !t.parentElement.checkVisibility()) continue;
          const range = document.createRange();
          range.selectNodeContents(t);
          for (const b of range.getClientRects()) boxes.push({ what: t.textContent.trim(), bottom: b.bottom });
        }
        for (const c of h.querySelectorAll('a, button')) if (c.checkVisibility()) boxes.push({ what: c.textContent.trim(), bottom: c.getBoundingClientRect().bottom });
        return {
          window: document.documentElement.clientWidth,
          scroll: document.documentElement.scrollWidth,
          header: Math.round(r.width),
          band: Math.round(Number.parseFloat(band.width)),
          left: band.left,
          bandPosition: band.position,
          over: boxes.filter((b) => b.bottom > stripTop + 0.5).map((b) => b.what),
        };
      });
      const what = `${name} at ${width}`;
      expect(m.scroll, `${what}: no sideways scroll`).toBeLessThanOrEqual(m.window);
      expect([m.header, m.band, m.left, m.bandPosition], `${what}: the band is as wide as the window`).toEqual([m.window, m.window, '0px', 'absolute']);
      expect(m.over, `${what}: nothing in the header reaches the band`).toEqual([]);
    }
  }
});

// --- D2: the same parts everywhere ---

const SIDES = ['top', 'right', 'bottom', 'left'];
// look() without the size, for a part whose big variant (status-lg) is the same part.
const shape = ({ 'font-size': _f, padding: _p, ...rest }) => rest;
const icon = (l) => l['::before mask-image'];
const ok = async (page, url) => page.route(url, (route) => route.fulfill(...[].concat(url)));
const confirmation = { number: 6, trackingLink: `/track/${'a'.repeat(22)}` };
// The menu's confirmation, with the order answered by the test so no order is placed.
async function menuConfirmation(page, width) {
  await open(page, 'menu', { width });
  await page.route('**/api/orders', (route) => route.fulfill({ json: confirmation }));
  await page.locator('article.dish button.add').first().click();
  if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
  await page.locator('#place-order').click();
  await expect(page.locator('#cart .status')).toBeVisible();
}
async function openOrder(page, number) {
  await page.locator('.open-order', { hasText: new RegExp(`^#${number}$`) }).first().click();
  await expect(page.locator('#panel-moves .move, #panel-status .status').first()).toBeVisible();
}

test('FR-D2-01 SC-008 each shared part looks the same on every page it shows on', async ({ page }) => {
  for (const width of WIDTHS) {
    const seen = {}; // part → [[page, look]]
    const take = async (part, where, locator) => {
      await expect(locator.first(), `${part} on ${where} at ${width}`).toBeAttached();
      (seen[part] ??= []).push([where, await look(locator)]);
    };
    await open(page, 'menu', { width });
    await page.mouse.move(0, 0);
    await take('btn-primary', 'menu', page.locator('article.dish .btn-primary'));
    await take('card', 'menu', page.locator('article.dish.card'));
    await take('tag', 'menu', page.locator('article.dish .tag'));
    await take('nuts', 'menu', page.locator('article.dish .nuts'));
    await take('price', 'menu', page.locator('article.dish .price'));
    await take('filter', 'menu', page.locator('#filters .filter[aria-pressed="false"]'));
    await take('field', 'menu', page.locator('#search'));
    await open(page, 'staff', { width, signedIn: false });
    await take('field', 'staff', page.locator('#username'));
    await open(page, 'staff', { width });
    await page.mouse.move(0, 0);
    await take('btn-secondary', 'staff', page.getByRole('button', { name: 'Sign out' }));
    await take('card', 'staff', page.locator('article.order-card'));
    await take('price-total', 'staff', page.locator('article.order-card .price-total'));
    await take('filter', 'staff', page.locator('.board-tools .filter[aria-pressed="false"]'));
    await take('filter pressed', 'staff', page.locator('.board-tools .filter[aria-pressed="true"]'));
    await take('badge', 'staff', page.locator('#problems-badge'));
    await open(page, 'menu-admin', { width });
    await page.mouse.move(0, 0);
    await take('btn-primary', 'menu-admin', page.locator('#add-dish'));
    await take('btn-secondary', 'menu-admin', page.locator('[data-action="edit"]'));
    await take('card', 'menu-admin', page.locator('article.dish-admin.card'));
    await take('tag', 'menu-admin', page.locator('li.dish-row .tag'));
    await take('nuts', 'menu-admin', page.locator('li.dish-row .nuts'));
    await take('price', 'menu-admin', page.locator('li.dish-row .price'));
    await take('badge', 'menu-admin', page.locator('#problems-badge'));
    await open(page, 'tracking', { width, role: 'ready' });
    await page.mouse.move(0, 0);
    await take('btn-primary', 'tracking', page.getByRole('button', { name: 'I got it' }));
    await take('card', 'tracking', page.locator('section.card.order'));
    await take('price-total', 'tracking', page.locator('section.card.order .price-total'));
    await open(page, 'menu', { width });
    await page.locator('#filters .filter').first().click();
    await page.mouse.move(0, 0);
    await take('filter pressed', 'menu', page.locator('#filters .filter[aria-pressed="true"]'));
    await page.locator('#filters .filter').first().click();
    await page.locator('article.dish button.add').first().click();
    await take('badge', 'menu', page.locator('#cart-count'));
    await take('price-total', 'menu', page.locator('#cart-total'));
    for (const [part, looks] of Object.entries(seen)) {
      for (const [where, l] of looks.slice(1)) expect(l, `${part} on ${where} at ${width} is as on ${looks[0][0]}`).toEqual(looks[0][1]);
    }
    expect(Object.keys(seen).length).toBe(11);
  }
});

test('FR-D2-09 the four message kinds each have their own icon, border color and background, the same on every page', async ({ page }) => {
  const names = { info: 'info', success: 'check', warning: 'warning', error: 'error' };
  let first = null;
  for (const name of PAGES) {
    await open(page, name);
    const looks = {};
    for (const kind of Object.keys(names)) {
      await page.evaluate((k) => {
        const m = document.createElement('div');
        m.className = 'msg';
        m.dataset.kind = k;
        m.id = `x-${k}`;
        m.append(document.createElement('p'));
        m.firstChild.textContent = `A ${k} message`;
        document.querySelector('main').prepend(m);
      }, kind);
      looks[kind] = await look(page.locator(`#x-${kind}`));
      expect(icon(looks[kind]), `${kind} icon on ${name}`).toMatch(new RegExp(`/img/icons/${names[kind]}\\.svg"\\)$`));
    }
    for (const prop of ['border-left-color', 'background-color', '::before mask-image']) {
      expect(new Set(Object.values(looks).map((l) => l[prop])).size, `${prop} differs by kind on ${name}`).toBe(4);
    }
    if (first) expect(looks, `${name} as on the menu`).toEqual(first);
    else first = looks;
  }
});

const kindOf = (locator) => locator.getAttribute('data-kind');

test('FR-D2-10 warning: Updates stopped, Updates unavailable and every conflict', async ({ page }) => {
  await open(page, 'staff');
  await page.route('**/api/staff/orders?*', (route) => route.abort());
  await expect(page.locator('#stale')).toContainText('Updates stopped', { timeout: 6000 });
  expect(await kindOf(page.locator('#stale')), 'board Updates stopped').toBe('warning');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await open(page, 'menu-admin');
  await page.route('**/api/staff/menu', (route) => (route.request().method() === 'GET' ? route.abort() : route.continue()));
  await expect(page.locator('#stale')).toContainText('Updates stopped', { timeout: 6000 });
  expect(await kindOf(page.locator('#stale')), 'menu admin Updates stopped').toBe('warning');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await open(page, 'tracking');
  await page.route('**/api/track/**', (route) => route.abort());
  await expect(page.locator('#stale')).toContainText('Updates unavailable', { timeout: 6000 });
  expect(await kindOf(page.locator('#stale')), 'tracking Updates unavailable').toBe('warning');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // Menu changed: the order is answered with a change, so nothing is placed.
  await open(page, 'menu');
  const { dishes } = await (await fetch(`${shared.demo.server.baseUrl}/api/menu`)).json();
  await page.route('**/api/orders', (route) =>
    route.fulfill({ status: 422, json: { reason: 'menu_changed', dishes, changes: [{ change: 'price', name: dishes[0].name, from: 4000, to: dishes[0].price }] } }));
  await page.locator('article.dish button.add').first().click();
  await page.locator('#place-order').click();
  const changed = page.locator('#cart-message .msg');
  await expect(changed.locator('li')).toHaveCount(1);
  expect(await kindOf(changed), 'menu changed').toBe('warning');

  // Board conflict: the move is answered 409 with the order as it is.
  const { server, roles } = await open(page, 'staff');
  const order = await (await staffFetch(server, `/api/staff/orders/${roles.orders.received}`, { cookie: await signIn(server, 'luis') })).json();
  await page.route('**/api/staff/orders/*/status', (route) => route.fulfill({ status: 409, json: { reason: 'conflict', order } }));
  await openOrder(page, roles.orders.received);
  await page.locator('#panel-moves .move[data-to="Preparing"]').click();
  await expect(page.locator('#panel-message')).toBeVisible();
  expect(await kindOf(page.locator('#panel-message')), 'board conflict').toBe('warning');
});

test('FR-D2-10 error: every refusal', async ({ page }) => {
  await open(page, 'staff', { signedIn: false });
  await page.getByLabel('Username').fill('luis');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#sign-in-message')).toHaveText('Wrong username or password');
  expect(await kindOf(page.locator('#sign-in-message')), 'sign-in refused').toBe('error');

  const { roles } = await open(page, 'staff');
  await page.route('**/api/staff/orders/*/status', (route) => route.fulfill({ status: 422, json: { reason: 'not_allowed', next: 'Preparing' } }));
  await openOrder(page, roles.orders.received);
  await page.locator('#panel-moves .move[data-to="Preparing"]').click();
  await expect(page.locator('#panel-message')).toHaveText('Move it to Preparing first');
  expect(await kindOf(page.locator('#panel-message')), 'board change refused').toBe('error');

  await open(page, 'menu');
  await page.route('**/api/orders', (route) => route.fulfill({ status: 422, json: { reason: 'closed', nextOpening: { day: 'tomorrow', time: '10:00', at: CLOSED_MOMENT } } }));
  await page.locator('article.dish button.add').first().click();
  await page.locator('#place-order').click();
  await expect(page.locator('#cart-message .msg')).toContainText('We are closed');
  expect(await kindOf(page.locator('#cart-message .msg')), 'refused: closed').toBe('error');

  await open(page, 'tracking', { set: await noteOrder(), role: 'note' });
  await page.route('**/api/track/*/note', (route) => route.abort());
  await page.getByLabel('What went wrong?').fill('The drink was missing.');
  await page.getByRole('button', { name: 'Send' }).click();
  const notSent = page.locator('.note-form .msg', { hasText: 'Not sent' });
  await expect(notSent).toBeVisible();
  expect(await kindOf(notSent), 'note not sent').toBe('error');
});

test('FR-D2-10 success: Saved, Link copied and Sent; info: Closed. Opens {day} at {time}', async ({ page }) => {
  const server = await freshServer();
  await open(page, 'menu-admin', { set: { server, roles: { staff: { user: 'luis' } } } });
  const row = page.locator('li.dish-row[data-code="M4"]');
  await row.getByLabel('Stock left', { exact: true }).fill('14');
  await row.getByRole('button', { name: 'Save' }).click();
  const saved = row.locator('.msg', { hasText: 'Saved' });
  await expect(saved).toBeVisible();
  expect(await kindOf(saved), 'Saved').toBe('success');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await menuConfirmation(page, 1280);
  await page.getByRole('button', { name: 'Copy link' }).click();
  const copied = page.locator('#cart .copy-result');
  await expect(copied).toHaveText('Link copied');
  await expect(copied).toHaveClass(/\bmsg\b/);
  expect(await kindOf(copied), 'Link copied').toBe('success');

  await open(page, 'tracking', { set: await noteOrder(), role: 'note' });
  await page.getByLabel('What went wrong?').fill('The drink was missing.');
  await page.getByRole('button', { name: 'Send' }).click();
  const sent = page.locator('.msg', { hasText: 'Sent. The restaurant will look at it.' });
  await expect(sent).toBeVisible();
  expect(await kindOf(sent), 'Sent').toBe('success');

  await shared.demo.server.clock.set(CLOSED_MOMENT);
  await page.clock.setFixedTime(new Date(CLOSED_MOMENT));
  await open(page, 'menu');
  await expect(page.locator('#open-status')).toHaveText('Closed. Opens tomorrow at 10:00');
  expect(await kindOf(page.locator('#open-status')), 'Closed').toBe('info');
});

const STATUSES = ['Received', 'Preparing', 'Ready', 'Collected', 'Cancelled'];

test('FR-D2-11 each status has its own color and icon, and the same label on the board card, the opened order, the menu confirmation and the tracking page', async ({ page }) => {
  for (const width of WIDTHS) {
    const { roles } = await open(page, 'staff', { width });
    await page.getByRole('button', { name: 'All', exact: true }).click();
    const card = {};
    for (const status of STATUSES) {
      const label = page.locator(`article.order-card .status[data-status="${status}"]`);
      await expect(label.first()).toHaveText(status);
      card[status] = await look(label);
      expect(icon(card[status]), `${status} icon`).toMatch(new RegExp(`/img/icons/${status.toLowerCase()}\\.svg"\\)$`));
    }
    for (const prop of ['color', 'border-top-color', 'background-color', '::before mask-image']) {
      if (prop === 'background-color') continue; // Collected's pale is the surface, others their own
      expect(new Set(STATUSES.map((st) => card[st][prop])).size, `${prop} differs by status at ${width}`).toBe(5);
    }
    await openOrder(page, roles.orders.received);
    expect(await look(page.locator('#panel-status .status')), `opened order at ${width}`).toEqual(card.Received);
    await menuConfirmation(page, width);
    expect(await look(page.locator('#cart .status')), `menu confirmation at ${width}`).toEqual(card.Received);
    for (const role of ['received', 'ready', 'cancelled']) {
      await open(page, 'tracking', { width, role });
      const status = role[0].toUpperCase() + role.slice(1);
      expect(shape(await look(page.locator('.status-lg'))), `tracking ${role} at ${width}`).toEqual(shape(card[status]));
    }
  }
});

test.describe('grayscale', () => {
  // The page's CSP blocks an added style, so this one test bypasses it to turn the page gray.
  test.use({ bypassCSP: true });
  test('FR-D2-12 the five status labels differ by icon file and word, and a grayscale image of them is saved for review', async ({ page }) => {
    const files = STATUSES.map((st) => fs.readFileSync(path.join(ROOT, 'public', 'img', 'icons', `${st.toLowerCase()}.svg`), 'utf8'));
    expect(new Set(files).size, 'five different icon files').toBe(5);
    expect(new Set(STATUSES).size).toBe(5);
    await open(page, 'staff');
    await page.getByRole('button', { name: 'All', exact: true }).click();
    for (const st of STATUSES) await expect(page.locator(`article.order-card .status[data-status="${st}"]`).first()).toHaveText(st);
    await page.evaluate((list) => {
      const row = document.createElement('p');
      row.id = 'x-labels';
      for (const st of list) {
        const s = document.createElement('span');
        s.className = 'status';
        s.dataset.status = st;
        s.textContent = st;
        row.append(s, ' ');
      }
      document.querySelector('main').prepend(row);
    }, STATUSES);
    await page.addStyleTag({ content: 'html { filter: grayscale(1) }' });
    await page.locator('#x-labels').screenshot({ path: path.join(ROOT, 'test/browser/screenshots/design/status-labels-grayscale.png'), animations: 'disabled' });
  });
});

test('FR-D2-13 the dish labels are the same .dish-label on the menu and menu admin', async ({ page }) => {
  for (const width of WIDTHS) {
    const labels = [];
    const take = async (where, text) => {
      const l = page.locator('.dish-label', { hasText: text });
      await expect(l.first(), `${text} on ${where}`).toBeVisible();
      expect(await l.first().evaluate((e) => e.tagName), text).toBe('SPAN');
      labels.push([where, text, await look(l)]);
    };
    await open(page, 'menu', { width });
    await take('menu', 'Sold out');
    await take('menu', 'Only 3 left');
    // One dish's end date passed: the list answer says so, as the server does for an ended dish.
    await page.route('**/api/staff/menu', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      body.dishes = body.dishes.map((d) => (d.code === 'T1' ? { ...d, endDate: '2026-11-20', ended: true } : d));
      route.fulfill({ response: res, json: body });
    });
    await open(page, 'menu-admin', { width });
    await take('menu admin', /^On sale · \d+ left$/);
    await take('menu admin', 'Sold out · marked by staff');
    await take('menu admin', 'Ended 20 Nov · hidden from customers');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const base = (l) => ({ radius: l['border-radius'], left: l['border-left-width'], style: l['border-left-style'], size: l['font-size'], weight: l['font-weight'], padding: l.padding, color: l.color });
    for (const [where, text, l] of labels) expect(base(l), `${text} on ${where} at ${width}`).toEqual(base(labels[0][2]));
    const muted = labels.filter(([, text]) => /Sold out|Ended/.test(text)).map(([, , l]) => l);
    for (const l of muted) expect(l, `sold out and ended look the same at ${width}`).toEqual(muted[0]);
  }
});

test('FR-D2-14 vegan is the same .tag on a menu card, a menu admin row and the menu admin form', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu', { width });
    const vegan = (scope) => scope.locator('.tag', { hasText: /^vegan$/ });
    const menu = await look(vegan(page.locator('article.dish[data-code="S3"]')));
    await open(page, 'menu-admin', { width });
    const row = page.locator('li.dish-row[data-code="S3"]');
    expect(await look(vegan(row)), `menu admin row at ${width}`).toEqual(menu);
    await row.locator('[data-action="edit"]').click();
    expect(await look(vegan(page.locator('#editor'))), `menu admin form at ${width}`).toEqual(menu);
  }
});

test('FR-D2-15 a picked filter has aria-pressed, the check icon and the terracotta fill', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu', { width });
    const f = page.locator('#filters .filter').first();
    expect(icon(await look(f)), 'no icon when not picked').toBe('none');
    await f.click();
    await page.mouse.move(0, 0);
    await expect(f).toHaveAttribute('aria-pressed', 'true');
    const l = await look(f);
    expect(icon(l), `picked filter icon at ${width}`).toMatch(/\/img\/icons\/check\.svg"\)$/);
    expect(l['background-color']).toBe(await tokenColor(page, '--color-highlight'));
  }
});

test('FR-D2-16 Contains nuts is the same warning on the menu card, the menu admin row and the form, and is not a tag, a filter or a button', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu', { width });
    const card = page.locator('article.dish[data-code="D1"] .nuts');
    const menu = await look(card);
    expect(await card.evaluate((e) => e.closest('button') === null && e.tagName === 'SPAN'), 'not a button').toBe(true);
    expect(icon(menu)).toMatch(/\/img\/icons\/warning\.svg"\)$/);
    const pill = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--radius-pill').trim());
    expect(menu['border-radius']).not.toBe(pill);
    expect(menu, 'not a tag').not.toEqual(await look(page.locator('article.dish .tag')));
    expect(menu, 'not a filter').not.toEqual(await look(page.locator('#filters .filter')));
    await open(page, 'menu-admin', { width });
    const row = page.locator('li.dish-row[data-code="D1"]');
    expect(await look(row.locator('.nuts')), `menu admin row at ${width}`).toEqual(menu);
    await row.locator('[data-action="edit"]').click();
    expect(await look(page.locator('#editor .nuts')), `menu admin form at ${width}`).toEqual(menu);
  }
});

test('FR-D2-19 every price is ₡ with thousands commas in .price, and a total is larger and bolder than a line price', async ({ page }) => {
  const FORMAT = /^₡\d{1,3}(,\d{3})*$/;
  const prices = async (where) => {
    const texts = await page.locator('.price').allTextContents();
    expect(texts.length, `prices on ${where}`).toBeGreaterThan(0);
    for (const t of texts) expect(t.trim(), `a price on ${where}`).toMatch(FORMAT);
  };
  await open(page, 'menu');
  await page.locator('article.dish button.add').first().click();
  await prices('the menu');
  const line = await look(page.locator('.cart-line .price'));
  const total = await look(page.locator('#cart-total'));
  await expect(page.locator('#cart-total')).toHaveClass(/\bprice-total\b/);
  expect(Number.parseFloat(total['font-size'])).toBeGreaterThan(Number.parseFloat(line['font-size']));
  expect(Number(total['font-weight'])).toBeGreaterThan(Number(line['font-weight']));
  const { roles } = await open(page, 'staff');
  await openOrder(page, roles.orders.received);
  await prices('the board');
  await open(page, 'menu-admin');
  await prices('menu admin');
  await open(page, 'tracking');
  await prices('the tracking page');
});

test('FR-D2-21 the cart count and the problems badge are .badge with the number as their text', async ({ page }) => {
  await open(page, 'menu');
  const add = page.locator('article.dish button.add').first();
  await add.click();
  await add.click();
  await expect(page.locator('#cart-count')).toHaveText('2');
  await expect(page.locator('#cart-count')).toHaveClass(/\bbadge\b/);
  for (const name of ['staff', 'menu-admin']) {
    await open(page, name);
    const badge = nav(page).locator('.badge');
    await expect(badge, name).toHaveText(/^[1-9]\d*$/);
  }
});

test('FR-D2-22 the freshness line has the same look on the board, menu admin and tracking, above the list on the staff pages', async ({ page }) => {
  for (const width of WIDTHS) {
    const looks = [];
    for (const [name, list] of [['staff', '#orders'], ['menu-admin', '#dishes'], ['tracking', null]]) {
      await open(page, name, { width });
      const fresh = page.locator('.fresh');
      await expect(fresh).toBeVisible();
      looks.push([name, await look(fresh)]);
      if (list) expect((await box(fresh)).y + (await box(fresh)).height, `${name}: above the list at ${width}`).toBeLessThanOrEqual((await box(page.locator(list))).y);
    }
    for (const [name, l] of looks) expect(l, `${name} at ${width}`).toEqual(looks[0][1]);
  }
});

// --- D2: the controls ---

// look() with what a state changes beyond it: the outline, the press and which text shows.
async function stateLook(locator) {
  return {
    ...(await look(locator)),
    ...(await locator.evaluate((e) => {
      const s = getComputedStyle(e);
      const shown = [...e.querySelectorAll('.idle, .busy')].filter((x) => getComputedStyle(x).visibility === 'visible').map((x) => x.className);
      return { outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, transform: s.transform, shown: shown.join() };
    })),
  };
}
const ADMIN_EDIT = (page, code) => page.locator(`li.dish-row[data-code="${code}"] [data-action="edit"]`);

test('FR-D2-02 Cancel order, Remove, Remove both and Confirm cancel are danger buttons', async ({ page }) => {
  const { roles } = await open(page, 'staff');
  await openOrder(page, roles.orders.received);
  const cancel = page.locator('#panel-moves .move[data-to="Cancelled"]');
  await expect(cancel).toHaveClass(/\bbtn-danger\b/);
  await cancel.click();
  await expect(page.locator('#confirm-cancel')).toHaveClass(/\bbtn-danger\b/);

  await open(page, 'menu-admin');
  await ADMIN_EDIT(page, 'D1').click();
  await page.locator('#editor').getByRole('radio', { name: 'No' }).check();
  await page.locator('#editor-save').click();
  await expect(page.locator('dialog.confirm h2')).toHaveText('Remove Contains nuts from Horchata?');
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveClass(/\bbtn-danger\b/);
  await page.keyboard.press('Escape');
  await page.locator('#editor-cancel').click();
  await ADMIN_EDIT(page, 'S3').click();
  await page.locator('#editor').getByLabel('vegetarian', { exact: true }).click();
  await expect(page.locator('dialog.confirm h2')).toHaveText('Remove vegan as well?');
  await expect(page.getByRole('button', { name: 'Remove both' })).toHaveClass(/\bbtn-danger\b/);
});

test('FR-D2-04 each button kind looks different focused, hovered, pressed, off and busy, and a busy button keeps its size', async ({ page }) => {
  await open(page, 'menu');
  for (const kind of ['primary', 'secondary', 'danger']) {
    await page.evaluate((k) => {
      const b = document.createElement('button');
      b.className = `btn btn-${k}`;
      b.id = `x-${k}`;
      b.type = 'button';
      for (const [cls, text] of [['idle', 'Save'], ['busy', 'Saving…']]) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = text;
        b.append(span);
      }
      document.querySelector('main').prepend(b);
    }, kind);
    const b = page.locator(`#x-${kind}`);
    await page.mouse.move(0, 0);
    const base = await stateLook(b);
    const size = await box(b);
    await page.keyboard.press('Tab'); // the next focus is a keyboard one, so :focus-visible shows
    await b.focus();
    await expect.poll(() => stateLook(b), `${kind} focused`).not.toEqual(base);
    await b.blur();
    await b.hover();
    await expect.poll(() => stateLook(b), `${kind} hovered`).not.toEqual(base);
    const hovered = await stateLook(b);
    await page.mouse.down();
    await expect.poll(async () => (await stateLook(b)).transform, `${kind} pressed`).not.toBe(hovered.transform);
    await page.mouse.up();
    await page.mouse.move(0, 0);
    await b.evaluate((e) => (e.disabled = true));
    await expect.poll(() => stateLook(b), `${kind} off`).not.toEqual(base);
    await b.evaluate((e) => (e.dataset.busy = ''));
    const busy = await stateLook(b);
    expect(busy.shown, `${kind} busy shows its busy text`).toBe('busy');
    expect(await box(b), `${kind} busy keeps its size`).toEqual(size);
  }

  // Place order and Save, with the request held, show their busy text in the same box.
  await open(page, 'menu');
  await page.locator('article.dish button.add').first().click();
  const place = page.locator('#place-order');
  await expect(place).toBeEnabled();
  const placeSize = await size(place);
  let held;
  await page.route('**/api/orders', (route) => (held = route));
  await place.click();
  await expect(place.locator('.busy')).toHaveText('Placing your order…');
  await expect(place.locator('.busy')).toBeVisible();
  expect(await size(place), 'Place order keeps its size').toEqual(placeSize);
  await expect.poll(() => Boolean(held)).toBe(true);
  await held.fulfill({ json: confirmation });

  const server = await freshServer();
  await open(page, 'menu-admin', { set: { server, roles: { staff: { user: 'luis' } } } });
  await ADMIN_EDIT(page, 'M4').click();
  await page.locator('#editor').getByLabel('Price').fill('5600');
  const save = page.locator('#editor-save');
  const saveSize = await size(save);
  held = null;
  await page.route('**/api/staff/menu/*', (route) => (route.request().method() === 'GET' ? route.continue() : (held = route)));
  await save.click();
  await expect(save.locator('.busy')).toHaveText('Saving…');
  await expect(save.locator('.busy')).toBeVisible();
  expect(await size(save), 'Save keeps its size').toEqual(saveSize);
  await expect.poll(() => Boolean(held)).toBe(true);
  await held.abort();
});

test('FR-D2-07 a refused quantity, stock count, cancel reason, note and password show .field-error under the field with the error icon and border, the same on every page', async ({ page }) => {
  const seen = [];
  const check = async (where, field, error) => {
    await expect(error, where).toBeVisible();
    await expect(field, where).toHaveAttribute('aria-invalid', 'true');
    const f = await box(field);
    const e = await box(error);
    expect(e.y, `${where}: the problem is under the field`).toBeGreaterThanOrEqual(f.y + f.height - 1);
    const el = await look(error);
    expect(icon(el), `${where} icon`).toMatch(/\/img\/icons\/error\.svg"\)$/);
    const fl = await look(field);
    expect(fl['border-top-width'], `${where} border`).toBe(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--border-thick').trim().replace('0.1875rem', '3px')));
    expect(fl['border-top-color'], `${where} border color`).toBe(await tokenColor(page, '--color-error'));
    seen.push([where, el, Object.fromEntries(Object.entries(fl).filter(([k]) => k.startsWith('border-')))]);
  };

  await open(page, 'menu');
  await page.locator('article.dish button.add').first().click();
  const qty = page.locator('.cart-line input.qty').first();
  await qty.fill('abc');
  await qty.press('Tab');
  await check('quantity', qty, page.locator('.cart-line .field-error').first());

  const server = await freshServer();
  await open(page, 'menu-admin', { set: { server, roles: { staff: { user: 'luis' } } } });
  const row = page.locator('li.dish-row[data-code="M4"]');
  await row.getByLabel('Stock left', { exact: true }).fill('abc');
  await row.getByRole('button', { name: 'Save' }).click();
  await check('stock', row.getByLabel('Stock left', { exact: true }), row.locator('.field-error'));

  const { roles } = await open(page, 'staff');
  await openOrder(page, roles.orders.received);
  await page.locator('#panel-moves .move[data-to="Cancelled"]').click();
  await page.locator('#confirm-cancel').click();
  await check('cancel reason', page.locator('#cancel-reason'), page.locator('#cancel-form .field-error'));

  await open(page, 'tracking', { set: await noteOrder(), role: 'note' });
  await page.getByRole('button', { name: 'Send' }).click();
  await check('note', page.locator('#note-text'), page.locator('#note-error'));

  await open(page, 'staff', { signedIn: false });
  await page.getByLabel('Username').fill('luis');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await check('password', page.locator('#password'), page.locator('#password-error'));

  for (const [where, el, border] of seen) {
    expect(el, `${where} problem as the quantity's`).toEqual(seen[0][1]);
    expect(border, `${where} field border as the quantity's`).toEqual(seen[0][2]);
  }
});

test('FR-D2-08 dish name, description, cancel reason and note each have a .count under the field', async ({ page }) => {
  const under = async (where, field, count) => {
    await expect(count, where).toBeVisible();
    await expect(count, where).toHaveClass(/\bcount\b/);
    const f = await box(field);
    expect((await box(count)).y, `${where}: the count is under the field`).toBeGreaterThanOrEqual(f.y + f.height - 1);
  };
  await open(page, 'menu-admin');
  await ADMIN_EDIT(page, 'M1').click();
  await under('dish name', page.locator('#f-name'), page.locator('#name-count'));
  await under('description', page.locator('#f-description'), page.locator('#description-count'));
  const { roles } = await open(page, 'staff');
  await openOrder(page, roles.orders.received);
  await page.locator('#panel-moves .move[data-to="Cancelled"]').click();
  await under('cancel reason', page.locator('#cancel-reason'), page.locator('#cancel-count'));
  await open(page, 'tracking', { set: await noteOrder(), role: 'note' });
  await under('note', page.locator('#note-text'), page.locator('#note-count'));
});

// The three questions, each opened from its control: [what, open(page) → opener, question, safe choice].
const QUESTIONS = [
  ['collect', async (page) => {
    const { roles } = await open(page, 'staff');
    await openOrder(page, roles.orders.ready);
    const b = page.locator('#panel-moves .move[data-to="Collected"]');
    await b.click();
    return [b, `Mark #${roles.orders.ready} collected?`, 'Go back'];
  }],
  ['nuts', async (page) => {
    await open(page, 'menu-admin');
    await ADMIN_EDIT(page, 'D1').click();
    await page.locator('#editor').getByRole('radio', { name: 'No' }).check();
    const b = page.locator('#editor-save');
    await b.click();
    return [b, 'Remove Contains nuts from Horchata?', 'Keep warning'];
  }],
  ['vegan', async (page) => {
    await open(page, 'menu-admin');
    await ADMIN_EDIT(page, 'S3').click();
    const b = page.locator('#editor').getByLabel('vegetarian', { exact: true });
    await b.click(); // the page keeps it checked while it asks
    return [b, 'Remove vegan as well?', 'Keep both'];
  }],
];

test('FR-D2-17 the three questions are one confirm dialog, the question as its heading and the safe choice first', async ({ page }) => {
  for (const [what, ask] of QUESTIONS) {
    const [, question, safe] = await ask(page);
    const dialog = page.locator('dialog.confirm[open]');
    await expect(dialog, what).toBeVisible();
    await expect(dialog.locator('h2'), what).toHaveText(question);
    await expect(dialog.locator('.actions button').first(), what).toHaveText(safe);
    await page.keyboard.press('Escape');
  }
});

test('FR-D2-18 a confirm dialog takes focus, keeps it, closes on Escape with nothing sent, and gives focus back', async ({ page }) => {
  for (const [what, ask] of QUESTIONS) {
    const sent = [];
    const onRequest = (req) => req.method() !== 'GET' && sent.push(req.url());
    const [opener] = await ask(page);
    page.on('request', onRequest);
    const inside = () => page.evaluate(() => Boolean(document.activeElement?.closest('dialog.confirm[open]')));
    await expect.poll(inside, `${what}: focus moves in`).toBe(true);
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await inside(), `${what}: focus stays inside after ${key}`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.confirm[open]'), `${what}: Escape closes it`).toHaveCount(0);
    await expect(opener, `${what}: focus goes back`).toBeFocused();
    page.off('request', onRequest);
    expect(sent, `${what}: nothing sent`).toEqual([]);
  }
});

test('FR-D2-20 every focused control on every page has the same 3 px focus ring', async ({ page }) => {
  for (const name of PAGES) {
    await open(page, name, { role: 'ready' });
    const want = { style: 'solid', width: '3px', color: await tokenColor(page, '--color-focus'), offset: '2px' };
    const rings = new Set();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const s = getComputedStyle(e);
        return { what: `${e.tagName} ${e.textContent.trim().slice(0, 20)}`, style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, offset: s.outlineOffset };
      });
      if (!ring) continue;
      const { what, ...got } = ring;
      expect(got, `${name}: ${what}`).toEqual(want);
      rings.add(what);
    }
    expect(rings.size, `${name}: controls reached`).toBeGreaterThan(1);
  }
});
