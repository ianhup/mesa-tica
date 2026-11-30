// Every menu state at 1280 and 390 through checkState (005 contracts/browser-checks.md,
// "How a page test uses them"). The long-text set joins when 004 adds POST /api/staff/menu.
import { test } from '@playwright/test';
import { makeDataDir, runSetup, startServer } from '../helpers.js';
import { STATES, WIDTHS, MOMENT, CLOSED_MOMENT } from './states.js';
import { checkState, guardRequests } from './checks.js';
import { demoSet } from './data-sets.js';

const MENU_STATES = STATES.filter((s) => s.page === 'menu');

let open; // server at MOMENT, with the demo set
let closed; // server at CLOSED_MOMENT, seed menu only
let roles;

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
});

test.afterAll(async () => {
  await Promise.all([open?.close(), closed?.close()]);
  // A state with no setup can never be checked. (Each failing state also fails its own test.)
  const missing = MENU_STATES.filter(({ state }) => !reach[state]).map(({ state }) => state);
  if (missing.length) throw new Error(`menu states never checked: ${missing.join(', ')}`);
});

// State name → async (page, { open, closed, roles }) that opens the menu page and brings it to
// that state. Each story phase (A1 to A5) adds its states.
const reach = {};

for (const { state } of MENU_STATES) {
  for (const width of WIDTHS) {
    test(`${state} at ${width}`, async ({ page }) => {
      guardRequests(page, [open.baseUrl, closed.baseUrl]);
      await page.clock.setFixedTime(new Date(MOMENT));
      await page.setViewportSize({ width, height: 900 });
      if (!reach[state]) throw new Error(`no setup yet for menu state "${state}"`);
      await reach[state](page, { open, closed, roles });
      await checkState(page, { page: 'menu', state, width, set: 'demo' });
    });
  }
}
