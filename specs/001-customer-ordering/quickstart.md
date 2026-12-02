# Quickstart: Customer Ordering

These steps show the feature working end to end. The API shapes are in
[contracts/ordering-api.md](contracts/ordering-api.md), and the data and seed menu are in
[data-model.md](data-model.md).

## Prerequisites

- Node 24 (`node --version` shows v24.x).
- For the browser checks only: `npm install` (devDependencies `@playwright/test` and `axe-core`), then `npx playwright install chromium` once. `npm test` doesn't need either.

## 1. Setup and the offline test suite

```sh
npm run setup          # creates data/mesa.sqlite, adds the restaurant and 12 dishes if missing
npm run setup          # run again: changes nothing (never overwrites)
npm test               # node --test test/*.test.js, offline, temp DATA_DIR per file
```

Expected: every test passes. Each requirement's test is named after its ID (`FR-A3-05 …`); the
other checks (API contract, privacy, no dependencies, setup) are named after what they check.
This includes SC-003 (100 mixed submissions, one order per accepted id) and SC-001 locally.

## 2. Start the demo server with a fake clock

`2026-11-30T16:00:00Z` is Monday 10:00 in Costa Rica, right at opening.

```sh
TEST_NOW=2026-11-30T16:00:00Z npm start 2>&1 | tee /tmp/mesa.log      # listens on 0.0.0.0:3000
```

No `TEST_ORDER_LIMIT` is set, so the real order limit of 5 per connection in 15 minutes applies.

| Check | Command | Expected |
|---|---|---|
| Menu, open | `curl -s localhost:3000/api/menu` | `open: true`, `closesAt: "21:00"`, 12 dishes, M3 `soldOut: true`, S1 `stock: 3`, D1 `containsNuts: true` |
| Place order | `curl -s -X POST localhost:3000/api/orders -H 'content-type: application/json' -d @order.json` where `order.json` has a fresh `submissionId` and M1×1, S2×1, D2×2, each line with the `price`, `name`, `containsNuts` and `tags` from the menu (the request in [contracts/ordering-api.md](contracts/ordering-api.md); a line without them gives `422 bad_items`) | `200`, `status: "Received"`, `total: 7900`, `trackingLink: "/track/<22 chars>"` |
| Resend | the same command again | `200`, same `number` and `trackingLink` |
| Stale price | a new `submissionId` with M1 `"price": 4000` | `422`, `reason: "menu_changed"`, a `price` change from 4000 to 4500 |
| Too many | a new `submissionId` with S1 `"quantity": 4` | `422`, a `stock` change with `to: 3` |
| Headers | `curl -sI localhost:3000/api/menu` | `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, the CSP |
| Too many orders | The Place order command with a new `submissionId` each time, until 6 orders have been sent since the server started (Place order above is the 1st; the refused Stale price and Too many don't count) | orders 1 to 5 `200`; the 6th `429 {"reason":"too_many_orders"}` with no other field |
| Retry at the limit | Resend the 1st `order.json` | `200`, the same `number`: a retry is never refused |
| No address kept | `grep -c -a -e 127.0.0.1 -e ::1 data/mesa.sqlite* /tmp/mesa.log` | `0` for every file: the address is in no database file and no log line |
| Order limit after a restart | Stop the server, start it with the same command, and send a new `submissionId` | `200`: the count was in memory only |

Stop the server, then start it again with `TEST_NOW=2026-12-01T03:00:00Z` (Monday 21:00, exactly
at closing):

| Check | Expected |
|---|---|
| `GET /api/menu` | `open: false`, `nextOpening: { day: "tomorrow", time: "10:00" }` |
| Resend the first `order.json` | `200`, the same order. The data survived the restart, and the retry works after closing. |
| A new `submissionId` | `422`, `reason: "closed"`, with `nextOpening` |

## 3. The menu page in a browser

Open `http://localhost:3000/` at 1280 px wide, then at 390 px.

- Search "chicken": Chicken casado and Cordon bleu show. Search "PINA": Piña natural shows.
- Pick vegan and gluten free: only dishes with both tags show, and the count is announced.
- Fish casado shows "Sold out" with Add off and its reason. Beef empanada shows "Only 3 left". Horchata shows "Contains nuts".
- Add M1, S2 and D2×2: total ₡7,900. Type `1.5` in a quantity: the previous value stays, with "Enter a whole number from 1 to 99".
- Place order: the confirmation, with the number, Received, the link, Copy link, the tip and "Pay at pickup". Reload: the "Last order kept" card shows, with Dismiss.
- At 390 px: the bottom bar shows the item count and total, and View cart opens a full-screen cart. Focus can't reach the menu behind it, and Escape or Close returns focus to the bar.
- **Photos on the menu.** In menu admin (`/staff/menu`), add a photo to Chicken casado and save. Reload `/`: its card shows the photo above the name, and VoiceOver reads it as "Chicken casado, image". A dish with no photo, such as Iced tea, shows the plate placeholder in the same frame, and VoiceOver skips it.

**Keyboard pass (recorded for the done gate):** do all of the above with Tab, Shift+Tab, Enter,
Space and Escape only. Check that focus is always visible and never stuck, and write the date and
result in the feature's story status.

## 4. Automated browser checks

```sh
npm run test:browser   # playwright test (reads test/browser/ only)
```

Expected: every menu Screen State at 1280 and 390 px, with the demo set and the long-text set,
passes 005's `checkState` (axe-core, sideways scroll, cut-off text, target size, focus, 200% text,
requests), and the live-region texts are checked. With the demo set a screenshot of each state is
written to `test/browser/screenshots/menu/` (git-ignored) for Ian's review against the 005 visual
checklist.
Menu Open at 1280 and 390 is compared with its committed reference image, and the run fails if it
differs beyond the tolerance. After Ian approves a changed screenshot, replace the reference with
`npx playwright test --update-snapshots` (005 FR-D6-09).

## 5. Railway

1. Create one service from the repo. `railway.json` sets the start command to `npm run setup && npm start`.
2. Add a volume mounted at `/data`, and set `DATA_DIR=/data`. Don't set `TEST_NOW`.
3. Deploy, then open the public HTTPS URL: the menu loads, and Copy link works (`navigator.clipboard` has HTTPS).
4. Optional speed evidence: `BASE_URL=https://<app>.up.railway.app node --test test/sc-load.test.js`.
5. Order limit (FR-A3-31, research R24): send 5 orders from one computer with a new `submissionId` each, each with a different fake `-H 'X-Real-IP: 192.0.2.{i}'` and a different fake `-H 'X-Forwarded-For: 198.51.100.{i}'`. All 5 get `200`. The 6th, with another fake of each, must give `429 {"reason":"too_many_orders"}`, and so must a 7th with no header of ours. If either gives `200`, Railway lets the customer's `X-Real-IP` through, and R24 has to change before the hand-in. Your own address can't order for 15 minutes afterwards.
