# Quickstart: Design

These steps show the design working end to end on the four pages. The values and parts are in
[contracts/tokens-and-parts.md](contracts/tokens-and-parts.md), the layouts in
[contracts/layouts.md](contracts/layouts.md), and the checks in
[contracts/browser-checks.md](contracts/browser-checks.md).

## Prerequisites

- Node 24, and the 001 to 004 features in place (the four pages and their routes).
- For the browser checks: `npm install` and `npx playwright install chromium` once, as in 001.

## 1. Offline checks

```sh
npm test    # includes d1-tokens.test.js and d6-screenshots.test.js
```

Expected: `d1-tokens` passes: no raw color, length or font outside `tokens.css`, 6 text sizes,
8 spacing steps, no font file, no URL to another site, colorless SVG files, every contrast pair
at its minimum. `d6-screenshots` checks the registry against the spec's 85 states and fails until
`screenshot-review.md` has a passing row for every state and width. That failure is expected until
step 4 is done.

To see the raw-value check work, add `color: #fff;` to `public/css/menu.css`: the test names the
file and line. Take it out again.

## 2. Look at the pages

```sh
LUIS_PASSWORD=luis-demo-pass ELENA_PASSWORD=elena-demo-pass npm run setup
TEST_NOW=2026-11-30T17:30:00Z npm start
```

Open `/`, place an order, open its tracking link, then `/staff` and `/staff/menu`, each at 1280 px
and at 390 px wide (the browser's device toolbar):

- Every page has the cream background, the Mesa Tica header filled with deep green with the name
  in light text, and the painted band under it on the cream across the full width. A screen reader
  does not read the band.
- Every dish card starts with its photo, or the placeholder, in a frame of the same size, then the
  name and price, big and bold. Cards are well apart and the names in a row line up.
- At 1280 the cart sits beside the dishes and stays in view while they scroll. At 390 the bar at
  the bottom shows the items and total; View cart opens the cart full screen, the menu behind can't
  be reached, and closing returns focus to the bar.
- The order's "Received" label looks the same on the board, in the opened order and on the
  tracking page. "vegan" and "Contains nuts" look the same on the menu and on menu admin.
- At 390 the board's columns stack Received, Preparing, Ready; menu admin shows cards.
- Turn on reduced motion in the system settings with a page open: the next message or status
  change shows at once.

## 3. Browser checks

```sh
npm run test:browser
```

Expected: every state of the four pages passes `checkState` at 1280 and 390 with the demo set and
the long-text set (340 runs), and `design.test.js` passes. A review screenshot of every state is in
`test/browser/screenshots/<page>/`. The 16 reference images match within the tolerance. A changed
look in a key state fails the run with a diff image in `test-results/`.

## 4. Screenshot review (the done gate)

The reviewer opens each of the 170 screenshots and writes its row in
`specs/005-design-system/screenshot-review.md`: no sideways scrolling, no cut-off or overlapping
text, shared parts used, contrast passed. Then `npm test` passes `d6-screenshots`.

To change a reference image: review the new screenshot, add an `approved` row for it, then run
`npx playwright test --update-snapshots` and commit the image with the row.

## 5. Keyboard pass

For each page at 1280 and 390, use Tab, Shift+Tab, Enter, Space and Escape only. Check that the
focus ring always shows, is never under the cart bar or a panel header, the confirm dialog keeps
focus inside, Escape picks Go back or Keep warning, and focus returns to the button that opened
it. Write the date and result in the feature's story status.
