// What is shared across the four pages (005 contracts/browser-checks.md "design.test.js"):
// the same part's look on every page, the header and band, the layouts, the tracking page at
// 390 × 700, the confirm dialog, motion and forced colors. Test names carry the plan's IDs, so
// one story runs with -g "FR-D1-".
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { makeDataDir, runSetup, startServer, signIn, staffFetch, placeTracked, moveOrder, setDish, ROOT } from '../helpers.js';
import { MOMENT, CLOSED_MOMENT } from './states.js';
import { demoSet, longTextSet, photoFile } from './data-sets.js';

// set → { server, roles }: one server per data set, all at MOMENT. 'photo' (iteration 2) is the
// demo set with a JPEG saved on M1 through the menu admin route, as 004 T284 does; no other server
// has a photo, so the other checks and every screenshot stay as they were.
const shared = {};

test.beforeAll(async ({ browser }) => {
  for (const [set, fill] of Object.entries({ demo: demoSet, long: longTextSet, photo: demoSet })) {
    const dataDir = makeDataDir();
    runSetup(dataDir);
    const server = await startServer({ dataDir, now: MOMENT });
    shared[set] = { server, roles: await fill(server) };
  }
  const { server } = shared.photo;
  const page = await browser.newPage();
  const photo = (await photoFile(page)).buffer.toString('base64');
  await page.close();
  const cookie = await signIn(server, 'luis');
  const { dishes } = await (await staffFetch(server, '/api/staff/menu', { cookie })).json();
  const { version } = dishes.find((d) => d.code === 'M1');
  const res = await staffFetch(server, '/api/staff/menu/M1', { method: 'POST', cookie, body: { version, changes: { photo } } });
  if (res.status !== 200) throw new Error(`photo save got ${res.status}: ${await res.text()}`);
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
async function open(page, name, { width = 1280, height = 900, set = 'demo', role = 'received', signedIn = true, wait = true } = {}) {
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
  if (wait) await expect(ready).toBeVisible();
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

test('FR-D1-05 prices, the cart count, the problems badge, a picked filter and the current step are terracotta, and the brand is not', async ({ page }) => {
  for (const width of WIDTHS) {
    const at = (what) => `${what} at ${width}`;
    for (const name of PAGES) {
      await open(page, name, { width, role: 'preparing' });
      const hi = await tokenColor(page, '--color-highlight');
      const onHi = await tokenColor(page, '--color-on-highlight');
      expect(await css(page.locator('.brand'), 'color'), at(`${name} brand`)).not.toBe(hi);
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
        expect(await css(tag, 'color'), at('picked menu filter text')).toBe(onHi);
      }
      if (name === 'staff') {
        await expect(page.locator('#problems-badge')).toBeVisible();
        expect(await css(page.locator('#problems-badge'), 'background-color'), at('problems badge')).toBe(hi);
        await page.mouse.move(0, 0);
        expect(await css(page.locator('.filter[aria-pressed="true"]'), 'background-color'), at('picked board filter')).toBe(hi);
        expect(await css(page.locator('.filter[aria-pressed="true"]'), 'color'), at('picked board filter text')).toBe(onHi);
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

// --- D1, iteration 2: the green header, the bigger band, more space (FR-D1-13, -15 to -17) ---

test('FR-D1-13 the band\'s two halves are 24 px tall at 320, 390, 768, 1280 and 1920', async ({ page }) => {
  for (const name of PAGES) {
    await open(page, name);
    const header = page.locator('header.site-header');
    for (const width of [320, 390, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      for (const pseudo of ['::before', '::after']) {
        expect(await css(header, 'height', pseudo), `${name} header${pseudo} at ${width}`).toBe('24px');
      }
    }
  }
});

test('FR-D1-15 the header is filled with deep green above the band, and the band sits on the cream', async ({ page }) => {
  for (const name of PAGES) for (const width of WIDTHS) {
    await open(page, name, { width });
    const header = page.locator('header.site-header');
    const what = `${name} at ${width}`;
    const green = await tokenColor(page, '--color-primary');
    expect(await css(header, 'background-color'), `${what}: no fill under the band`).toBe('rgba(0, 0, 0, 0)');
    expect(await css(header, 'background-image'), `${what}: one green fill`).toBe(`linear-gradient(${green}, ${green})`);
    expect(await css(header, 'background-repeat'), what).toBe('no-repeat');
    expect(await css(header, 'background-position-y'), `${what}: from the top`).toMatch(/^0(%|px)$/);
    const band = await tokenPx(page, '--band-height');
    expect(await css(header, 'background-size'), `${what}: the bottom ${band} px left to the cream`).toBe(`100% calc(100% - ${band}px)`);
  }
});

test('FR-D1-16 Mesa Tica is 32 px, bold and light on the green, and so are the staff links', async ({ page }) => {
  for (const name of PAGES) for (const width of WIDTHS) {
    await open(page, name, { width });
    const what = `${name} at ${width}`;
    const light = await tokenColor(page, '--color-on-primary');
    const brand = page.locator('.brand');
    expect(await css(brand, 'font-size'), `${what}: brand size`).toBe('32px');
    expect(Number(await css(brand, 'font-weight')), `${what}: brand weight`).toBeGreaterThanOrEqual(700);
    expect(await css(brand, 'color'), `${what}: brand color`).toBe(light);
    if (name === 'staff' || name === 'menu-admin') {
      const links = page.locator('.staff-nav a:not(.btn)');
      expect(await links.count(), `${what}: staff links`).toBeGreaterThan(0);
      for (const color of await links.evaluateAll((ls) => ls.map((l) => getComputedStyle(l).color))) {
        expect(color, `${what}: staff link color`).toBe(light);
      }
    }
  }
});

// The smallest space between two of the boxes that sit next to each other, across or down. Two
// boxes that share neither a row nor a column sit diagonally and don't count.
const minGap = (locator) => locator.evaluateAll((els) => {
  const r = els.filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
  let min = Infinity;
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const [a, b] = [r[i], r[j]];
    if (a.top < b.bottom && b.top < a.bottom) min = Math.min(min, Math.max(b.left - a.right, a.left - b.right));
    else if (a.left < b.right && b.left < a.right) min = Math.min(min, Math.max(b.top - a.bottom, a.top - b.bottom));
  }
  return min;
});
// The space from the bottom of one box to the top of the one under it.
const spaceUnder = (page, above, below) => page.evaluate(([a, b]) =>
  document.querySelector(b).getBoundingClientRect().top - document.querySelector(a).getBoundingClientRect().bottom, [above, below]);

test('FR-D1-17 cards next to each other are 24 px or more apart, and sections 32 px or more', async ({ page }) => {
  const cards = async (locator, what) => {
    await expect(locator.nth(1), `${what}: two or more`).toBeVisible();
    expect(await minGap(locator), what).toBeGreaterThanOrEqual(24 - 0.5);
  };
  const section = async (above, below, what) => expect(await spaceUnder(page, above, below), what).toBeGreaterThanOrEqual(32 - 0.5);
  for (const width of WIDTHS) {
    const at = (what) => `${what} at ${width}`;
    await open(page, 'menu', { width });
    await cards(page.locator('article.dish'), at('dish cards'));
    await section('#open-status', '.menu-layout', at('the open message and the tools'));
    await section('#menu-tools', '#dishes', at('the tools and the dish grid'));
    if (width === 1280) {
      const gap = await page.evaluate(() => document.querySelector('#cart').getBoundingClientRect().left - document.querySelector('.menu-main').getBoundingClientRect().right);
      expect(gap, at('the dish grid and the cart column')).toBeGreaterThanOrEqual(32 - 0.5);
    }
    await open(page, 'staff', { width });
    await section('.board-tools', '#orders', at('the board\'s filter row and its columns'));
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await cards(page.locator('article.order-card'), at('board order cards'));
    await open(page, 'menu-admin', { width });
    await section('.admin-head', '#dishes', at('the menu admin heading row and the list'));
    await cards(page.locator('article.dish-admin'), at('menu admin rows'));
    await open(page, 'tracking', { width, role: 'ready' });
    await cards(page.locator('main.track .card'), at('tracking cards'));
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
    // Iteration 2: a menu card's padding is on .dish-body, under the photo frame (FR-D3-21).
    await take('card', 'menu', page.locator('article.dish.card'));
    seen.card.at(-1)[1].padding = await css(page.locator('article.dish .dish-body'), 'padding');
    await take('tag', 'menu', page.locator('article.dish .tag'));
    await take('nuts', 'menu', page.locator('article.dish .nuts'));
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
    // A dish card's own price is the bigger price-dish (FR-D2-24); a cart line has the plain part.
    await take('price', 'menu', page.locator('.cart-line .price'));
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
    const unpicked = await look(f);
    expect(icon(unpicked), 'no icon when not picked').toBe('none');
    await f.click();
    await page.mouse.move(0, 0);
    await expect(f).toHaveAttribute('aria-pressed', 'true');
    const l = await look(f);
    expect(icon(l), `picked filter icon at ${width}`).toMatch(/\/img\/icons\/check\.svg"\)$/);
    expect(l['background-color']).toBe(await tokenColor(page, '--color-highlight'));
    expect(l.color, `picked filter text at ${width}`).toBe(await tokenColor(page, '--color-on-highlight'));
    expect(unpicked['background-color'], `an unpicked filter's fill differs at ${width}`).not.toBe(l['background-color']);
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

// --- D2, iteration 2: the photo frame and the bigger dish name and price (FR-D2-23, -24) ---

// The look of a photo frame that FR-D2-23 compares: the part's shape, fill and top corners (on a
// menu card only the top corners are rounded, contracts/tokens-and-parts.md "Dish photo frame").
const frameLook = (locator) => locator.first().evaluate((f) => {
  const s = getComputedStyle(f);
  const img = f.querySelector('img');
  return {
    aspect: s.aspectRatio, background: s.backgroundColor,
    topLeft: s.borderTopLeftRadius, topRight: s.borderTopRightRadius,
    fit: img && getComputedStyle(img).objectFit,
  };
});

test('FR-D2-23 the dish photo frame is one part on the menu card and in the menu admin edit form', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu', { width, set: 'photo' });
    const m1 = page.locator('article.dish[data-code="M1"] .dish-photo');
    await expect(m1.locator('img')).toHaveCount(1);
    const radius = `${await tokenPx(page, '--radius-md')}px`;
    const card = await frameLook(m1);
    expect(card, `menu card at ${width}`).toEqual({ aspect: '4 / 3', background: await tokenColor(page, '--color-page'), topLeft: radius, topRight: radius, fit: 'cover' });
    const d2 = page.locator('article.dish[data-code="D2"] .dish-photo');
    await expect(d2.locator('.dish-photo-placeholder')).toHaveCount(1);
    const [a, b] = [await size(d2), await size(m1)];
    for (const side of ['width', 'height']) expect(Math.abs(a[side] - b[side]), `the placeholder's frame ${side} at ${width}`).toBeLessThanOrEqual(1);
    await open(page, 'menu-admin', { width, set: 'photo' });
    await ADMIN_EDIT(page, 'M1').click();
    const form = page.locator('#editor .dish-photo');
    await expect(form.locator('img')).toBeVisible();
    expect(await frameLook(form), `edit form at ${width}`).toEqual(card);
    // A dish with no photo: "No photo" in the edit form, with no frame and no placeholder (analyze H4).
    await open(page, 'menu-admin', { width, set: 'photo' });
    await ADMIN_EDIT(page, 'D2').click();
    await expect(page.locator('#editor .no-photo'), `edit form with no photo at ${width}`).toHaveText('No photo');
    await expect(page.locator('#editor .dish-photo, #editor .dish-photo-placeholder')).toHaveCount(0);
  }
});

test('FR-D2-24 a dish name is 24 px bold, its price 20 px bold terracotta, and a cart line price stays body size', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu', { width });
    const name = await look(page.locator('article.dish .dish-name'));
    expect([name['font-size'], name['font-weight']], `dish name at ${width}`).toEqual(['24px', '700']);
    const price = page.locator('article.dish .price');
    await expect(price.first(), `dish price at ${width}`).toHaveClass(/\bprice-dish\b/);
    const p = await look(price);
    expect([p['font-size'], p['font-weight'], p.color], `dish price at ${width}`).toEqual(['20px', '700', await tokenColor(page, '--color-highlight')]);
    await page.locator('article.dish button.add').first().click();
    if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
    const line = await look(page.locator('.cart-line .price'));
    expect([line['font-size'], line['font-weight']], `cart line price at ${width}`).toEqual(['16px', '400']);
    const total = await look(page.locator('#cart-total'));
    expect(Number.parseFloat(total['font-size']), `total at ${width}`).toBeGreaterThan(Number.parseFloat(line['font-size']));
    expect(Number(total['font-weight']), `total at ${width}`).toBeGreaterThan(Number(line['font-weight']));
  }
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

// Iteration 2: on the green header the ring is --color-on-primary; its width, style and offset stay.
test('FR-D2-20 every focused control on every page has the same 3 px focus ring, light on the green header', async ({ page }) => {
  for (const name of PAGES) {
    await open(page, name, { role: 'ready' });
    const want = { style: 'solid', width: '3px', offset: '2px' };
    const color = { header: await tokenColor(page, '--color-on-primary'), main: await tokenColor(page, '--color-focus') };
    const rings = { header: new Set(), main: new Set() };
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const s = getComputedStyle(e);
        return { what: `${e.tagName} ${e.textContent.trim().slice(0, 20)}`, where: e.closest('.site-header') ? 'header' : 'main', style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, offset: s.outlineOffset };
      });
      if (!ring) continue;
      const { what, where, ...got } = ring;
      expect(got, `${name}: ${what}`).toEqual({ ...want, color: color[where] });
      rings[where].add(what);
    }
    expect(rings.header.size, `${name}: header controls reached`).toBeGreaterThan(0);
    expect(rings.main.size, `${name}: content controls reached`).toBeGreaterThan(0);
    if (name === 'menu') {
      expect([...rings.header], 'the brand').toContain('A Mesa Tica');
      expect([...rings.main].some((w) => w.startsWith('INPUT')), 'a field').toBe(true);
      expect([...rings.main].some((w) => w.startsWith('BUTTON Add')), 'Add').toBe(true);
    }
    if (name === 'staff') {
      expect([...rings.header], 'a staff link and Sign out').toEqual(expect.arrayContaining(['A Board', 'BUTTON Sign out']));
    }
  }
});

// --- D3: desktop first, then phone ---

// A length token in px, as the page computes it.
function tokenPx(page, name) {
  return page.evaluate((n) => {
    const d = document.createElement('div');
    d.style.width = `var(${n})`;
    document.body.append(d);
    const w = d.getBoundingClientRect().width;
    d.remove();
    return w;
  }, name);
}
const windowSize = (page) => page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
const PAGE_CSS = { menu: 'menu.css', tracking: 'tracking.css', staff: 'staff.css', 'menu-admin': 'menu-admin.css' };

// What the layout of a page is made of: every element's display, position, flex direction, number
// of grid columns and side padding. The same at two widths only if the phone CSS changes nothing.
const layoutOf = (page) => page.evaluate(() => [...document.querySelectorAll('body *')].map((e) => {
  const s = getComputedStyle(e);
  const cols = s.gridTemplateColumns === 'none' ? 0 : s.gridTemplateColumns.split(' ').length;
  return [e.tagName, s.display, s.position, s.flexDirection, cols, s.paddingLeft].join(' ');
}).join('\n'));

test('FR-D3-01 each page CSS has one phone block after its base rules, and each page is laid out differently at 1280 and 390', async ({ page }) => {
  for (const [name, file] of Object.entries(PAGE_CSS)) {
    const text = fs.readFileSync(path.join(ROOT, 'public/css', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const blocks = [...text.matchAll(/@media\s*\(width < 60em\)\s*\{/g)];
    expect(blocks.length, `${file}: one @media (width < 60em) block`).toBe(1);
    // Find the block's closing brace; only whitespace may follow it.
    let depth = 0, end = -1;
    for (let i = blocks[0].index + blocks[0][0].length - 1; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) { end = i; break; }
    }
    expect(text.slice(end + 1).trim(), `${file}: the phone block comes after the base rules`).toBe('');
    const layouts = [];
    for (const width of WIDTHS) {
      await open(page, name, { width, role: 'ready' });
      layouts.push(await layoutOf(page));
    }
    expect(layouts[0] === layouts[1], `${name}: the layout at 1280 and 390 differ`).toBe(false);
  }
});

test('FR-D3-06 at 1920 the content is 1280 px wide and centred', async ({ page }) => {
  for (const name of ['menu', 'staff', 'menu-admin']) {
    await open(page, name, { width: 1920 });
    const main = await box(page.locator('main'));
    expect(main.width, name).toBe(1280);
    expect(main.x, `${name}: centred`).toBe((1920 - 1280) / 2);
    expect((await box(page.locator('header.site-header'))).width, `${name}: the header spans the window`).toBe(1920);
  }
});

test('FR-D3-07 at 1280 the dish grid has 2 or more columns, the cart is on its right and stays in the window to the end of the page', async ({ page }) => {
  await open(page, 'menu', { width: 1280 });
  const lefts = await page.locator('article.dish').evaluateAll((cards) => new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size);
  expect(lefts).toBeGreaterThanOrEqual(2);
  const grid = await box(page.locator('.dish-grid'));
  const cart = await box(page.locator('#cart'));
  expect(cart.x).toBeGreaterThanOrEqual(grid.x + grid.width);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const { h } = await windowSize(page);
  expect(await page.evaluate(() => window.scrollY), 'the page scrolls').toBeGreaterThan(0);
  const r = await page.locator('#cart').evaluate((e) => e.getBoundingClientRect().toJSON());
  expect(r.top, 'cart top in the window').toBeGreaterThanOrEqual(0);
  expect(r.bottom, 'cart bottom in the window').toBeLessThanOrEqual(h);
});

// --- D3, iteration 2: the photo frame across the top of every dish card (FR-D3-21, -22, SC-010) ---

// Each card's frame and the card's inner border edge, its h2 top, and every text and control box
// in it, in page coordinates.
const dishCards = (page) => page.locator('article.dish').evaluateAll((cards) => cards.map((c) => {
  const r = c.getBoundingClientRect();
  const s = getComputedStyle(c);
  const inner = {
    left: r.left + Number.parseFloat(s.borderLeftWidth), right: r.right - Number.parseFloat(s.borderRightWidth),
    top: r.top + Number.parseFloat(s.borderTopWidth),
  };
  const frame = c.firstElementChild;
  const f = frame.getBoundingClientRect();
  const boxes = [];
  const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (!t.textContent.trim() || !t.parentElement.checkVisibility() || t.parentElement.closest('.vh')) continue;
    const range = document.createRange();
    range.selectNodeContents(t);
    for (const b of range.getClientRects()) boxes.push({ what: t.textContent.trim().slice(0, 20), b: b.toJSON() });
  }
  for (const e of c.querySelectorAll('button, a, input, select, textarea')) if (e.checkVisibility()) boxes.push({ what: e.tagName, b: e.getBoundingClientRect().toJSON() });
  return {
    code: c.dataset.code, first: frame.className, inner,
    frame: { left: f.left, right: f.right, top: f.top, width: f.width, height: f.height },
    h2: c.querySelector('h2').getBoundingClientRect().top,
    over: boxes.filter(({ b }) => b.left < f.right && f.left < b.right && b.top < f.bottom && f.top < b.bottom).map(({ what }) => what),
  };
}));

async function expectFramedCards(page, what) {
  const cards = await dishCards(page);
  expect(cards.length, what).toBeGreaterThan(1);
  const { width, height } = cards[0].frame;
  expect(Math.abs(width / height - 4 / 3) * height, `${what}: the frame is 4:3`).toBeLessThanOrEqual(1);
  const rows = new Map();
  for (const c of cards) {
    const at = `${what}, ${c.code}`;
    expect(c.first, `${at}: the frame is the first child`).toBe('dish-photo');
    for (const side of ['left', 'right', 'top']) expect(Math.abs(c.frame[side] - c.inner[side]), `${at}: the frame meets the card's ${side} edge`).toBeLessThanOrEqual(1);
    expect(Math.abs(c.frame.width - width), `${at}: frame width`).toBeLessThanOrEqual(1);
    expect(Math.abs(c.frame.height - height), `${at}: frame height`).toBeLessThanOrEqual(1);
    expect(c.over, `${at}: nothing over the frame (FR-D3-22)`).toEqual([]);
    const row = Math.round(c.frame.top);
    rows.set(row, [...(rows.get(row) ?? []), c.h2]);
  }
  for (const tops of rows.values()) expect(Math.max(...tops) - Math.min(...tops), `${what}: the names of a row start at one height`).toBeLessThanOrEqual(1);
}

for (const set of ['photo', 'long']) {
  test(`FR-D3-21 SC-010 FR-D3-22 FR-D3-07 on the ${set} set every dish card starts with a full-width 4:3 frame of one size, and nothing sits on it`, async ({ page }) => {
    for (const width of WIDTHS) {
      await open(page, 'menu', { width, set });
      if (set === 'photo') await expect(page.locator('article.dish[data-code="M1"] .dish-photo img')).toHaveCount(1);
      await expectFramedCards(page, `${set} at ${width}`);
      if (width === 1280) {
        const lefts = await page.locator('article.dish').evaluateAll((cards) => new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size);
        expect(lefts, `${set}: three columns beside the cart at 1280`).toBe(3);
      }
      // A photo that can't load: the placeholder takes its place in a frame of the same size.
      await page.route('**/photos/*', (route) => route.fulfill({ status: 404 }));
      await page.reload();
      await expect(page.locator('article.dish').first()).toBeVisible();
      await expect(page.locator('article.dish .dish-photo img')).toHaveCount(0);
      await expectFramedCards(page, `${set} at ${width}, photos answered 404`);
      await page.unroute('**/photos/*');
    }
  });
}

test('FR-D3-08 with 20 cart lines the lines scroll inside the cart and the total and Place order stay in the window', async ({ page }) => {
  await open(page, 'menu', { width: 1280, set: 'long' });
  const adds = page.locator('article.dish button.add:not([disabled])');
  expect(await adds.count()).toBeGreaterThanOrEqual(20);
  for (let i = 0; i < 20; i++) await adds.nth(i).click();
  await expect(page.locator('#cart-lines > li')).toHaveCount(20);
  const lines = page.locator('#cart-lines');
  expect(await lines.evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
  expect(await lines.evaluate((e) => e.scrollHeight > e.clientHeight), 'the lines scroll').toBe(true);
  const { h } = await windowSize(page);
  for (const id of ['#cart-total', '#place-order']) {
    const r = await page.locator(id).evaluate((e) => e.getBoundingClientRect().toJSON());
    expect(r.top, id).toBeGreaterThanOrEqual(0);
    expect(r.bottom, id).toBeLessThanOrEqual(h);
  }
});

test('FR-D3-09 at 390 the cart bar is fixed to the bottom with the unit count and total, or "Your cart is empty"', async ({ page }) => {
  await open(page, 'menu', { width: 390 });
  const bar = page.locator('.cart-bar');
  expect(await css(bar, 'position')).toBe('fixed');
  const { h } = await windowSize(page);
  const at = async () => bar.evaluate((e) => e.getBoundingClientRect().bottom);
  expect(await at()).toBe(h);
  await expect(page.locator('#bar-summary')).toHaveText('Your cart is empty');
  expect(Math.round((await box(bar)).height)).toBeGreaterThanOrEqual(Math.round(await tokenPx(page, '--bar-height')));
  await page.locator('article.dish[data-code="M2"] button.add').click();
  await page.locator('article.dish[data-code="S3"] button.add').click();
  await expect(page.locator('#bar-summary')).toHaveText('2 items · ₡6,500');
  await expect(bar.getByRole('button', { name: 'View cart' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  expect(await at(), 'still at the bottom after scrolling').toBe(h);
});

test('FR-D3-10 FR-D3-20 at 390 View cart opens the cart full screen, keeps focus and the reader inside it, and Close gives focus back', async ({ page }) => {
  await open(page, 'menu', { width: 390 });
  const addAt = await box(page.locator('article.dish button.add').first());
  await page.locator('article.dish[data-code="M2"] button.add').click();
  const view = page.getByRole('button', { name: 'View cart' });
  await view.click();
  const dialog = page.locator('#cart-dialog');
  await expect(dialog).toHaveAttribute('open');
  await settle(page); // measured once its short open motion has ended
  const { w, h } = await windowSize(page);
  expect(await box(dialog)).toEqual({ x: 0, y: 0, width: w, height: h });
  // Heading and Close at the top; total and Place order at the bottom.
  const top = Math.round(await tokenPx(page, '--space-8'));
  for (const what of [page.locator('#cart-heading'), dialog.getByRole('button', { name: 'Close' })]) {
    expect((await box(what)).y, 'at the top').toBeLessThan(top);
  }
  for (const what of [page.locator('#cart-total'), page.locator('#place-order')]) {
    const b = await box(what);
    expect(b.y + b.height, 'at the bottom').toBeGreaterThan(h - 2 * top);
  }
  await expect(page.locator('#cart-heading')).toBeFocused();
  // Past the cart's last control Chromium's Tab goes to the browser's own controls (the body is
  // active), then back into the cart; it never reaches the menu, the header or the bar.
  let inCart = 0;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const where = await page.evaluate(() => (document.activeElement?.closest('#cart-dialog') ? 'cart' : document.activeElement === document.body ? 'browser' : document.activeElement?.outerHTML.slice(0, 80)));
    expect(['cart', 'browser'], `Tab ${i + 1} reached ${where}`).toContain(where);
    if (where === 'cart') inCart++;
  }
  expect(inCart, 'Tab moves through the cart').toBeGreaterThan(2);
  const hit = await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('#cart-dialog')), { x: addAt.x + addAt.width / 2, y: Math.min(addAt.y + addAt.height / 2, h - 1) });
  expect(hit, 'a tap where the menu was hits the cart').toBe(true);
  const tree = await page.ariaSnapshot();
  expect(tree).toContain('Your cart');
  for (const outside of ['Mesa Tica', 'Search the menu', 'View cart']) expect(tree, `${outside} is not read`).not.toContain(outside);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).not.toHaveAttribute('open');
  await expect(view).toBeFocused();
});

test('FR-D3-12 the open message, and the closed message, is the first thing in the content at both widths', async ({ page }) => {
  const first = () => page.evaluate(() => {
    const shown = [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 0 && !e.closest('.vh'));
    const top = Math.min(...shown.map((e) => e.getBoundingClientRect().top));
    return shown.filter((e) => e.getBoundingClientRect().top <= top + 1).map((e) => e.closest('main > *').id);
  });
  for (const [moment, words] of [[MOMENT, 'Open now'], [CLOSED_MOMENT, 'Closed. Opens tomorrow at 10:00']]) {
    await shared.demo.server.clock.set(moment);
    for (const width of WIDTHS) {
      await open(page, 'menu', { width });
      await expect(page.locator('#open-status')).toContainText(words);
      expect(new Set(await first()), `${words} at ${width}`).toEqual(new Set(['open-status']));
    }
  }
});

test('FR-D3-13 the tracking column is at most --read-max wide and centred at both widths', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'tracking', { width });
    const b = await box(page.locator('main.track'));
    expect(b.width, `at ${width}`).toBeLessThanOrEqual(Math.round(await tokenPx(page, '--read-max')));
    expect(Math.abs(b.x - (width - b.x - b.width)), `centred at ${width}`).toBeLessThanOrEqual(1);
  }
});

const COLUMNS = ['Received', 'Preparing', 'Ready'];
const boardColumns = (page) => page.locator('section.column');

test('FR-D3-14 at 1280 Received, Preparing and Ready are side by side, each headed by its status and count, under the filters and freshness line', async ({ page }) => {
  await open(page, 'staff', { width: 1280 });
  const cols = boardColumns(page);
  await expect(cols).toHaveCount(3);
  const boxes = [];
  for (const [i, status] of COLUMNS.entries()) {
    const head = cols.nth(i).locator('h2');
    await expect(head.locator('.status')).toHaveAttribute('data-status', status);
    await expect(head).toHaveText(new RegExp(`^${status} · \\d+$`));
    boxes.push(await box(cols.nth(i)));
  }
  for (let i = 1; i < 3; i++) {
    expect(boxes[i].y, 'same top').toBe(boxes[0].y);
    expect(boxes[i].x, 'to the right').toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].width);
  }
  for (const above of ['.board-tools .filter-list', '#fresh']) {
    const b = await box(page.locator(above));
    expect(b.y + b.height, `${above} above the columns`).toBeLessThanOrEqual(boxes[0].y);
  }
});

test('FR-D3-15 at 390 the columns stack in order, and 50 orders make the page longer with no sideways scroll', async ({ page }) => {
  for (const set of ['demo', 'long']) {
    await open(page, 'staff', { width: 390, set });
    const cols = boardColumns(page);
    let prev = null;
    for (const [i, status] of COLUMNS.entries()) {
      await expect(cols.nth(i).locator('h2 .status'), set).toHaveAttribute('data-status', status);
      const b = await box(cols.nth(i));
      if (prev) {
        expect(b.y, `${set}: ${status} under the one before`).toBeGreaterThanOrEqual(prev.y + prev.height);
        expect(b.x, `${set}: ${status} in the same column`).toBe(prev.x);
      }
      prev = b;
    }
    const { scrollWidth, scrollHeight, w, h } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, w: innerWidth, h: innerHeight,
    }));
    expect(scrollWidth, `${set}: no sideways scroll`).toBeLessThanOrEqual(w);
    if (set === 'long') {
      await expect(cols.nth(0).locator('article.order-card')).toHaveCount(50);
      expect(scrollHeight).toBeGreaterThan(50 * h / 10);
    }
  }
});

// A panel's place: on the right, --panel-width wide and the window's height at 1280; the whole
// window at 390.
async function expectPanel(page, locator, width, what) {
  await settle(page); // measured once its short open motion has ended
  const { w, h } = await windowSize(page);
  const b = await box(locator);
  if (width === 1280) {
    expect(b, `${what} at 1280`).toEqual({ x: w - Math.round(await tokenPx(page, '--panel-width')), y: 0, width: Math.round(await tokenPx(page, '--panel-width')), height: h });
  } else {
    expect(b, `${what} at 390`).toEqual({ x: 0, y: 0, width: w, height: h });
  }
}

test('FR-D3-16 an opened order is a panel on the right at 1280 and full screen at 390, and Back to board keeps the filter', async ({ page }) => {
  for (const width of WIDTHS) {
    const { roles } = await open(page, 'staff', { width });
    await page.getByRole('button', { name: 'Collected', exact: true }).click();
    await page.locator(`.open-order[data-number="${roles.orders.collected}"]`).click();
    const panel = page.locator('dialog.panel#panel');
    await expect(panel).toHaveAttribute('open');
    await expectPanel(page, panel, width, 'the order');
    await panel.getByRole('button', { name: 'Back to board' }).click();
    await expect(panel).not.toHaveAttribute('open');
    await expect(page.getByRole('button', { name: 'Collected', exact: true }), `at ${width}`).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`.open-order[data-number="${roles.orders.collected}"]`)).toBeVisible();
  }
});

test('FR-D3-17 menu admin has no table: a row of labelled values per dish at 1280, one card per dish at 390', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu-admin', { width });
    await expect(page.locator('table')).toHaveCount(0);
    const row = page.locator('li.dish-row').first();
    await expect(row.locator('> article.card')).toHaveCount(1);
    const tops = await row.locator('.values > .value').evaluateAll((vs) => vs.map((v) => Math.round(v.getBoundingClientRect().top)));
    expect(tops.length).toBeGreaterThanOrEqual(4);
    if (width === 1280) expect(new Set(tops).size, 'the values side by side').toBe(1);
    else expect(tops, 'the values stacked').toEqual([...tops].sort((a, b) => a - b).filter((t, i, a) => i === 0 || t > a[i - 1]));
    const card = await box(row);
    const main = await page.locator('main').evaluate((m) => m.clientWidth - parseFloat(getComputedStyle(m).paddingLeft) - parseFloat(getComputedStyle(m).paddingRight));
    expect(card.width, 'one card across').toBe(Math.round(main));
  }
});

test('FR-D3-18 the edit form, the add form and the history are a panel at 1280 and full screen at 390', async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, 'menu-admin', { width });
    for (const [what, opener, panel, close] of [
      ['edit', page.locator('[data-action="edit"]').first(), '#editor', '#editor-cancel'],
      ['add', page.locator('#add-dish'), '#editor', '#editor-cancel'],
      ['history', page.locator('[data-action="history"]').first(), '#history', '#history-close'],
    ]) {
      await opener.click();
      await expect(page.locator(`dialog.panel${panel}`)).toHaveAttribute('open');
      await expectPanel(page, page.locator(panel), width, what);
      await page.locator(close).click();
      await expect(page.locator(panel)).not.toHaveAttribute('open');
    }
  }
});

test('FR-D3-19 the sign-in card is centred and at most --signin-width wide at both widths', async ({ page }) => {
  for (const width of WIDTHS) {
    for (const name of ['staff', 'menu-admin']) {
      const { server } = shared.demo;
      await page.context().clearCookies();
      await page.setViewportSize({ width, height: 900 });
      await page.goto(server.baseUrl + (name === 'staff' ? '/staff' : '/staff/menu'));
      const card = page.locator('#sign-in');
      await expect(card).toBeVisible();
      const b = await box(card);
      expect(b.width, `${name} at ${width}`).toBeLessThanOrEqual(Math.round(await tokenPx(page, '--signin-width')));
      expect(Math.abs(b.x - (width - b.x - b.width)), `${name} centred at ${width}`).toBeLessThanOrEqual(1);
    }
  }
});

// --- D4: the order status at a glance (tracking page at 390 × 700) ---

const ROLES = ['received', 'preparing', 'ready', 'collected', 'cancelled'];
const STEP_NAMES = ['Received', 'Preparing', 'Ready', 'Collected'];
const PHONE = { width: 390, height: 700 };
const area = (page) => page.locator('.status-area');
const label = (page) => page.locator('.status.status-lg');
const rectOf = (locator) => locator.first().evaluate((e) => e.getBoundingClientRect().toJSON());

test('FR-D4-01 the status label is the largest text, above the order details, with its explanation and time under it', async ({ page }) => {
  for (const role of ROLES) {
    await open(page, 'tracking', { ...PHONE, role });
    const sizes = await page.evaluate(() => {
      const shown = [...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && !e.closest('.vh') &&
        [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
      return Math.max(...shown.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    });
    expect(parseFloat(await css(label(page), 'font-size')), `${role}: largest`).toBe(sizes);
    expect(parseFloat(await css(label(page), 'font-size')), role).toBe(Math.round(await tokenPx(page, '--text-3xl')));
    const l = await rectOf(label(page));
    const explain = await rectOf(area(page).locator('.explain'));
    const since = await rectOf(area(page).locator('.since'));
    expect(explain.top, `${role}: explanation under the label`).toBeGreaterThanOrEqual(l.bottom);
    expect(since.top, `${role}: time under the explanation`).toBeGreaterThanOrEqual(explain.bottom);
    await expect(area(page).locator('.since'), role).toHaveText(/\d\d:\d\d/);
    expect((await rectOf(page.locator('section.order'))).top, `${role}: above the order details`).toBeGreaterThanOrEqual((await rectOf(area(page))).bottom);
  }
});

test('FR-D4-02 the four steps are in words, done with the check icon, current with the current icon, to come with the todo icon', async ({ page }) => {
  const ICON = { done: 'check.svg', current: 'current.svg', todo: 'todo.svg' };
  for (const role of ['received', 'preparing', 'ready', 'collected']) {
    await open(page, 'tracking', { ...PHONE, role });
    const steps = page.locator('ol.steps > li');
    await expect(steps.locator('[aria-hidden="true"]'), role).toHaveText(STEP_NAMES);
    const seen = {};
    for (let i = 0; i < 4; i++) {
      const li = steps.nth(i);
      const state = await li.getAttribute('data-step');
      const icon = await css(li, 'mask-image', '::before');
      expect(icon, `${role} step ${i + 1} (${state})`).toContain(ICON[state]);
      seen[state] = { icon, weight: await css(li, 'font-weight'), line: await css(li, 'text-decoration-line') };
    }
    // Not by color alone: each state has its own icon, and the current one is also bold and underlined.
    const states = Object.keys(seen);
    expect(new Set(states.map((s) => seen[s].icon)).size, role).toBe(states.length);
    if (seen.current) {
      expect(seen.current.weight, role).toBe('700');
      expect(seen.current.line, role).toBe('underline');
      for (const other of states.filter((s) => s !== 'current')) expect(seen[other].line, `${role} ${other}`).toBe('none');
    }
  }
});

test('FR-D4-03 each step reads "Step n of 4: name, state", and only the current step has aria-current', async ({ page }) => {
  const WORDS = { done: 'done', current: 'current step', todo: 'to come' };
  for (const role of ['received', 'preparing', 'ready', 'collected']) {
    await open(page, 'tracking', { ...PHONE, role });
    const steps = page.locator('ol.steps > li');
    await expect(steps).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const li = steps.nth(i);
      const state = await li.getAttribute('data-step');
      await expect(li.locator('.vh'), `${role} step ${i + 1}`).toHaveText(`Step ${i + 1} of 4: ${STEP_NAMES[i]}, ${WORDS[state]}`);
      if (state === 'current') await expect(li).toHaveAttribute('aria-current', 'step');
      else await expect(li).not.toHaveAttribute('aria-current');
    }
  }
  await open(page, 'tracking', { ...PHONE, role: 'preparing' });
  await expect(page.locator('ol.steps > li[aria-current="step"] .vh')).toHaveText('Step 2 of 4: Preparing, current step');
  // A screen reader reads the step text, not the word beside it as well.
  const tree = await page.locator('ol.steps').ariaSnapshot();
  expect(tree).toContain('Step 2 of 4: Preparing, current step');
  expect(tree.match(/Preparing/g)).toHaveLength(1);
  // Collected (scenario 5): every step done, and the label says Collected.
  await open(page, 'tracking', { ...PHONE, role: 'collected' });
  await expect(label(page)).toHaveText('Collected');
  for (let i = 0; i < 4; i++) await expect(page.locator('ol.steps > li').nth(i)).toHaveAttribute('data-step', 'done');
});

test('FR-D4-04 a Cancelled order has no steps, and the label, the reason and the contact are at the top', async ({ page }) => {
  for (const set of ['demo', 'long']) {
    const { roles } = await open(page, 'tracking', { ...PHONE, role: 'cancelled', set });
    await expect(page.locator('ol.steps'), set).toHaveCount(0);
    await expect(label(page), set).toHaveText('Cancelled');
    await expect(area(page).locator('blockquote.reason'), set).toHaveText(roles.reason);
    await expect(area(page).locator('.contact'), set).toContainText('Contact the restaurant');
    expect(await page.evaluate(() => document.querySelector('#view > *')?.classList.contains('status-area')), `${set}: the status area comes first`).toBe(true);
    for (const what of [label(page), area(page).locator('blockquote.reason')]) {
      expect((await rectOf(what)).top, `${set}: in the first screen`).toBeLessThan(PHONE.height);
    }
  }
});

test('FR-D4-05 at 390 and 320 the steps wrap onto more lines and no step name is cut off', async ({ page }) => {
  for (const set of ['demo', 'long']) {
    for (const width of [390, 320]) {
      await open(page, 'tracking', { width, height: 700, role: 'preparing', set });
      const steps = await page.locator('ol.steps > li').evaluateAll((lis) => lis.map((li) => {
        const r = li.getBoundingClientRect();
        return { top: Math.round(r.top), right: r.right, cut: li.scrollWidth > li.clientWidth + 1 };
      }));
      expect(new Set(steps.map((s) => s.top)).size, `${set} at ${width}: more than one line`).toBeGreaterThan(1);
      for (const [i, s] of steps.entries()) {
        expect(s.cut, `${set} at ${width}: ${STEP_NAMES[i]} cut off`).toBe(false);
        expect(s.right, `${set} at ${width}: ${STEP_NAMES[i]} inside the window`).toBeLessThanOrEqual(width);
      }
    }
  }
});

// A fresh server with one Ready order of 2 × S2, so the tap changes no shared order.
async function readyOrder() {
  const server = await freshServer();
  const { number, token } = await placeTracked(server, [{ dishCode: 'S2', quantity: 2 }]);
  await moveOrder(server, await signIn(server, 'luis'), number, 'Preparing', 'Ready');
  return { server, roles: { tracking: { ready: token }, staff: { user: 'luis' }, orders: { ready: number } } };
}

test('FR-D4-06 Ready: the success look, the number in --text-3xl, the instructions, "Pay at pickup" and I got it or its thanks inside the area', async ({ page }) => {
  for (const set of ['demo', 'long']) {
    const { roles } = await open(page, 'tracking', { ...PHONE, role: 'ready', set });
    const a = area(page);
    expect(await css(a, 'background-color'), set).toBe(await tokenColor(page, '--color-success-bg'));
    for (const side of ['top', 'right', 'bottom', 'left']) {
      expect(await css(a, `border-${side}-color`), `${set} ${side}`).toBe(await tokenColor(page, '--color-success'));
      expect(parseFloat(await css(a, `border-${side}-width`)), `${set} ${side}`).toBe(await tokenPx(page, '--border-thick'));
    }
    await expect(a.locator('.order-number'), set).toHaveText(`#${roles.orders.ready}`);
    expect(await css(a.locator('.order-number'), 'font-size'), set).toBe(`${await tokenPx(page, '--text-3xl')}px`);
    await expect(a.locator('.instructions'), set).not.toBeEmpty();
    await expect(a.locator('.pay'), set).toHaveText(set === 'demo' ? 'Pay at pickup: ₡2,800' : 'Pay at pickup: ₡98,999,901');
    await expect(a.getByRole('button', { name: 'I got it' }), set).toBeVisible();
  }
  await open(page, 'tracking', { ...PHONE, role: 'ready', set: await readyOrder() });
  await area(page).getByRole('button', { name: 'I got it' }).click();
  await expect(area(page).locator('.thanks, .msg[data-kind="success"]').first()).toContainText('You said you got it');
});

test('FR-D4-07 at 390 × 700 the label, the explanation and the Ready number show without scrolling', async ({ page }) => {
  for (const set of ['demo', 'long']) {
    for (const role of ROLES) {
      await open(page, 'tracking', { ...PHONE, role, set });
      expect(await page.evaluate(() => window.scrollY), `${set} ${role}: not scrolled`).toBe(0);
      const parts = [label(page), area(page).locator('.explain')];
      if (role === 'ready') parts.push(area(page).locator('.order-number'));
      for (const part of parts) {
        const r = await rectOf(part);
        expect(r.top, `${set} ${role}`).toBeGreaterThanOrEqual(0);
        expect(r.bottom, `${set} ${role}: ${await part.first().textContent()} in the window`).toBeLessThanOrEqual(PHONE.height);
      }
    }
  }
});

test('FR-D4-08 stale: the warning above the status area, "May be out of date" on the status, the status at full contrast', async ({ page }) => {
  await open(page, 'tracking', { ...PHONE, role: 'preparing' });
  const color = await css(label(page), 'color');
  await page.route('**/api/track/**', (route) => route.abort());
  const warning = page.locator('#stale');
  await expect(warning).toBeVisible({ timeout: 6000 });
  await expect(warning).toHaveAttribute('data-kind', 'warning');
  expect((await rectOf(warning)).bottom, 'above the status area').toBeLessThanOrEqual((await rectOf(area(page))).top);
  await expect(area(page).locator('.out-of-date')).toHaveText('May be out of date');
  await expect(area(page).locator('.out-of-date')).toBeVisible();
  expect(await css(label(page), 'color'), 'the status keeps its color').toBe(color);
  const faded = await label(page).evaluate((e) => {
    for (let n = e; n; n = n.parentElement) if (parseFloat(getComputedStyle(n).opacity) < 1) return n.tagName;
    return null;
  });
  expect(faded, 'no opacity under 1').toBe(null);
});

test('FR-D4-09 under the status area come the order details, the note card, then the freshness line', async ({ page }) => {
  for (const role of ROLES) {
    await open(page, 'tracking', { ...PHONE, role });
    const order = ['.status-area', 'section.order', 'section.note-card', 'p.fresh'];
    const tops = [];
    for (const sel of order) {
      if (!(await page.locator(sel).count())) continue;
      tops.push([sel, (await rectOf(page.locator(sel))).top]);
    }
    expect(tops.map(([s]) => s).slice(0, 2), role).toEqual(['.status-area', 'section.order']);
    expect(tops.at(-1)[0], role).toBe('p.fresh');
    for (let i = 1; i < tops.length; i++) expect(tops[i][1], `${role}: ${tops[i][0]} under ${tops[i - 1][0]}`).toBeGreaterThan(tops[i - 1][1]);
  }
});

// --- D5: every screen state designed ---

const block = (page, kind) => page.locator(`.block[data-kind="${kind}"]`);
// The parent the block sits in, by id: it takes the place of that content.
const placeOf = (locator) => locator.first().evaluate((e) => e.parentElement.closest('[id]')?.id);
const noMotion = (page) => page.evaluate(() => document.getAnimations().length);

test('FR-D5-03 every loading state is the same loading block, in the place of the content, with no motion', async ({ page }) => {
  for (const width of WIDTHS) {
    const seen = [];
    const take = async (where, place) => {
      const b = block(page, 'loading');
      await expect(b, `${where} at ${width}`).toBeVisible();
      await expect(b).toHaveAttribute('role', 'status');
      await expect(b).not.toBeEmpty();
      expect(await placeOf(b), `${where}: in the place of the content`).toBe(place);
      expect(await noMotion(page), `${where}: no animation`).toBe(0);
      seen.push([where, await look(b)]);
    };
    await page.route('**/api/menu', () => {}); // never answered
    await open(page, 'menu', { width, wait: false });
    await take('menu', 'dishes');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.route('**/api/track/**', () => {});
    await open(page, 'tracking', { width, wait: false });
    await take('tracking', 'view');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // The first board request finds no sign-in; every one after the sign-in is held.
    let first = true;
    await page.route('**/api/staff/orders?*', (route) => {
      if (first) {
        first = false;
        return route.continue();
      }
    });
    await open(page, 'staff', { width, signedIn: false });
    await page.getByLabel('Username').fill('luis');
    await page.getByLabel('Password').fill(shared.demo.roles.staff.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await take('board', 'orders');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.route('**/api/staff/menu', () => {});
    await open(page, 'menu-admin', { width, wait: false });
    await take('menu admin', 'dishes');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    for (const [where, l] of seen.slice(1)) expect(l, `${where} at ${width} as on the menu`).toEqual(seen[0][1]);
  }
});

test('FR-D5-04 every empty state is the same empty block, with its action', async ({ page }) => {
  // Every dish out of season, so the menu has none to show.
  const server = await freshServer();
  const { dishes } = await (await fetch(`${server.baseUrl}/api/menu`)).json();
  for (const d of dishes) setDish(server, d.code, { endDate: '2026-11-01' });
  const bare = { server, roles: { staff: { user: 'luis' } } };

  for (const width of WIDTHS) {
    const seen = [];
    const take = async (where, locator, action) => {
      await expect(locator, `${where} at ${width}`).toBeVisible();
      await expect(locator).toHaveAttribute('data-kind', 'empty');
      if (action) await expect(locator.getByRole('button', { name: action }), `${where}: ${action}`).toBeVisible();
      seen.push([where, await look(locator)]);
    };
    await open(page, 'menu', { width });
    if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
    await take('Your cart is empty', page.locator('#cart .block', { hasText: 'Your cart is empty' }));

    await open(page, 'menu', { width, set: bare, wait: false });
    await take('No dishes available right now', page.locator('#dishes .block', { hasText: 'No dishes available right now' }));

    await open(page, 'menu', { width });
    await page.getByLabel('Search the menu').fill('pizza');
    await take('No dishes match', page.locator('#dishes .block', { hasText: 'No dishes match' }), 'Clear search and tags');

    // The demo board has no order in Preparing once only #1 is kept.
    await page.route('**/api/staff/orders?*', async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      route.fulfill({ response: res, json: { ...body, orders: body.orders.filter((o) => o.status !== 'Preparing') } });
    });
    await open(page, 'staff', { width });
    await take('No orders Preparing', page.locator('section.column .block', { hasText: 'No orders Preparing' }));
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.route('**/api/staff/orders?*', async (route) => {
      const res = await route.fetch();
      const filter = new URL(route.request().url()).searchParams.get('filter');
      route.fulfill({ response: res, json: filter === 'cancelled' ? { ...(await res.json()), orders: [] } : await res.json() });
    });
    await open(page, 'staff', { width });
    await page.getByRole('button', { name: 'Cancelled', exact: true }).click();
    await take('No cancelled orders', page.locator('#orders .block', { hasText: /^No cancelled orders$/i }));
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await open(page, 'staff', { width, set: bare });
    await page.locator('#problems').click();
    await take('No open problems', page.locator('#problems-list .block', { hasText: 'No open problems' }));

    await page.route('**/api/staff/menu', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const res = await route.fetch();
      route.fulfill({ response: res, json: { ...(await res.json()), dishes: [] } });
    });
    await open(page, 'menu-admin', { width, wait: false });
    await take('No dishes yet', page.locator('#dishes .block', { hasText: 'No dishes yet' }), 'Add dish');
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    for (const [where, l] of seen.slice(1)) expect(l, `${where} at ${width} as "Your cart is empty"`).toEqual(seen[0][1]);
  }
});

test('FR-D5-05 every error state is the same error block, with Try again or its hint', async ({ page }) => {
  for (const width of WIDTHS) {
    const seen = [];
    const take = async (where, locator, more) => {
      await expect(locator, `${where} at ${width}`).toBeVisible({ timeout: 8000 });
      await expect(locator).toHaveAttribute('data-kind', 'error');
      await more(locator);
      seen.push([where, await look(locator)]);
    };
    await page.route('**/api/menu', (route) => route.abort());
    await open(page, 'menu', { width, wait: false });
    await take('The menu could not load', page.locator('#dishes .block', { hasText: 'The menu could not load' }),
      (b) => expect(b.getByRole('button', { name: 'Try again' })).toBeVisible());
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.route('**/api/track/**', (route) => route.abort());
    await open(page, 'tracking', { width, wait: false });
    await take("Can't load", page.locator('#view .block', { hasText: "Can't load your order right now. Trying again." }), async () => {});
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${shared.demo.server.baseUrl}/track/${'z'.repeat(22)}`);
    await take('This link is not valid', page.locator('#view .block', { hasText: 'This link is not valid' }),
      (b) => expect(b).toContainText('Check that you opened the whole link'));

    for (const [where, l] of seen.slice(1)) expect(l, `${where} at ${width} as on the menu`).toEqual(seen[0][1]);
  }
});

test('FR-D5-06 closed: the info message first in the content, and the same words as Place order\'s reason', async ({ page }) => {
  for (const width of WIDTHS) {
    await shared.demo.server.clock.set(CLOSED_MOMENT);
    await page.clock.setFixedTime(new Date(CLOSED_MOMENT));
    await open(page, 'menu', { width });
    const closed = page.locator('#open-status');
    await expect(closed).toHaveText('Closed. Opens tomorrow at 10:00');
    await expect(closed).toHaveAttribute('data-kind', 'info');
    expect(await page.evaluate(() => [...document.querySelector('main').querySelectorAll('*')]
      .find((e) => e.checkVisibility() && !e.closest('.vh') && e.textContent.trim())?.id), `${width}: first in the content`).toBe('open-status');
    await page.locator('article.dish button.add').first().click();
    if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
    const place = page.locator('#place-order');
    await expect(place).toBeDisabled();
    const reason = await place.evaluate((e) => e.getAttribute('aria-describedby').split(/\s+/)
      .map((id) => document.getElementById(id)).filter((d) => d?.checkVisibility()).map((d) => d.textContent.trim()).join(' '));
    expect(reason, `${width}: Place order's reason`).toBe('Closed. Opens tomorrow at 10:00');
    await shared.demo.server.clock.set(MOMENT);
    await page.clock.setFixedTime(new Date(MOMENT));
  }
});

// The colour and opacity of the data a stale page keeps, to compare before and after.
const keptLook = (locator) => locator.first().evaluate((e) => {
  let opacity = 1;
  for (let n = e; n; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
  return { color: getComputedStyle(e).color, opacity };
});

test('FR-D5-07 stale is the same warning at the top of the content, above the freshness line, with the data kept at full contrast', async ({ page }) => {
  const cases = [
    ['staff', '**/api/staff/orders?*', 'article.order-card h3, article.order-card .open-order'],
    ['menu-admin', '**/api/staff/menu', 'li.dish-row .dish-name'],
    ['tracking', '**/api/track/**', '.status-lg'],
  ];
  for (const width of WIDTHS) {
    let first = null;
    for (const [name, url, data] of cases) {
      await open(page, name, { width });
      const before = await keptLook(page.locator(data));
      await page.route(url, (route) => (route.request().method() === 'GET' ? route.abort() : route.continue()));
      const stale = page.locator('#stale');
      await expect(stale, `${name} at ${width}`).toBeVisible({ timeout: 6000 });
      await expect(stale).toHaveClass(/\bmsg\b/);
      await expect(stale).toHaveAttribute('data-kind', 'warning');
      const l = await look(stale);
      if (first) expect(l, `${name} at ${width} as on the board`).toEqual(first);
      else first = l;
      // At the top of the content: nothing shown in main above it, and above the freshness line.
      const above = await stale.evaluate((s) => {
        const top = s.getBoundingClientRect().top;
        return [...document.querySelector('main').querySelectorAll('*')]
          .filter((e) => !s.contains(e) && !e.contains(s) && e.checkVisibility() && !e.closest('.vh') && e.getBoundingClientRect().height > 0)
          .filter((e) => e.getBoundingClientRect().bottom <= top + 1).map((e) => e.tagName + (e.id ? '#' + e.id : ''));
      });
      expect(above, `${name} at ${width}: nothing above the warning`).toEqual([]);
      const fresh = page.locator('#fresh');
      if (await fresh.isVisible()) expect((await box(stale)).y, `${name}: above the freshness line`).toBeLessThan((await box(fresh)).y);
      expect(await keptLook(page.locator(data)), `${name} at ${width}: the kept data`).toEqual(before);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  }
});

// A warning message with its changes, one li each, right next to what changed.
async function expectConflict(msg, where, { changes, next }) {
  await expect(msg, where).toBeVisible();
  await expect(msg).toHaveClass(/\bmsg\b/);
  await expect(msg).toHaveAttribute('data-kind', 'warning');
  if (changes > 1) await expect(msg.locator('li'), `${where}: one line per change`).toHaveCount(changes);
  const m = await box(msg);
  const n = await box(next);
  const gap = n.y >= m.y ? n.y - (m.y + m.height) : m.y - (n.y + n.height);
  expect(gap, `${where}: next to what changed`).toBeLessThanOrEqual(48);
  expect(gap).toBeGreaterThanOrEqual(-1);
}

test('FR-D5-08 each conflict is a warning next to what changed, each change on its own line', async ({ page }) => {
  for (const width of WIDTHS) {
    // Menu changed: in the cart, above the lines.
    await open(page, 'menu', { width });
    const { dishes } = await (await fetch(`${shared.demo.server.baseUrl}/api/menu`)).json();
    await page.route('**/api/orders', (route) => route.fulfill({ status: 422, json: { reason: 'menu_changed', dishes, changes: [
      { change: 'price', name: dishes[0].name, from: 4000, to: dishes[0].price },
      { change: 'price', name: dishes[1].name, from: 1000, to: dishes[1].price },
    ] } }));
    await page.locator('article.dish button.add').nth(0).click();
    await page.locator('article.dish button.add').nth(1).click();
    if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
    await page.locator('#place-order').click();
    const changed = page.locator('#cart-message .msg');
    await expectConflict(changed, `menu changed at ${width}`, { changes: 2, next: page.locator('#cart-lines') });
    expect((await box(changed)).y, 'above the lines').toBeLessThan((await box(page.locator('#cart-lines'))).y);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // Order changed: in the panel, above the moves.
    const { server, roles } = await open(page, 'staff', { width });
    const order = await (await staffFetch(server, `/api/staff/orders/${roles.orders.received}`, { cookie: await signIn(server, 'luis') })).json();
    await page.route('**/api/staff/orders/*/status', (route) => route.fulfill({ status: 409, json: { reason: 'conflict', order } }));
    await openOrder(page, roles.orders.received);
    await page.locator('#panel-moves .move[data-to="Preparing"]').click();
    await expectConflict(page.locator('#panel-message'), `order changed at ${width}`, { changes: 1, next: page.locator('#panel-moves') });
    expect((await box(page.locator('#panel-message'))).y, 'above the moves').toBeLessThan((await box(page.locator('#panel-moves'))).y);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // Dish changed: at the top of the form, with what the other person changed.
    const fresh = await freshServer();
    const staff = { server: fresh, roles: { staff: { user: 'luis' } } };
    await open(page, 'menu-admin', { width, set: staff });
    await ADMIN_EDIT(page, 'M1').click();
    const form = page.locator('#editor');
    await expect(form.getByLabel('Price', { exact: true })).toBeVisible();
    const elena = await signIn(fresh, 'elena');
    const m1 = (await (await staffFetch(fresh, '/api/staff/menu', { cookie: elena })).json()).dishes.find((d) => d.code === 'M1');
    const saved = await staffFetch(fresh, '/api/staff/menu/M1', { method: 'POST', cookie: elena, body: { version: m1.version, stockSeen: m1.stock, changes: { stock: '30', price: '4900' } } });
    expect(saved.status, 'Elena saves first').toBe(200);
    await form.getByLabel('Description', { exact: true }).fill('Rice, beans and chicken.');
    await form.getByRole('button', { name: 'Save' }).click();
    const conflict = form.locator('.msg[data-kind="warning"]');
    await expect(conflict).toContainText('Elena changed this dish at 11:30');
    await expectConflict(conflict, `dish changed at ${width}`, { changes: 2, next: form.locator('h2').first() });
    const formTop = await conflict.evaluate((m) => {
      const f = m.closest('form, dialog');
      return [...f.querySelectorAll('input, textarea, fieldset')].every((x) => x.getBoundingClientRect().top >= m.getBoundingClientRect().bottom);
    });
    expect(formTop, 'above every field').toBe(true);

    // Stock changed by orders: right under the stock field.
    await page.keyboard.press('Escape');
    await open(page, 'menu-admin', { width, set: staff });
    const row = page.locator('li.dish-row[data-code="S1"]');
    await row.getByLabel('Stock left', { exact: true }).fill('10');
    await placeTracked(fresh, [{ dishCode: 'S1', quantity: 1 }]);
    await row.getByRole('button', { name: 'Save' }).click();
    const note = row.locator('.stock-note');
    await expect(note).toContainText('were ordered since you opened this');
    await expectConflict(note, `stock changed at ${width}`, { changes: 1, next: row.locator('.stock-form') });
    expect((await box(note)).y, 'under the stock field').toBeGreaterThan((await box(row.locator('.stock-form'))).y);

    // Note already handled: next to the note (#4's note in the demo set).
    await page.route('**/api/staff/problems/*/handled', (route) =>
      route.fulfill({ status: 409, json: { reason: 'already_handled', handledBy: 'Elena', handledTime: { at: '2026-11-30T17:28:00.000Z', label: '11:28' } } }));
    await open(page, 'staff', { width });
    await page.locator('#problems').click();
    const noteRow = page.locator('#problems-list li.note-row').first();
    await noteRow.getByRole('button', { name: 'Mark handled' }).click();
    const taken = noteRow.locator('.msg[data-kind="warning"]');
    await expect(taken).toHaveText('Elena already handled this at 11:28');
    await expectConflict(taken, `note already handled at ${width}`, { changes: 1, next: noteRow.locator('.note-text') });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('FR-D5-09 Ready and Cancelled are the same labels on the board card, the opened order and the tracking page, and the reason the same quote', async ({ page }) => {
  for (const width of WIDTHS) {
    const { roles } = await open(page, 'staff', { width });
    await page.getByRole('button', { name: 'All', exact: true }).click();
    const looks = {};
    for (const [status, role] of [['Ready', 'ready'], ['Cancelled', 'cancelled']]) {
      const onCard = await look(page.locator(`article.order-card .status[data-status="${status}"]`));
      await openOrder(page, roles.orders[role]);
      const opened = await look(page.locator('#panel-status .status'));
      expect(opened, `${status} opened order at ${width}`).toEqual(onCard);
      if (status === 'Cancelled') looks.reason = await look(page.locator('#panel blockquote.reason'));
      await page.getByRole('button', { name: 'Back to board' }).click();
      looks[status] = onCard;
    }
    for (const [status, role] of [['Ready', 'ready'], ['Cancelled', 'cancelled']]) {
      await open(page, 'tracking', { width, role });
      expect(shape(await look(page.locator('.status-lg'))), `${status} on tracking at ${width}`).toEqual(shape(looks[status]));
    }
    expect(await look(page.locator('blockquote.reason')), `the reason at ${width}`).toEqual(looks.reason);
  }
});

// How far the boxes under a new message moved, against the message's own height (with its margins
// and the gap it takes in a flex or grid parent).
const pageTop = (locator) => locator.first().evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
async function shiftAfter(page, watched, act, msg) {
  const before = await pageTop(watched);
  await act();
  await expect(msg).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const own = await msg.first().evaluate((m) => {
    const s = getComputedStyle(m);
    const p = getComputedStyle(m.parentElement);
    const gap = /flex|grid/.test(p.display) ? parseFloat(p.rowGap) || 0 : 0;
    return m.getBoundingClientRect().height + parseFloat(s.marginTop) + parseFloat(s.marginBottom) + gap;
  });
  return { moved: (await pageTop(watched)) - before, own };
}

test('FR-D5-10 a message moves what is under it by no more than its own height', async ({ page }) => {
  for (const width of WIDTHS) {
    const check = ({ moved, own }, what) => expect(moved, `${what} at ${width}: moved ${moved} for a ${own} px message`).toBeLessThanOrEqual(Math.ceil(own) + 1);

    const server = await freshServer();
    await open(page, 'menu-admin', { width, set: { server, roles: { staff: { user: 'luis' } } } });
    const row = page.locator('li.dish-row[data-code="M4"]');
    await row.getByLabel('Stock left', { exact: true }).fill('14');
    check(await shiftAfter(page, page.locator('li.dish-row[data-code="M4"] + li.dish-row'),
      () => row.getByRole('button', { name: 'Save' }).click(), row.locator('.msg', { hasText: 'Saved' })), 'Saved');

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await menuConfirmation(page, width);
    check(await shiftAfter(page, page.locator('#cart .pay'),
      () => page.getByRole('button', { name: 'Copy link' }).click(), page.locator('#cart .copy-result')), 'Link copied');

    await open(page, 'tracking', { width, set: await noteOrder(), role: 'note' });
    await page.getByLabel('What went wrong?').fill('The drink was missing.');
    check(await shiftAfter(page, page.locator('#fresh'),
      () => page.getByRole('button', { name: 'Send' }).click(), page.locator('.msg', { hasText: 'Sent. The restaurant will look at it.' })), 'Sent');

    const { roles } = await open(page, 'staff', { width });
    await page.route('**/api/staff/orders/*/status', (route) => route.fulfill({ status: 422, json: { reason: 'not_allowed', next: 'Preparing' } }));
    await openOrder(page, roles.orders.received);
    check(await shiftAfter(page, page.locator('#panel-moves'),
      () => page.locator('#panel-moves .move[data-to="Preparing"]').click(), page.locator('#panel-message')), 'a refusal');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

// --- D6: calm motion and forced colors ---

// Records every animation that starts in the page from now on, then reads them back after ms.
async function startRecording(page) {
  await page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    window.__anims = [];
    const tick = () => {
      for (const a of document.getAnimations()) if (!window.__anims.includes(a)) window.__anims.push(a);
      window.__raf = requestAnimationFrame(tick);
    };
    tick();
  });
}
async function recorded(page, ms) {
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    return window.__anims.map((a) => {
      const t = a.effect?.getTiming() ?? {};
      const el = a.effect?.target;
      const name = el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')}${a.effect.pseudoElement ?? ''}` : '?';
      return { name, kind: a.constructor.name, property: a.transitionProperty ?? a.animationName, duration: Number(t.duration), iterations: t.iterations, status: !!el?.matches?.('.status') };
    });
  });
}
// Lets what a load or a click started finish, so a recording starts from rest.
const settle = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

// The five motions of FR-D6-01, each as [name, setup, act]: setup opens the page, act starts the motion.
function motions(width) {
  return [
    ['the phone cart opens', async (page) => {
      await open(page, 'menu', { width: 390 });
      await page.locator('article.dish button.add').first().click();
    }, (page) => page.getByRole('button', { name: 'View cart' }).click()],
    ['an order panel opens', async (page) => open(page, 'staff', { width }),
      (page) => page.locator('.open-order').first().click()],
    ['a menu admin panel opens', async (page) => open(page, 'menu-admin', { width }),
      (page) => page.locator('[data-action="edit"]').first().click()],
    ['a message appears', async (page) => {
      await open(page, 'menu', { width });
      await page.route('**/api/orders', (route) => route.fulfill({ json: confirmation }));
      await page.locator('article.dish button.add').first().click();
      if (width < 960) await page.getByRole('button', { name: 'View cart' }).click();
    }, (page) => page.locator('#place-order').click()],
    ['a button is held down', async (page) => open(page, 'menu', { width }), async (page) => {
      await page.locator('article.dish button.add').first().hover();
      await settle(page);
      await startRecording(page); // from the press, not the hover
      await page.mouse.down();
    }],
  ];
}

test('FR-D6-01 nothing moves at rest or on hover, on any page', async ({ page }) => {
  for (const width of WIDTHS) {
    for (const name of PAGES) {
      await open(page, name, { width });
      await settle(page);
      await startRecording(page);
      const rest = await recorded(page, 2500); // spans a 2-second check on the polling pages
      expect(rest, `${name} at ${width}: at rest`).toEqual([]);
      await startRecording(page);
      const control = page.locator('main .btn:visible, main .filter:visible');
      await ((await control.count()) ? control.first() : page.locator('a.brand')).hover();
      expect(await recorded(page, 400), `${name} at ${width}: on hover`).toEqual([]);
      await page.mouse.move(0, 0);
    }
  }
});

test('FR-D6-01 FR-D6-02 the phone cart, the panels, a message and a press move once, for 200 ms or less', async ({ page }) => {
  for (const width of WIDTHS) {
    for (const [what, setup, act] of motions(width)) {
      if (what === 'the phone cart opens' && width !== 390) continue;
      await setup(page);
      await settle(page);
      await startRecording(page);
      await act(page);
      const anims = await recorded(page, 400);
      await page.mouse.up();
      expect(anims.length, `${what} at ${width}: it moves`).toBeGreaterThan(0);
      for (const a of anims) {
        expect(a.duration, `${what} at ${width}: ${a.name} ${a.property}`).toBeLessThanOrEqual(200);
        expect(a.iterations, `${what} at ${width}: ${a.name} ${a.property} runs once`).toBe(1);
      }
    }
  }
});

test('FR-D6-01 a dish photo that arrives late starts no animation', async ({ page }) => {
  let release;
  const held = new Promise((done) => { release = done; });
  await page.route('**/photos/*', async (route) => {
    await held;
    await route.continue();
  });
  await open(page, 'menu', { set: 'photo' });
  const img = page.locator('article.dish[data-code="M1"] .dish-photo img');
  await expect(img).toHaveCount(1);
  expect(await img.evaluate((i) => i.complete && i.naturalWidth), 'the photo is held').toBeFalsy();
  await settle(page);
  await startRecording(page);
  release();
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect(await recorded(page, 400), 'when the photo arrives').toEqual([]);
  await page.unroute('**/photos/*');
});

test('FR-D6-01 a status label fades only when the status really changes, on the board and the tracking page', async ({ page }) => {
  const server = await freshServer();
  const { number, token } = await placeTracked(server);
  const cookie = await signIn(server, 'luis');
  const set = { server, roles: { staff: { user: 'luis' }, tracking: { mine: token } } };
  const fades = (anims) => anims.filter((a) => a.status);
  let step = 0;
  for (const [name, opts] of [['staff', {}], ['tracking', { role: 'mine' }]]) {
    await open(page, name, { set, ...opts });
    await settle(page);
    await startRecording(page);
    expect(fades(await recorded(page, 2500)), `${name}: a check with the same status`).toEqual([]);
    await startRecording(page);
    await moveOrder(server, cookie, number, ['Preparing', 'Ready'][step++]);
    const after = fades(await recorded(page, 3000));
    expect(after.length, `${name}: one fade for the new status (${after.map((a) => a.name).join(', ')})`).toBe(1);
    expect(after[0].duration).toBeLessThanOrEqual(200);
    await startRecording(page);
    expect(fades(await recorded(page, 2500)), `${name}: the next check, same status`).toEqual([]);
  }
});

// Every computed transition and animation duration in the page.
const durations = (page) => page.evaluate(() => {
  const out = new Set();
  for (const e of document.querySelectorAll('*')) {
    for (const ps of [null, '::before', '::after']) {
      const s = getComputedStyle(e, ps);
      for (const d of `${s.transitionDuration},${s.animationDuration}`.split(',')) out.add(d.trim());
    }
  }
  return [...out];
});

test('FR-D6-03 SC-005 with reduced motion nothing moves, also when it is turned on with the page open', async ({ page }) => {
  for (const when of ['before load', 'with the page open']) {
    for (const width of WIDTHS) {
      for (const [what, setup, act] of motions(width)) {
        if (what === 'the phone cart opens' && width !== 390) continue;
        await page.emulateMedia({ reducedMotion: when === 'before load' ? 'reduce' : 'no-preference' });
        await setup(page);
        if (when !== 'before load') await page.emulateMedia({ reducedMotion: 'reduce' });
        await settle(page);
        await startRecording(page);
        await act(page);
        const anims = await recorded(page, 400);
        await page.mouse.up();
        expect(anims, `${what} at ${width}, reduced motion ${when}`).toEqual([]);
        expect((await durations(page)).filter((d) => d !== '0s' && d !== 'auto'), `${what} at ${width}, reduced motion ${when}: durations`).toEqual([]);
      }
    }
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('FR-D6-05 the focus ring, the field borders and the icons use the colors the contrast check covers', async ({ page }) => {
  await open(page, 'menu');
  const field = page.locator('#search');
  expect(await css(field, 'border-top-color'), 'field border').toBe(await tokenColor(page, '--color-border'));
  await field.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await css(field, 'outline-color'), 'focus ring').toBe(await tokenColor(page, '--color-focus'));
  expect(await css(page.locator('.nuts'), 'background-color', '::before'), 'nuts icon').toBe(await tokenColor(page, '--color-warning'));
  for (const kind of ['info', 'success', 'warning', 'error']) {
    await page.evaluate((k) => {
      const m = document.createElement('div');
      m.className = 'msg';
      m.dataset.kind = k;
      m.id = `x-${k}`;
      m.textContent = k;
      document.querySelector('main').prepend(m);
    }, kind);
    expect(await css(page.locator(`#x-${kind}`), 'background-color', '::before'), `${kind} icon`).toBe(await tokenColor(page, `--color-${kind}`));
  }
  await open(page, 'staff');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  for (const st of STATUSES) {
    const l = page.locator(`article.order-card .status[data-status="${st}"]`);
    expect((await look(l))['::before background-color'], `${st} icon`).toBe(await tokenColor(page, `--status-${st.toLowerCase()}`));
  }
  await open(page, 'tracking', { role: 'preparing' });
  const ICON = { done: '--color-primary', current: '--color-highlight', todo: '--color-muted' };
  for (const [state, token] of Object.entries(ICON)) {
    expect(await css(page.locator(`ol.steps li[data-step="${state}"]`), 'background-color', '::before'), `${state} step icon`).toBe(await tokenColor(page, token));
  }
});

// A system color as getComputedStyle writes it in the current mode.
const systemColor = (page, name) => page.evaluate((n) => {
  const d = document.createElement('div');
  d.style.color = n;
  document.body.append(d);
  const c = getComputedStyle(d).color;
  d.remove();
  return c;
}, name);
const hasBorder = (locator) => locator.first().evaluate((e) => {
  const s = getComputedStyle(e);
  return ['Top', 'Right', 'Bottom', 'Left'].some((side) => s[`border${side}Style`] !== 'none' && parseFloat(s[`border${side}Width`]) > 0);
});

test('FR-D6-06 in forced colors the labels, tags, warning, messages and focus ring stay visible', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const keepsBorder = async (part, l) => expect(await hasBorder(l), `${part} keeps a border`).toBe(true);
  const iconInText = async (where, l) => {
    expect(await css(l, 'forced-color-adjust', '::before'), `${where} icon`).toBe('none');
    expect(await css(l, 'background-color', '::before'), `${where} icon`).toBe(await systemColor(page, 'CanvasText'));
  };
  await open(page, 'staff');
  // Iteration 2: the green fill goes, so the header is the system's own background, and the
  // focused staff link's ring still shows.
  expect(await css(page.locator('header.site-header'), 'background-image'), 'the header fill').toBe('none');
  const board = nav(page).getByRole('link', { name: 'Board', exact: true });
  await board.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(board).toBeFocused();
  expect(await css(board, 'outline-style'), 'the staff link\'s focus ring').not.toBe('none');
  expect(parseFloat(await css(board, 'outline-width')), 'the staff link\'s focus ring').toBeGreaterThanOrEqual(2);
  expect(await css(board, 'outline-color'), 'the staff link\'s focus ring').toBe(await systemColor(page, 'Highlight'));
  await keepsBorder('status', page.locator('article.order-card .status'));
  await keepsBorder('problems badge', page.locator('#problems-badge'));
  await iconInText('status', page.locator('article.order-card .status'));

  await open(page, 'menu');
  await keepsBorder('tag', page.locator('article.dish .tag'));
  await keepsBorder('nuts', page.locator('article.dish .nuts'));
  await keepsBorder('dish-label', page.locator('article.dish .dish-label'));
  await keepsBorder('msg', page.locator('#open-status'));
  await iconInText('message', page.locator('#open-status'));
  await iconInText('nuts', page.locator('article.dish .nuts'));
  await page.locator('article.dish button.add').first().click();
  await keepsBorder('cart badge', page.locator('#cart-count'));
  await page.locator('#filters .filter').first().click();
  const picked = page.locator('#filters .filter[aria-pressed="true"]');
  await iconInText('picked filter', picked);
  expect(await css(picked, 'border-top-color'), 'the picked filter').toBe(await systemColor(page, 'Highlight'));
  await page.locator('#search').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await css(page.locator('#search'), 'outline-style'), 'the focus ring').not.toBe('none');
  expect(parseFloat(await css(page.locator('#search'), 'outline-width')), 'the focus ring').toBeGreaterThanOrEqual(2);
  await page.emulateMedia({ forcedColors: 'none' });
});

