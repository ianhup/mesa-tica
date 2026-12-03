// checkState and the request guard (005 contracts/browser-checks.md, checks 1 to 13). Each
// check's label starts with the requirement it checks, so a failure names it.
// 005 T260 adds check 13 (FR-D5-02).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { STATES } from './states.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AXE_PATH = path.resolve(HERE, '../../node_modules/axe-core/axe.min.js');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// Pages put this class on the tracking link and its read-only field, so screenshots mask the token.
export const MASK_SELECTOR = '.tracking-link';

const slug = (state) => state.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The request guard: call before the page opens. Check 10 reads what it saw.
const guards = new WeakMap();
export function guardRequests(page, baseUrls) {
  const origins = [baseUrls].flat().map((u) => new URL(u).origin);
  const bad = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    const local = origins.includes(url.origin) || url.protocol === 'data:' || url.protocol === 'blob:';
    if (!local) bad.push(`request to another origin: ${url.origin}`);
    if (req.resourceType() === 'font') bad.push(`font request: ${url.pathname}`);
  });
  // The CSP blocks an outside load before any request exists, so its report counts too.
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/.test(msg.text())) {
      bad.push(`blocked by the CSP: ${msg.text().slice(0, 160)}`);
    }
  });
  guards.set(page, bad);
}

// Runs in the page. Shared helpers for checks 3, 4, 5, 6.
function inPage() {
  const shown = (el) =>
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !el.closest('.vh') &&
    el.getBoundingClientRect().width > 1 &&
    el.getBoundingClientRect().height > 1;
  const name = (el) =>
    `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}> "${(el.textContent || '').trim().slice(0, 40)}"`;
  const textNodes = () => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.textContent.trim() && n.parentElement && shown(n.parentElement)) out.push(n);
    }
    return out;
  };
  const isFixed = (el) => ['fixed', 'sticky'].includes(getComputedStyle(el).position);
  const fixedAncestor = (el) => {
    for (let e = el; e; e = e.parentElement) if (isFixed(e)) return e;
    return null;
  };
  window.__checks = { shown, name, textNodes, isFixed, fixedAncestor };
}

async function noSideScroll(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (scrollWidth > innerWidth) throw new Error(`sideways scroll: scrollWidth ${scrollWidth} > ${innerWidth}`);
}

async function noCutOffText(page) {
  const bad = await page.evaluate(() => {
    const { shown, name, textNodes } = window.__checks;
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!shown(el)) continue;
      const cs = getComputedStyle(el);
      const clips = (v) => v === 'hidden' || v === 'clip';
      if ((clips(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
          (clips(cs.overflowY) && el.scrollHeight > el.clientHeight + 1)) out.push(`clipped ${name(el)}`);
      if (cs.textOverflow === 'ellipsis') out.push(`ellipsis on ${name(el)}`);
      const clamp = cs.webkitLineClamp || cs.lineClamp;
      if (clamp && clamp !== 'none') out.push(`line-clamp on ${name(el)}`);
    }
    for (const n of textNodes()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.right > window.innerWidth + 1) out.push(`text past the right edge: ${name(n.parentElement)}`);
      }
    }
    return out;
  });
  if (bad.length) throw new Error(`cut-off text: ${bad.slice(0, 5).join('; ')}`);
}

async function atWidths(page, width, fn) {
  const others = width === 1280 ? [1920] : [320, 768];
  const size = page.viewportSize();
  try {
    await fn(width);
    for (const w of others) {
      await page.setViewportSize({ width: w, height: size.height });
      await fn(w);
    }
  } finally {
    await page.setViewportSize(size);
  }
}

const CHECKS = [
  ['FR-D6-10 SC-003 axe-core finds 0 violations', async (page) => {
    if (!(await page.evaluate(() => typeof window.axe === 'object'))) {
      // Evaluated, not added as a <script>: the page's CSP rightly blocks inline scripts.
      await page.evaluate(`${fs.readFileSync(AXE_PATH, 'utf8')};void 0`);
    }
    const violations = await page.evaluate(
      (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }).then((r) =>
        r.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`)),
      AXE_TAGS,
    );
    if (violations.length) throw new Error(violations.join('; '));
  }],

  ['FR-D3-02 SC-002 no sideways scroll', (page, { width }) =>
    atWidths(page, width, async (w) => {
      try { await noSideScroll(page); } catch (e) { throw new Error(`at ${w}: ${e.message}`); }
    })],

  ['FR-D3-03 SC-002 no cut-off text', (page, { width }) =>
    atWidths(page, width, async (w) => {
      try { await noCutOffText(page); } catch (e) { throw new Error(`at ${w}: ${e.message}`); }
    })],

  ['FR-D3-03 no overlap', async (page) => {
    const bad = await page.evaluate(() => {
      const { shown, name, textNodes, fixedAncestor } = window.__checks;
      // Content scrolls under the fixed cart bar whenever the page is taller than the window,
      // also at scrollY 0; check 6 covers the end of the page and the focused control.
      const scrolled = document.documentElement.scrollHeight > window.innerHeight;
      const boxes = [];
      for (const n of textNodes()) {
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) boxes.push({ node: n, el: n.parentElement, r });
      }
      for (const el of document.querySelectorAll('button, a, input, select, textarea, summary')) {
        if (shown(el)) boxes.push({ node: el, el, r: el.getBoundingClientRect() });
      }
      const out = [];
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          if (a.node === b.node || a.node.contains(b.node) || b.node.contains(a.node)) continue;
          if (a.el.contains(b.node) || b.el.contains(a.node)) continue;
          if (scrolled && (fixedAncestor(a.el) || fixedAncestor(b.el))) continue;
          const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (x > 1 && y > 1) out.push(`${name(a.el)} overlaps ${name(b.el)}`);
        }
      }
      return out;
    });
    if (bad.length) throw new Error(bad.slice(0, 5).join('; '));
  }],

  ['FR-D3-04 SC-004 44 x 44 targets at 390', async (page, { width }) => {
    if (width !== 390) return;
    const bad = await page.evaluate(() => {
      const { shown, name } = window.__checks;
      const out = [];
      for (const el of document.querySelectorAll('button, a, input, select, textarea, summary')) {
        if (el.tagName === 'A' && el.closest('p')) continue;
        const box = el.matches('input[type="checkbox"], input[type="radio"]')
          ? el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`))
          : el;
        if (!box || !shown(box)) continue;
        const r = box.getBoundingClientRect();
        if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.push(`${name(box)} is ${Math.round(r.width)} x ${Math.round(r.height)}`);
      }
      return out;
    });
    if (bad.length) throw new Error(bad.join('; '));
  }],

  ['FR-D3-11 focus never covered', async (page) => {
    const before = await page.evaluate(() => {
      const el = document.activeElement;
      window.__checks.restore = el;
      return { x: window.scrollX, y: window.scrollY };
    });
    const count = await page.evaluate(() =>
      document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]').length);
    const bad = [];
    await page.evaluate(() => document.activeElement?.blur());
    for (let i = 0; i < count + 5; i++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => {
        const { name, isFixed } = window.__checks;
        const el = document.activeElement;
        if (!el || el === document.body) return { done: true };
        if (window.__checks.first === el) return { done: true };
        window.__checks.first ??= el;
        const box = el.getBoundingClientRect();
        for (const cover of document.querySelectorAll('body *')) {
          if (cover.contains(el) || !isFixed(cover) || !window.__checks.shown(cover)) continue;
          const c = cover.getBoundingClientRect();
          const x = Math.min(box.right, c.right) - Math.max(box.left, c.left);
          const y = Math.min(box.bottom, c.bottom) - Math.max(box.top, c.top);
          if (x > 1 && y > 1) return { bad: `${name(el)} is covered by ${name(cover)}` };
        }
        return {};
      });
      if (r.done) break;
      if (r.bad) bad.push(r.bad);
    }
    const end = await page.evaluate(() => {
      const { shown, name, isFixed } = window.__checks;
      window.scrollTo(0, document.documentElement.scrollHeight);
      const bars = [...document.querySelectorAll('body *')].filter(
        (e) => isFixed(e) && shown(e) && e.getBoundingClientRect().bottom >= window.innerHeight - 1);
      const main = document.querySelector('main');
      if (!bars.length || !main) return null;
      const top = Math.min(...bars.map((b) => b.getBoundingClientRect().top));
      let bottom = -Infinity, last = null;
      for (const el of main.querySelectorAll('*')) {
        if (!shown(el) || bars.some((b) => b.contains(el))) continue;
        const b = el.getBoundingClientRect().bottom;
        if (b > bottom) [bottom, last] = [b, el];
      }
      return bottom > top + 1 ? `the last content box ${name(last)} ends under the bar` : null;
    });
    if (end) bad.push(end);
    await page.evaluate(({ x, y }) => {
      const el = window.__checks.restore;
      delete window.__checks.first;
      if (el && el !== document.body) el.focus({ preventScroll: true });
      else document.activeElement?.blur();
      window.scrollTo(x, y);
    }, before);
    if (bad.length) throw new Error(bad.join('; '));
  }],

  ['FR-D2-03 at most one primary button per area', async (page) => {
    const bad = await page.evaluate(() => {
      const { shown, name } = window.__checks;
      return [...document.querySelectorAll('.card, dialog, form, .cart, [role="status"]')]
        .filter((area) => [...area.querySelectorAll('.btn-primary')].filter(shown).length > 1)
        .map(name);
    });
    if (bad.length) throw new Error(`more than one .btn-primary in ${bad.join('; ')}`);
  }],

  ['FR-D2-05 FR-D2-06 no placeholder; every off control says why', async (page) => {
    const bad = await page.evaluate(() => {
      const { shown, name } = window.__checks;
      const out = [...document.querySelectorAll('[placeholder]')].map((el) => `placeholder on ${name(el)}`);
      for (const el of document.querySelectorAll('[disabled], [aria-disabled="true"]')) {
        if (!shown(el)) continue;
        const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        const ok = ids.some((id) => {
          const d = document.getElementById(id);
          return d && d.textContent.trim() && d.checkVisibility();
        });
        if (!ok) out.push(`${name(el)} is off with no visible reason`);
      }
      return out;
    });
    if (bad.length) throw new Error(bad.join('; '));
  }],

  ['FR-D3-05 text at 200%', async (page) => {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await noSideScroll(page);
      await noCutOffText(page);
    } finally {
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
      await cdp.detach();
    }
  }],

  ['FR-D1-07 FR-D1-08 SC-006 no request to another site and no font', async (page) => {
    const bad = guards.get(page);
    if (!bad) throw new Error('guardRequests(page, baseUrls) was not called before the page opened');
    if (bad.length) throw new Error(bad.join('; '));
  }],

  ['FR-D6-07 FR-D6-11 screenshot for review, demo set and fixed clock', async (page, { pageName, state, width, set }) => {
    if (set !== 'demo') return;
    await page.screenshot({
      path: path.join(HERE, 'screenshots', pageName, `${slug(state)}-${width}.png`),
      fullPage: true,
      animations: 'disabled',
      mask: [page.locator(MASK_SELECTOR)],
    });
  }],

  ['FR-D6-08 SC-009 matches the reference image', async (page, { pageName, state, width, set }) => {
    const key = STATES.find((s) => s.page === pageName && s.state === state)?.key;
    if (set !== 'demo' || !key) return;
    await expect(page).toHaveScreenshot(`${slug(state)}-${width}.png`, {
      fullPage: true,
      mask: [page.locator(MASK_SELECTOR)],
    });
  }],

  ['FR-D5-02 no blank page and no unstyled message', async (page) => {
    const bad = await page.evaluate(() => {
      const { shown, name } = window.__checks;
      const out = [];
      // An open modal (the phone cart, a panel) is the page while it shows; main is hidden behind it.
      const modals = [...document.querySelectorAll('dialog:modal')];
      const roots = modals.length ? modals : [document.querySelector('main')].filter(Boolean);
      const filled = (root) => shown(root) && [...root.querySelectorAll('*')].some((e) => shown(e) &&
        (e.matches('button, a, input, select, textarea, summary') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())));
      if (!roots.some(filled)) out.push(`${modals.length ? 'the open dialog' : 'main'} is blank`);
      const styled = (e) => {
        const s = getComputedStyle(e);
        const border = ['Top', 'Right', 'Bottom', 'Left'].some((side) => s[`border${side}Style`] !== 'none' && parseFloat(s[`border${side}Width`]) > 0);
        return border && s.backgroundColor !== 'rgba(0, 0, 0, 0)';
      };
      for (const e of document.querySelectorAll('.msg')) {
        if (!shown(e)) continue;
        if (!['info', 'success', 'warning', 'error'].includes(e.dataset.kind)) out.push(`${name(e)} has no message kind`);
        if (!e.textContent.trim()) out.push(`${name(e)} is empty`);
        if (getComputedStyle(e, '::before').maskImage === 'none') out.push(`${name(e)} has no icon`);
        if (!styled(e)) out.push(`${name(e)} has the browser's default look`);
      }
      for (const e of document.querySelectorAll('.block')) {
        if (!shown(e)) continue;
        if (!['loading', 'empty', 'error'].includes(e.dataset.kind)) out.push(`${name(e)} has no block kind`);
        if (!e.textContent.trim()) out.push(`${name(e)} is empty`);
        if (!styled(e)) out.push(`${name(e)} has the browser's default look`);
      }
      return out;
    });
    if (bad.length) throw new Error(bad.join('; '));
  }],
];

export async function checkState(page, { page: pageName, state, width, set }) {
  await page.evaluate(inPage);
  const ctx = { pageName, state, width, set };
  for (const [i, [label, check]] of CHECKS.entries()) {
    try {
      await check(page, ctx);
    } catch (err) {
      // The long-text pass is FR-D6-12 itself, so its failures name it too.
      const run = set === 'long' ? 'long set, FR-D6-12' : `${set} set`;
      throw new Error(`${pageName} "${state}" at ${width} (${run}), check ${i + 1} ${label}: ${err.message}`);
    }
  }
}
