# Contract: Browser Checks

The helpers in `test/browser/` that the four page tests and `design.test.js` share. They run
under `playwright test` only. `states.js` is also imported by `node --test`.

## `states.js`

```js
export const STATES = [
  { page: 'menu', state: 'Loading', key: false },
  // … 85 entries, in the order of the spec's Screen States tables
];
export const WIDTHS = [1280, 390];
export const MOMENT = '2026-11-30T17:30:00Z';         // open, Monday 11:30 Costa Rica
export const CLOSED_MOMENT = '2026-12-01T03:30:00Z';  // closed, opens tomorrow 10:00
```

## `data-sets.js`

```js
export async function demoSet(server)     // → roles, after setup and the five demo orders
export async function longTextSet(server) // → roles, after setup and the long-text dishes and orders
// roles: { dishes: { plain, soldOut, lowStock, nuts, seasonal }, orders: { received, preparing,
//          ready, collected, cancelled }, cart: [{ dishCode, quantity }], staff: { user, password } }
```

`server` is what `test/helpers.js` returns (`baseUrl`, `dataDir`, `clock`). Both functions use the
real routes; `longTextSet` also sets the next order number in the temporary database. What each
set holds is in [../data-model.md](../data-model.md#demo-set).

## How a page test uses them

```js
for (const set of ['demo', 'long']) test.describe(set, () => {
  // beforeAll: start a server with the frozen clock at MOMENT, then demoSet or longTextSet
  for (const { state } of STATES.filter(s => s.page === 'menu'))
    for (const width of WIDTHS)
      test(`${state} at ${width}`, async ({ page }) => {
        await page.clock.setFixedTime(new Date(MOMENT));
        await page.setViewportSize({ width, height: 900 });
        await reach[state](page, roles);       // the page test's own setup for that state
        await checkState(page, { page: 'menu', state, width, set });
      });
});
```

Each page test fails in `afterAll` if a state of its page in `STATES` was never checked. The
states that need a dish photo (menu Dish with photo, menu admin Photo to Photo refused) reach it on
a server of their own (001 T300, 004 T283, T284), so no other state's screenshot shows a photo.

## `checkState(page, { page, state, width, set })`

Throws with the state, width and set in the message at the first failure. In order (001 T019
writes checks 1 to 12; 005 T260 adds check 13):

| # | Check | Requirement |
|---|---|---|
| 1 | axe-core, read from `node_modules/axe-core/axe.min.js` and run in the page with `page.evaluate` once per page (the page's CSP blocks an added `<script>`), run with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`: 0 violations | FR-D6-10, SC-003 |
| 2 | `document.documentElement.scrollWidth <= innerWidth`, at this width, then after resizing in place to 1920 (from 1280) or to 320 and 768 (from 390); restored after | FR-D3-02, SC-002 |
| 3 | No cut-off text, at the same widths: no visible element whose `overflow-x` or `overflow-y` is `hidden` or `clip` has `scrollWidth > clientWidth + 1` or `scrollHeight > clientHeight + 1`; no element has `text-overflow: ellipsis` or a `line-clamp`; no text box reaches past the window's right edge | FR-D3-03, SC-002 |
| 4 | No overlap: the boxes of visible text (each line of each text node) and of visible `button`, `a`, `input`, `select`, `textarea` and `summary` don't intersect by more than 1 px both ways, except one inside the other (text inside a control counts as inside); when the page is taller than the window, a box inside a fixed or sticky element is skipped, since content scrolls under the cart bar even at the top (check 6 covers the end of the page and the focused control) | FR-D3-03 |
| 5 | At 390: every visible `button`, `a`, `input`, `select`, `textarea`, `summary` is at least 44 × 44; a checkbox or radio is measured by its `<label>`; an `a` inside a `<p>` is skipped | FR-D3-04, SC-004 |
| 6 | Tab through every control: none is covered by a fixed or sticky element it is not inside; after scrolling to the end, the last content box ends above the cart bar | FR-D3-11 |
| 7 | At most one visible `.btn-primary` inside each `.card`, `dialog`, `form`, `.cart` and status area | FR-D2-03 |
| 8 | No element has a `placeholder`; every `[disabled]` or `[aria-disabled="true"]` control has `aria-describedby` naming a visible, non-empty element | FR-D2-05, FR-D2-06 |
| 9 | With `Page.setFontSizes({ fontSizes: { standard: 32, fixed: 26 } })` through `page.context().newCDPSession(page)`: checks 2 and 3 again at this width, then sizes back to 16 and 13 | FR-D3-05 |
| 10 | The request guard set up when the page opened saw no request to another origin and no font (`resourceType() === 'font'`) | FR-D1-07, FR-D1-08, SC-006 |
| 11 | Demo set only: `page.screenshot({ path: 'test/browser/screenshots/<page>/<state>-<width>.png', fullPage: true, animations: 'disabled', mask })`, where `mask` holds the tracking link and its field when they show | FR-D6-07, FR-D6-11 |
| 12 | Demo set and a key state only: `expect(page).toHaveScreenshot(`<state>-<width>.png`, { fullPage: true, mask })` | FR-D6-08, SC-009 |
| 13 | No blank page: `main` is visible and has at least one visible text leaf or control; every visible `.msg` has a `data-kind` of `info`, `success`, `warning` or `error`, a non-empty text and a `::before` `mask-image`; every visible `.block` has a `data-kind` of `loading`, `empty` or `error` and a non-empty text; and each one's border and background are not the browser defaults (not `none` and not `rgba(0, 0, 0, 0)`) | FR-D5-02 |

File names use the state in lower case with spaces as `-`, for example `ready-tapped-390.png`.

## `design.test.js`

One demo-set server and one long-text server, plus (iteration 2) a demo-set server with a photo on M1. It sets up only the few states it needs itself,
because a Playwright test file can't import another test file, and checks what one page can't: the same part's computed
look on every page it shows on (FR-D2-01, SC-008), the header and band on all four pages, the
layouts in [layouts.md](layouts.md), the tracking page at 390 × 700, the confirm dialog's keys and
focus, motion with `page.emulateMedia({ reducedMotion })` and `document.getAnimations()`, forced
colors with `page.emulateMedia({ forcedColors: 'active' })`, the dish photo frame on that third
server, whose M1 photo is saved through the menu admin route (FR-D2-23, FR-D3-21, SC-010), and a grayscale screenshot of the
five status labels for Ian's review. Its test names carry the IDs in the plan's Test Plan.

## `playwright.config.js` (from 001, values kept)

`testDir: 'test/browser'`, Chromium only, `updateSnapshots: 'none'`,
`expect.toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' }`.
