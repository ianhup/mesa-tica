// The states registry against the spec (FR-D5-01), and the screenshot review record (FR-D6-07,
// FR-D6-09, SC-007). ../specs/005-design-system/data-model.md "States registry", "Review record".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from './helpers.js';
import { STATES } from './browser/states.js';

const SPEC = path.join(ROOT, 'specs', '005-design-system', 'spec.md');
const PAGE_BY_PATH = { '/': 'menu', '/track/{token}': 'tracking', '/staff': 'staff', '/staff/menu': 'menu-admin' };
const KEY_STATES = ['menu Open', 'tracking Received', 'tracking Ready', 'tracking Cancelled', 'staff Board', 'staff Ready', 'staff Cancelled', 'menu-admin List'];

// The rows of the four tables under "### Screen States (all four pages)", as { page, state }.
function specStates() {
  const text = fs.readFileSync(SPEC, 'utf8');
  const section = text.split('### Screen States (all four pages)')[1].split(/\n### /)[0];
  const rows = [];
  let page = null;
  for (const line of section.split('\n')) {
    const heading = line.match(/^\*\*[^`]*`([^`]+)`\*\*/);
    if (heading) {
      page = PAGE_BY_PATH[heading[1]];
      assert.ok(page, `unknown page heading ${line}`);
      continue;
    }
    const cells = line.match(/^\|(.*)\|$/)?.[1].split('|').map((c) => c.trim());
    if (!cells || cells[0] === 'State' || /^-+$/.test(cells[0])) continue;
    rows.push({ page, state: cells[0] });
  }
  return rows;
}

test('FR-D5-01 the states registry matches the spec', () => {
  const spec = specStates();
  assert.equal(spec.length, 85, 'the spec lists 85 states');
  assert.deepStrictEqual(STATES.map(({ page, state }) => ({ page, state })), spec);
  assert.deepStrictEqual(STATES.filter((s) => s.key).map((s) => `${s.page} ${s.state}`), KEY_STATES);
  assert.ok(STATES.every((s) => typeof s.key === 'boolean'));
});

// --- The review record (FR-D6-07, FR-D6-09, SC-007) ---

const REVIEW = path.join(ROOT, 'specs', '005-design-system', 'screenshot-review.md');
const COLUMNS = ['Page', 'State', 'Width', 'Date', 'Reviewer', 'Scroll', 'Text', 'Parts', 'Contrast', 'Result', 'Image'];
const slug = (state) => state.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SNAPSHOTS = { menu: 'menu-page.test.js-snapshots', tracking: 'tracking-page.test.js-snapshots', staff: 'staff-page.test.js-snapshots', 'menu-admin': 'menu-admin-page.test.js-snapshots' };

// The table's rows as objects keyed by COLUMNS.
function reviewRows() {
  const lines = fs.readFileSync(REVIEW, 'utf8').split('\n').filter((l) => l.startsWith('|'));
  const head = lines[0].slice(1, -1).split('|').map((c) => c.trim());
  assert.deepStrictEqual(head, COLUMNS, 'the review table has the data-model.md columns');
  return lines.slice(2).map((l) => {
    const cells = l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    return Object.fromEntries(COLUMNS.map((c, i) => [c, cells[i] ?? '']));
  });
}

test('FR-D6-07 SC-007 one reviewed screenshot row per state and width, every checklist item passed', () => {
  const rows = reviewRows().filter((r) => r.Result !== 'approved');
  const problems = [];
  for (const { page, state } of STATES) {
    for (const width of ['1280', '390']) {
      const mine = rows.filter((r) => r.Page === page && r.State === state && r.Width === width);
      if (mine.length !== 1) {
        problems.push(`${page} "${state}" at ${width}: ${mine.length} rows`);
        continue;
      }
      const r = mine[0];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.Date)) problems.push(`${page} "${state}" at ${width}: date "${r.Date}"`);
      if (r.Reviewer !== 'Ian') problems.push(`${page} "${state}" at ${width}: reviewer "${r.Reviewer}"`);
      for (const item of ['Scroll', 'Text', 'Parts', 'Contrast', 'Result']) {
        if (r[item] !== 'pass') problems.push(`${page} "${state}" at ${width}: ${item} "${r[item]}"`);
      }
    }
  }
  const known = new Set(STATES.flatMap(({ page, state }) => ['1280', '390'].map((w) => `${page}|${state}|${w}`)));
  for (const r of rows) if (!known.has(`${r.Page}|${r.State}|${r.Width}`)) problems.push(`row for no state: ${r.Page} "${r.State}" at ${r.Width}`);
  assert.equal(STATES.length * 2, 170);
  assert.deepStrictEqual(problems, [], `${problems.length} of 170 screenshots not reviewed and passed`);
});

test('FR-D6-09 snapshots are never updated on their own, and every reference image has an approved row with its SHA-256', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'playwright.config.js'), 'utf8'), /updateSnapshots:\s*'none'/);
  const approved = reviewRows().filter((r) => r.Result === 'approved');
  const problems = [];
  let images = 0;
  for (const [page, folder] of Object.entries(SNAPSHOTS)) {
    const dir = path.join(ROOT, 'test', 'browser', folder);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.png'))) {
      images++;
      const m = file.match(/^(.+)-(1280|390)-chromium-[a-z]+\.png$/);
      const state = m && STATES.find((s) => s.page === page && slug(s.state) === m[1]);
      if (!state?.key) {
        problems.push(`${folder}/${file} is not a key state's reference image`);
        continue;
      }
      const hash = createHash('sha256').update(fs.readFileSync(path.join(dir, file))).digest('hex');
      const row = approved.find((r) => r.Page === page && r.State === state.state && r.Width === m[2] && r.Image === hash);
      if (!row) problems.push(`${folder}/${file} (${hash.slice(0, 12)}…) has no approved row`);
    }
  }
  assert.ok(images > 0, 'there are reference images');
  assert.deepStrictEqual(problems, []);
});
