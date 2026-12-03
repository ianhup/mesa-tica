# Implementation Plan: Customer Ordering

**Branch**: `03-plan-ordering` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-customer-ordering/spec.md`

## Summary

Maya opens `/`, sees the in-season menu with open or closed status from the server clock in
America/Costa_Rica, searches and filters it, builds a cart kept in localStorage, and places a
pickup order with no account. The server takes `POST /api/orders` and, in one
`OrderStore.transaction`, looks up the `submissionId` first. If it finds an order, it returns that
order. Otherwise it validates the items against the current menu, hours and stock, and creates
the order, its lines and the stock decrease together. This feature is the first slice of the one
Mesa Tica app. It sets up the server, the SQLite file and its migrations, the setup script, the
page and asset serving, the security headers, the shared design values and the test harness.
Features 002 to 005 add to these and don't replace them.

**Iteration 2 (2026-12-01)** adds two things. **Photos**: each dish card shows the dish photo that
staff saved in menu admin (004 story M6 builds the photo table, `photo` in `/api/menu` and
`GET /photos/{id}`), with the dish name as its `alt`, or a designed placeholder when the dish has
none or its photo can't load. Photos load with `loading="lazy"` in a fixed 4:3 frame, so the name,
price and Add show first and nothing moves, and SC-001 is measured on the menu load with a photo on
every dish (research R20, R21). **Order limit**: `POST /api/orders` refuses a new order with
`429 {"reason":"too_many_orders"}` once 5 orders were accepted from the same network address in the
last 15 minutes. The check sits inside the order transaction, after `findBySubmission`, so a retry
is never refused or counted. The count is a `Map` in the server's memory (`OrderLimit`), never
written to the database or the log, and gone on restart (research R22 to R24).

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node 24 (`"engines": {"node": "24.x"}`; checked locally on v24.5.0).

**Primary Dependencies**: None at runtime. Only Node built-ins: `node:http`, `node:sqlite` (`DatabaseSync`), `node:crypto`, `node:fs`, `node:path`. Development only: `@playwright/test` and `axe-core` (see Complexity Tracking).

**Storage**: One SQLite file, `$DATA_DIR/mesa.sqlite` (`./data` locally, `/data` on a Railway volume). The cart and the last confirmation are kept in the browser's localStorage.

**Testing**: `node --test` with `node:assert` for everything except the browser. `npm test` runs offline with no browser and a temporary `DATA_DIR` per test file. `npm run test:browser` runs `playwright test` (the `@playwright/test` runner) with axe-core, and its `toHaveScreenshot` compares the reference images within a tolerance (005 FR-D6-08).

**Target Platform**: Linux container on Railway (UTC, HTTPS in front). Customers use current browsers on phones, tablets and computers.

**Project Type**: A web service with plain HTML, CSS and JS pages served by the same process. There is no build step.

**Performance Goals**: SC-001: 95% of menu loads within 2 s with 100 customers at once.

**Constraints**: the network address used by the order limit is never written to SQLite, an order or the log (FR-A3-33); zero runtime npm packages, no external services and nothing loaded from other sites (CSP `default-src 'self'`), no `await` inside a transaction, open or closed decided only by the server clock, fake clock for tests and the demo, WCAG 2.2 AA, desktop at 1280 px first and then 390 px.

**Scale/Scope**: one restaurant, 12 seed dishes, around 100 customers at once, 1 page (`/`) and 2 API routes for this feature. Up to 100 dish photos of at most 1 MB each (004). The order count holds at most 5 times for each address seen in the last 15 minutes.

No item is NEEDS CLARIFICATION. The choices left open are settled in [research.md](research.md).

## Constitution Check

*GATE: must pass before Phase 0 research, and is checked again after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| I. Tests first | Every FR and SC has a test named with its ID, written first and seen failing. Usability (SC-002) gets a written procedure with a pass mark before any code. | Pass | Pass. The test files are mapped in Test Plan below, the SC-002 procedure is planned (research R14), and the load and concurrency checks are scripts. Iteration 2: the photo and order limit tests (T300, T301, T303, T304) come before their code, and the 15-minute window is tested with the server's `clock.advance`, not by waiting. |
| II. Everyone can use it | WCAG 2.2 AA, keyboard only, screen reader, live regions, contrast, reduced motion, a keyboard pass recorded for `/`. | Pass | Pass. Native elements, a `<dialog>` for the phone cart (R10), one polite live region plus alerts for refusals, axe-core on every menu state at 1280 and 390, and the keyboard pass written in quickstart. Iteration 2: every photo's `alt` is the dish name; the placeholder is `aria-hidden`; the order limit refusal uses the same alert as the other refusals. |
| III. Customer privacy | No personal data, a 128-bit token from `node:crypto`, the token never logged, tracking headers, nothing from other sites. | Pass | Pass. The contract has no personal fields, the token is `randomBytes(16)`, the server never logs URLs or bodies, `Referrer-Policy: no-referrer` and CSP are sent on every response, `no-store` is sent on every API response, and the kept confirmation stays on the device (FR-A3-26). Iteration 2: the order limit keeps network addresses in a `Map` in memory only; the log line stays `method route-pattern status`, and a test searches the SQLite files and the server output for the addresses it used (R23). Photos come only from `/photos/{id}` on this server (CSP `img-src 'self' blob:`, from 004). |
| IV. Simple stack | Node 24 built-ins, zero runtime dependencies, dev tools only with a reason, no outside services. | Pass, with 2 dev tools listed below | Pass. `dependencies` stays empty, and a test checks that `src/` and `public/` import only `node:` specifiers or relative paths. Iteration 2 adds no dependency: lazy loading is the native `loading` attribute, and the order count is a `Map`. |
| V. A good look, desktop first | Shared CSS custom properties, 1280 then 390, every screen state designed, screenshots at both widths. | Pass | Pass. `public/css/tokens.css` holds the 005 starting values (R12), all 18 menu states are captured at both widths, and no raw color or size appears outside the tokens (checked). Iteration 2: 21 menu states (Dish with photo from 004, Dish without photo and Refused: too many orders from this feature); the placeholder is drawn with tokens and a new icon shape, and the menu Open reference images change, so they get new approved rows (R21). |

There are no unjustified violations.

## Class to module map

These are the names from `docs/project2/diagrams/03-class.mmd`, used exactly.

| Class | Kind | Module | Methods built here |
|---|---|---|---|
| `MenuPage` | page | `public/index.html` + `public/js/menu-page.js` | The DOM wiring for every page action: open menu, search, tags, add, quantity, remove, Place order, Copy link, Dismiss. It is the only module that touches `document`, `fetch` and `localStorage`. |
| `Cart` | localStorage | `public/js/cart.js`, a DOM-free ES module with the storage passed in | `add(dish)`, `setQuantity(dishCode, quantity)`, `remove(dishCode)`, `total()`, `getSubmission()`, `updatePrices(menu)`, `clear()`. `isLocked()`, `unlock()` (R18). |
| `OrderingController` | controller | `src/ordering/ordering-controller.js` | `getMenu()`, `openStatus(now)`, `placeOrder(submissionId, items, address)`, `validate(items, now)`. The clock `now()` and the `OrderLimit` are passed in. Iteration 2 adds the `address` argument (R22). |
| `OrderLimit` | in memory | `src/ordering/order-limit.js` | `allows(address, now)`, `record(address, now)`, `forget(address, now)`. A `Map` from address to the times of the orders accepted from it in the last 15 minutes (R22). New in iteration 2. |
| `RestaurantStore` | handler | `src/data/restaurant-store.js` | `readMenu()`, `readRestaurant()` |
| `OrderStore` | handler | `src/data/order-store.js` | `transaction(work)`, `findBySubmission(submissionId)`, `createOrder(submissionId, items)`. Features 002 and 003 add `listOrders`, `getOrder`, `saveStatus` and `findByToken` here. |
| `Dish` | entity | table `Dish` | Every diagram field, `containsNuts` included (R16) |
| `Order` | entity | table `"Order"` | Every diagram field, created in full now so later features don't need a column migration |
| `OrderLine` | entity | table `OrderLine` | `dishName`, `price`, `quantity`, plus the `orderNumber` link |

**Accepting an order is one transaction.** `placeOrder` calls `OrderStore.transaction(() => { findBySubmission → validate → createOrder })`. `transaction` runs `BEGIN IMMEDIATE`, then the work, then `COMMIT`, and runs `ROLLBACK` on any throw. It refuses work that returns a Promise, so nothing can `await` inside it. `createOrder` reads the current dish rows, writes the `Order` row and its `OrderLine` rows with names and prices from that moment, computes the total from those prices, and lowers each dish's stock with `UPDATE … SET stock = stock - ? WHERE code = ? AND stock >= ?`. If any of these steps fails, the whole order rolls back. A refusal returns before any write, so a refused submission leaves nothing behind (FR-A3-12).

**The order limit sits inside that transaction** (iteration 2). The work becomes
`findBySubmission → orderLimit.allows(address, now) → validate → createOrder → orderLimit.record(address, now)`.
A found submission returns before the limit, so a retry is never refused or counted (FR-A3-29). A
refusal, the limit's included, returns before `record`, so only accepted orders count (FR-A3-30).
`DatabaseSync` is synchronous and there is one process, so no other request can run between
`allows` and `record`: 20 different submissions at once from one address still make exactly 5
orders. If the `COMMIT` after `record` throws, `placeOrder` calls `orderLimit.forget(address, now)`,
so an order that rolled back isn't counted.

## Project Structure

### Documentation (this feature)

```text
specs/001-customer-ordering/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R19, and R20–R25 for iteration 2
├── data-model.md        # Phase 1: tables, client storage, seed data, rules
├── quickstart.md        # Phase 1: run and check end to end
├── contracts/
│   ├── ordering-api.md  # GET /api/menu, POST /api/orders, headers, reason codes
│   └── cart-module.md   # Cart public interface and lock rules
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
package.json              # type: module, engines node 24.x, scripts, devDependencies only
railway.json              # startCommand: npm run setup && npm start
playwright.config.js      # testDir test/browser, Chromium, screenshot tolerance, updateSnapshots 'none'
.gitignore                # data/, node_modules/, test/browser/screenshots/, test-results/, playwright-report/
src/
├── server.js             # node:http: routes, static whitelist, headers, clock from TEST_NOW, listen 0.0.0.0:$PORT;
│                         #   iteration 2: clientAddress(req) for orders too, 429 too_many_orders, TEST_ORDER_LIMIT under TEST_NOW only
├── db.js                 # open DatabaseSync, pragmas, migrations by PRAGMA user_version
├── data/
│   ├── restaurant-store.js   # RestaurantStore
│   └── order-store.js        # OrderStore
└── ordering/
    ├── ordering-controller.js  # OrderingController (A)
    └── order-limit.js          # OrderLimit: the in-memory order count (iteration 2)
scripts/
└── setup.js              # migrate, then add the restaurant and menu only if missing
public/
├── index.html            # MenuPage markup
├── img/icons/dish.svg    # iteration 2: the placeholder's icon shape, no color in it
├── css/
│   ├── tokens.css        # the shared design values (005 owns them after this feature)
│   ├── parts.css         # shared parts this page uses: button, field, card, message, tag, nuts warning, dish label, badge, status label
│   └── menu.css          # menu page layout, 1280 then 390; iteration 2: the photo frame and the placeholder
└── js/
    ├── format.js         # formatColones, shared by every page
    ├── menu-filter.js    # search and tag matching, pure
    ├── cart.js           # Cart, pure
    └── menu-page.js      # MenuPage, DOM; iteration 2: photo or placeholder on each card, the 429 refusal
test/
├── helpers.js            # temp DATA_DIR, setup, start the server on port 0 with a fixed clock
├── a1-menu.test.js
├── a2-cart.test.js
├── a3-place-order.test.js
├── a3-order-limit.test.js  # iteration 2
├── a4-search.test.js
├── a5-stock-season.test.js
├── privacy-stack.test.js
├── sc-load.test.js
└── browser/
    ├── menu-page.test.js # @playwright/test + axe-core: states, keyboard, live regions, widths, screenshots
    └── menu-page.test.js-snapshots/  # reference images, committed: menu Open at 1280 and 390 (FR-D6-08)
```

**Structure Decision**: one project with the server in `src/` and the pages in `public/`. The code is grouped by module the way `01-context.mmd` groups it: `src/ordering/` is module A, and 002 and 003 add `src/staff/` and `src/tracking/` next to it. The stores shared by every module live in `src/data/`. `public/js/cart.js`, `menu-filter.js` and `format.js` have no DOM, so `node --test` imports them directly. `test/browser/` is the only folder `playwright test` reads, and `npm test` never reads it.

## Test Plan (requirement → test file)

Each test name starts with its ID, for example `FR-A3-05 same submission twice at once makes one order`.

| File | Covers |
|---|---|
| `a1-menu.test.js` | FR-A1-01, -02 (`formatColones`), -03 and -05 (`soldOut`), -06 to -10 (`openStatus` at 09:59, 10:00, 20:59 and 21:00 Costa Rica time, next opening today, tomorrow and on another weekday) |
| `a2-cart.test.js` | FR-A2-01 to -07 (`0`, `-1`, `1.5`, `abc`, `100`, empty; check values ₡7,900, ₡8,900 and ₡6,500; reload through the same storage), FR-A3-03, -21, -24, FR-A5-02, add on an existing line |
| `a3-place-order.test.js` | FR-A3-04 to -17, -22, -23 (no route changes or cancels an order), -27, FR-A5-03, -04, -05 (two concurrent orders for the last stock), -08. SC-003 (100 mixed submissions), SC-006, SC-008, SC-009 |
| `a4-search.test.js` | FR-A4-01 to -07 ("chicken" finds the cordon bleu, case, accents, trim, every picked tag), -08, -09 (the DB CHECK refuses nut free together with containsNuts). SC-004, SC-005 |
| `a5-stock-season.test.js` | FR-A5-01, -06, -07 (shown on 30 Nov and gone on 1 Dec Costa Rica time), -10 ("Only {n} left" for 1 to 5 only). FR-A5-09 is tested by 002, which owns cancel. |
| `privacy-stack.test.js` | FR-A3-01, -02, -26, SC-007; constitution III and IV: no personal fields in the contract, the token never appears in server output, the headers, no non-`node:` imports, `dependencies` empty, no `http(s)://` URLs in `public/` |
| `sc-load.test.js` | SC-001 run locally (100 concurrent menu loads, p95 < 2 s). The same script runs against Railway with `BASE_URL`. |
| `browser/menu-page.test.js` | FR-A1-03 and -10, FR-A2-08, FR-A3-06, -18 to -20, -25, -26, FR-AX-01 to -03. Every Screen State from `test/browser/states.js` at 1280 and 390 px, with the demo set and the long-text set, goes through 005's `checkState`: axe finds 0 violations, no sideways scroll at 320 to 1920 px, no cut-off or overlapping text, 44 × 44 targets at 390, focus never covered, text at 200%, no request to another site; with the demo set a screenshot is saved for review (005 FR-D6-07, contracts/browser-checks.md). Menu Open at 1280 and 390 is also compared with its reference image by `toHaveScreenshot` (005 FR-D6-08, SC-009). |

### Iteration 2 tests

| File | Covers |
|---|---|
| `a3-order-limit.test.js` (new) | `OrderLimit` alone with explicit times: FR-A3-28 (5 allowed, the 6th not, a time counts until exactly 15 minutes after it), FR-A3-32 (an address whose times are all older than 15 minutes is gone from the `Map`). Against a real server started with `orderLimit: null`: FR-A3-28 (the 6th new order gets `429 {"reason":"too_many_orders"}` and writes nothing; after `clock.advance` to 15 minutes after the first order, the same submission is accepted), FR-A3-29 (retries of the first 5, one after the refusal and 20 at once, get `200` with the same order; 4 orders and 3 retries of the 4th leave room for a 5th), FR-A3-30 (one refusal of each 422 kind, then 5 orders accepted), FR-A3-31 (with `RAILWAY_ENVIRONMENT_NAME`: `X-Real-IP` decides and `X-Forwarded-For` isn't read, so a new fake `X-Forwarded-For` on each order still gets the 6th refused; without it, every fake `X-Real-IP` and `X-Forwarded-For` counts as the one connection), FR-A3-33 (the test addresses appear in no byte of `mesa.sqlite`, `mesa.sqlite-wal` or the server output), FR-A3-34 (a restart on the same `DATA_DIR` accepts a 6th order), SC-010. |
| `sc-load.test.js` | SC-001 and FR-A1-14 with a 1,048,576-byte photo on every seed dish: each of the 100 customers also fetches every photo at the same time, and only the menu load (page, CSS, JS, `/api/menu`) is timed. |
| `browser/menu-page.test.js` | FR-A1-11 (the photo, its `alt`, its address on this server), -12 (the placeholder on a dish with none and in place of a photo answered `404`, `aria-hidden`, the same frame size), -13 (`loading="lazy"`; at 390 the last dish's photo is not requested before a scroll; with every `/photos/*` held, the names, prices and Add show and work; the card's box is the same before and after its photo loads), FR-A3-28 in the page (a `429` unlocks the cart, keeps the lines and `submissionId`, shows and announces the message). The new states Dish without photo and Refused: too many orders go through `checkState`. |

SC-002 (9 of 10 users in 3 minutes) gets a written procedure with a pass mark before the page code. It is marked "not measured" until test users exist (R14).

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `@playwright/test` (devDependency, not shipped) | The menu states, the 1280 and 390 px layouts, keyboard-only use, focus in the phone cart, live-region announcements and screenshots need a real browser. Node has no built-in browser. 005 FR-D6-08 also needs reference images compared within a small tolerance. Playwright approved by Ian Hu Pacheco on 2026-11-29 in specs/005-design-system; the `@playwright/test` runner chosen by Ian on 2026-11-29 for `toHaveScreenshot`. | Manual checks can't be repeated on every run. `node --test` on the pure modules covers the logic but not layout or focus. jsdom is also a dependency, and it has no layout or rendering. The plain `playwright` library under `node --test` would mean writing our own image diff and tolerance, which `toHaveScreenshot` already does. The cost is a second runner, kept to `test/browser/` only; `node --test` still runs everything else. The browser is installed once by hand and never downloaded by a test. |
| `axe-core` (devDependency, not shipped) | The WCAG 2.2 A and AA checks, contrast included, need a rules engine run in the browser. Approved by Ian Hu Pacheco on 2026-11-29 in specs/005-design-system. | Writing contrast and ARIA rules by hand would be a worse, untested copy of axe. It is loaded into the page with `page.addScriptTag({ path })` from `node_modules`, so no wrapper package is needed. |
