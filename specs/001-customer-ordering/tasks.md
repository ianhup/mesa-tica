---

description: "Task list for 001 Customer Ordering, the first feature built"
---

# Tasks: Customer Ordering

**Input**: Design documents from `specs/001-customer-ordering/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/ordering-api.md](contracts/ordering-api.md), [contracts/cart-module.md](contracts/cart-module.md), [quickstart.md](quickstart.md). The shared design files follow [../005-design-system/contracts/tokens-and-parts.md](../005-design-system/contracts/tokens-and-parts.md), [layouts.md](../005-design-system/contracts/layouts.md) and [browser-checks.md](../005-design-system/contracts/browser-checks.md).

**Tests**: Required. Constitution I says the test for a requirement comes before its code. Each test name starts with its ID, for example `FR-A3-05 same submission twice at once makes one order` (plan, Test Plan). Write the test, run it, **see it fail**, then write the code until it passes. A test task always comes before the code task for the same requirement.

**Organization**: Phase 1 and 2 set up the project that 002 to 005 build on. Then one phase per story, A1 to A5, in the spec's priority order. Each story has its own test file and a checkpoint where it can be checked on its own. Phase 9 (iteration 2, 2026-12-01) adds dish photos to A1 and the order limit to A3; its IDs start at T298, after the highest ID in any `specs/*/tasks.md`.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: can run in parallel (a different file, and no dependency on a task that isn't done)
- **[A1]…[A5]**: the story from spec.md (User Story 1 to 5 = Story A1 to A5). Setup, Foundational and Polish tasks have no story label.
- Paths are from the repository root: `src/`, `public/`, `scripts/`, `test/` (plan, Project Structure).

---

## Phase 1: Setup (shared infrastructure)

**Purpose**: The project files every later feature uses.

- [X] T001 Create `package.json` per plan Technical Context and research R13: `"name": "mesa-tica"`, `"type": "module"`, `"engines": {"node": "24.x"}`, `"dependencies": {}`, devDependencies `@playwright/test` and `axe-core` at exact versions, scripts `"setup": "node scripts/setup.js"`, `"start": "node src/server.js"`, `"test": "node --test test/*.test.js"`, `"test:browser": "playwright test"`. Run `npm install` to write `package-lock.json`, then `npx playwright install chromium` once by hand (never from a test).
- [X] T002 [P] Create `.gitignore` with `data/`, `node_modules/`, `test/browser/screenshots/`, `test-results/`, `playwright-report/`.
- [X] T003 [P] Create `railway.json` with `{ "deploy": { "startCommand": "npm run setup && npm start" } }` (research R17).
- [X] T004 [P] Create `playwright.config.js` per research R13 and the config section of `../005-design-system/contracts/browser-checks.md`: `testDir: 'test/browser'`, Chromium only, `updateSnapshots: 'none'`, `expect.toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' }`.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The test harness, the server, the database and its migrations, setup, the shared design files and the browser check harness. Features 002 to 005 add to these and don't replace them.

**⚠️ CRITICAL**: No story work starts until this phase is done.

### Test harness and tests first

- [X] T005 Create `test/helpers.js` (research R13): `makeDataDir()` makes a temp dir with `fs.mkdtempSync`; `runSetup(dataDir)` runs `node scripts/setup.js` with `DATA_DIR`; `startServer({ dataDir, now })` spawns `node src/server.js` with `DATA_DIR`, `PORT=0` and `TEST_NOW=now`, waits for the `listening on http://0.0.0.0:<port>` line, and returns `{ baseUrl, dataDir, output(), close() }`, where `output()` is everything the process wrote to stdout and stderr; `openDb(dataDir)` opens the temp SQLite file for tests that change rows directly (data-model, last line of Seed data). Every test file calls `makeDataDir()` itself, so no two files share a database.
- [X] T006 [P] Write `test/setup.test.js`: after `runSetup`, `PRAGMA user_version` is 1, the Restaurant row and the 12 dishes match the seed table in `data-model.md` in rowid order, read back through `RestaurantStore.readMenu()` and `readRestaurant()` as plain objects with parsed lists and `true`/`false` booleans (research R5); running setup a second time after changing M1's price in the temp DB changes nothing. Run it and see it fail.
- [X] T007 [P] Write the schema tests in `test/a4-search.test.js`: `FR-A4-09` an insert or update of a Dish with `containsNuts = 1` and a `"nut free"` tag is refused by the DB `CHECK`; `FR-A4-03` every seed dish's tags are from the set vegan, vegetarian, gluten free, spicy, nut free. See them fail.
- [X] T008 [P] Write the schema tests in `test/a5-stock-season.test.js`: `FR-A5-01` every Dish has a stock count and an update to `stock = -1` is refused; `FR-A5-06` a Dish accepts `endDate` `NULL` and `'2026-11-30'`. See them fail.
- [X] T009 [P] Write the stack and header tests in `test/privacy-stack.test.js` (plan Test Plan, constitution III and IV): every `import` in `src/`, `scripts/` and `public/` is a `node:` specifier or a relative path; `package.json` `dependencies` is empty; no `http:`, `https:` or `//` URL in any file in `public/`; `FR-A3-02` the `"Order"` and `OrderLine` columns are exactly those in `data-model.md` (no name, phone, email or address); every response (`/`, a CSS file, `/api/menu`, an unknown path) has the CSP, `X-Content-Type-Options` and `Referrer-Policy` from `contracts/ordering-api.md`, and every `/api/*` response has `Cache-Control: no-store`; an unknown path gives `404 {"reason":"not_found"}`, a wrong method `405`, a body over 32 KB `413`, and `/../package.json`, `/%2e%2e/package.json` and `/js/../../src/server.js` give 404; the server output holds only `method route-pattern status` lines and the listening line. See them fail.
- [X] T010 [P] Write `test/d1-tokens.test.js` with the FR-D1-02 rule only (research R12): no hex, `rgb()`, `hsl()` or named color, no length with a unit other than `0`, and no `font-family` other than `var(--font-body)` in any CSS, HTML or SVG file in `public/` except `public/css/tokens.css`; the one allowed raw value is `60em` in `@media (width < 60em)` (rules in `../005-design-system/contracts/tokens-and-parts.md`). 005 adds its other checks to this file. See it fail once a raw value is put in a CSS file, then remove it.

### Database, setup and server

- [X] T011 Write `src/db.js` (research R5, R6): `openDb(dataDir)` opens `DatabaseSync` at `<dataDir>/mesa.sqlite` (`DATA_DIR`, default `./data`, created if missing) with `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`; `migrate(db)` applies each step in a `MIGRATIONS` array above `PRAGMA user_version`, each in its own transaction. Step 1 creates the four tables with every column and rule in `data-model.md`: `Restaurant.id`, `Restaurant.name`, `Restaurant.timeZone`, `Restaurant.weeklyHours`, `Restaurant.collectionInstructions`, `Restaurant.contact`; `Dish.code`, `Dish.name`, `Dish.description`, `Dish.price`, `Dish.available`, `Dish.ingredients`, `Dish.tags`, `Dish.containsNuts`, `Dish.stock`, `Dish.endDate` and the Dish table `CHECK`; `Order.number`, `Order.submissionId`, `Order.trackingToken`, `Order.submittedAt`, `Order.status`, `Order.version`, `Order.total`, `Order.cancellationReason`, `Order.customerConfirmedAt` (table quoted as `"Order"`); `OrderLine.id`, `OrderLine.orderNumber`, `OrderLine.dishName`, `OrderLine.price`, `OrderLine.quantity`. Makes T007 and T008 pass.
- [X] T012 Write `src/data/restaurant-store.js` with `RestaurantStore` `readMenu()` and `readRestaurant()` (plan Class to module map, research R5): rows in rowid order, mapped to plain objects, `ingredients` and `tags` parsed (`data-model.md` `Dish.ingredients`, `Dish.tags`), `available` and `containsNuts` as booleans (`Dish.available`, `Dish.containsNuts`), `weeklyHours` parsed (`Restaurant.weeklyHours`).
- [X] T013 Write `scripts/setup.js`: open the DB, migrate, then insert the Restaurant row and the 12 dishes from the seed table in `data-model.md` only when each table is empty (research R19). Hours are every day 10:00 to 21:00; `collectionInstructions` and `contact` come from `docs/project2/prompts/one-shot-brief.md` section 4. Makes T006 pass.
- [X] T014 Write `src/server.js` (research R1, R8; `contracts/ordering-api.md` Headers and Other server answers): `node:http` on `0.0.0.0:$PORT` (default 3000, `0` allowed), prints `listening on http://0.0.0.0:<port>`; the clock is `TEST_NOW` plus the time since start when `TEST_NOW` is set, else `Date.now()`; at startup reads `public/` into a map from URL path to file and type (`/` → `index.html`) and serves only that map; a route table of `{ method, pattern, handler }` that later features add to; every response gets the CSP, `nosniff` and `no-referrer`, every `/api/*` response `Cache-Control: no-store`; JSON 404, 405, 413 (body over 32 KB) and 500; logs only `method route-pattern status`, never a URL or body. Export nothing the tests need beyond running it as a process. Makes the header and server parts of T009 pass.

### Shared design files (005 owns them after this feature)

- [X] T015 [P] Create `public/css/tokens.css`: one `:root` block with every token in `../005-design-system/contracts/tokens-and-parts.md` (Color, Text, Spacing, shape, layout, motion) at the values given there (research R12).
- [X] T016 [P] Create `public/css/parts.css` per `../005-design-system/contracts/tokens-and-parts.md` (Base, Parts, Forced colors and reduced motion), using only `var(--…)`: the base `html` rules, `:focus-visible` ring, `.vh`, and the parts the menu page uses: button (`btn-primary`, `btn-secondary`, `data-busy`), off reason, field and field error, card, message (`data-kind`), status label, dish label, tag, tag filter, `.nuts`, price, badge, the loading, empty and error blocks; the reduced-motion rule from `../005-design-system/research.md` R7 and the forced-colors rules. Leave out the icons and the oxcart band (005 adds `public/img/`), and the confirm dialog and panel (002 and 004 pages).
- [X] T017 Create the `public/index.html` shell: `<html lang="en">`, charset and viewport metas, `<title>Mesa Tica</title>`, the shared header `<header class="site-header"><a class="brand" href="/">Mesa Tica</a></header>` from tokens-and-parts.md, links to `/css/tokens.css` then `/css/parts.css`, an empty `<main>`, and one polite live region `<div id="announce" class="vh" aria-live="polite"></div>`. No `style` attribute, no `<style>` element. Makes the `/` part of T009 and T010 pass.

### Browser check harness (005 extends it)

- [X] T018 [P] Create `test/browser/states.js` per `../005-design-system/contracts/browser-checks.md` and the States registry in `../005-design-system/data-model.md`: `STATES` with the 18 menu rows in the order of the spec's Screen States table (Loading, Menu error, No dishes, Open, Closed, No matches, Sold out dish, Low stock, Contains nuts, Empty cart, Quantity refused, Submitting, Not confirmed yet, Menu changed (conflict), Refused: closed, Confirmed, Last order kept, Copy failed), `key: true` only for Open; `WIDTHS`, `MOMENT` and `CLOSED_MOMENT`. 002 to 004 add their pages' rows.
- [X] T019 [P] Create `test/browser/checks.js` with `checkState(page, { page, state, width, set })` and the request guard, the 12 checks in the order of `../005-design-system/contracts/browser-checks.md`; axe-core is injected with `page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })`; screenshots go to `test/browser/screenshots/menu/<state>-<width>.png` with the tracking link masked.
- [X] T020 [P] Create `test/browser/data-sets.js` with `demoSet(server)` returning the menu roles from the Demo set in `../005-design-system/data-model.md` (`plain` M1, `soldOut` M3, `lowStock` S1, `nuts` D1, `seasonal` D3) and the demo cart (1 × M1, 1 × S2, 2 × D2). The order and staff roles wait for 002's routes, and `longTextSet` waits for 004's `POST /api/staff/menu` (005 research R11).
- [X] T021 Create `test/browser/menu-page.test.js` with the loop from browser-checks.md "How a page test uses them": `beforeAll` starts one server at `MOMENT` and one at `CLOSED_MOMENT` with `test/helpers.js`, and runs `demoSet` on the `MOMENT` server only (from 002 on `demoSet` places orders, which the closed server refuses; the closed states need only the seed menu); a `reach` map from state name to setup function, empty for now; one test per menu state × `WIDTHS` that calls `reach[state]` then `checkState`; `afterAll` fails if any menu state in `STATES` was never checked. Run `npm run test:browser` and see all 36 state tests fail.

### Usability procedure (before any page code)

- [X] T022 [P] Write `specs/001-customer-ordering/usability-procedure.md` for SC-002 (research R14): the task (order 1 Chicken casado, 1 Cheese empanada and 2 Iced tea), the pass mark (9 of 10 first-time users in 3 minutes without help), what counts as help, how to time it, and a results table marked "not measured" until test users exist.

**Checkpoint**: `npm run setup` twice, then `npm test` passes T006 to T010; `npm start` serves `/` with the headers; the browser harness runs and fails only on unreached states.

---

## Phase 3: Story A1 - Browse the menu and see if the restaurant is open (Priority: P1) 🎯 MVP

**Goal**: `/` shows every dish with its name, description, "Ingredients:" line, price in colones, tags and Sold out mark, and says if the restaurant is open or when it opens next, from the server clock in Costa Rica time.

**Independent Test**: `TEST_NOW=2026-11-30T16:00:00Z npm start`, then `GET /api/menu` and `/` at 09:59, 10:00, 20:59 and 21:00 Costa Rica time (quickstart section 2): every dish shows all its fields, M3 is marked Sold out, and the open or closed message matches the weekly hours.

### Tests for A1 (write first, see them fail)

- [X] T023 [P] [A1] Write `test/a1-menu.test.js` (plan Test Plan): `FR-A1-01` `GET /api/menu` returns the 12 dishes in menu order in the shape in `contracts/ordering-api.md`; `FR-A1-02` `formatColones` gives `₡4,500`, `₡1,000`, `₡999,999`, and the API price is the whole seed price with nothing added; `FR-A1-03` and `FR-A1-05` M3 (`available` 0) is listed with `soldOut: true`, and M1 with stock set to 0 in the temp DB is `soldOut: true`; `FR-A1-06` and `FR-A1-08` `openStatus` at 09:59 (closed), 10:00 (open, `closesAt: "21:00"`), 20:59 (open) and 21:00 (closed); `FR-A1-09` the next opening is `today` at 09:59, `tomorrow` at 21:00, and a weekday name when `weeklyHours` in the temp DB leaves the next day out; `FR-A1-07` the same answers with the server started under `TZ=Asia/Tokyo`; `FR-A1-10` (API part) the closed menu still returns every dish.
- [X] T024 [P] [A1] Write `test/sc-load.test.js` (research R15): `SC-001` 100 concurrent loads of `/`, its CSS and JS and `/api/menu`, p95 under 2 s, against `BASE_URL` when set, else a local server from `test/helpers.js`.
- [X] T025 [A1] Add the A1 checks to `test/browser/menu-page.test.js`: `FR-A1-03` M3's card has the text "Sold out" (not color alone); the closed server shows "Closed. Opens tomorrow at 10:00"; the open server shows "Open now" and the closing time; and `reach` entries for Loading (hold `/api/menu` with `page.route`), Menu error (abort it, then Try again loads the menu and keeps the stored cart), No dishes (fulfil it with `dishes: []`), Open, Closed and Sold out dish.

### Implementation for A1

- [X] T026 [P] [A1] Write `formatColones(n)` in `public/js/format.js`: whole colones with a `₡` and comma groups, no decimals (FR-A1-02). DOM-free, imported by every page.
- [X] T027 [A1] Write `OrderingController` in `src/ordering/ordering-controller.js` (plan Class to module map) with `{ restaurantStore, orderStore, now }` passed in: `openStatus(now)` per research R1 and R2 (Intl weekday and `HH:MM` in `Restaurant.timeZone`, open when `opens <= HH:MM < closes`, next opening `{ day, time, at }` checking today then up to 7 days ahead); `getMenu()` returns `{ restaurant: { name }, open, closesAt, nextOpening, dishes }` per `contracts/ordering-api.md`, each dish with `soldOut = !available || stock === 0` derived from `data-model.md` `Dish.available` and `Dish.stock`.
- [X] T028 [A1] Add `GET /api/menu` → `OrderingController.getMenu()` to the route table in `src/server.js`, wiring `RestaurantStore` and the clock. Makes T023 and T024 pass.
- [X] T029 [A1] Add the menu markup to `public/index.html` (status line, the dish list section with a heading, link to `/css/menu.css` after `parts.css`, `<script type="module" src="/js/menu-page.js">`) and write `public/js/menu-page.js` (`MenuPage`, the only module that touches `document`, `fetch` and `localStorage`): Loading block, error block with Try again, "No dishes available right now" block, dish cards as `<article class="card">` with name, description, "Ingredients: …", `.price`, `.tag`s and a `dish-label` "Sold out", and the status line "Open now · Closes at 21:00" or "Closed. Opens {day} at {time}" from the API.
- [X] T030 [P] [A1] Create `public/css/menu.css` with the menu page layout from `../005-design-system/contracts/layouts.md` "Menu page `/`": the dish grid at 1280 with room for the cart column, then one column under `(width < 60em)`, using only tokens. Makes T025 pass with T029.

**Checkpoint**: `npm test` passes `a1-menu` and `sc-load`; the A1 states pass `checkState` at 1280 and 390; quickstart's "Menu, open" and closed checks work by hand.

---

## Phase 4: Story A2 - Review and edit the cart (Priority: P1)

**Goal**: Add dishes, change a line's quantity with whole numbers from 1 to 99, remove a line, and see each subtotal and the total with no fees. The cart stays on the device across reloads.

**Independent Test**: The `Cart` module alone with a `Map`-backed storage gives the check values ₡7,900, ₡8,900 and ₡6,500 and refuses `0`, `-1`, `1.5`, `abc`, `100` and empty. On the page, add M1, S2 and D2 × 2, change and remove lines, reload, and check the totals.

### Tests for A2 (write first, see them fail)

- [X] T031 [P] [A2] Write `test/a2-cart.test.js` with a `Map`-backed fake storage (`contracts/cart-module.md`): `FR-A2-01` add, setQuantity and remove; adding a dish already in the cart adds 1 to its line, and at 99 returns `max_99` with the line unchanged; `FR-A1-04` `add` of a sold-out dish returns `sold_out`; `FR-A2-02` and `FR-A2-03` `setQuantity` with `0`, `-1`, `1.5`, `abc`, `100` and `''` returns `whole_number` and keeps the previous quantity, and `' 3 '` is accepted; `FR-A2-04` `lines()` gives each line's name, price and quantity; `FR-A2-05` and `FR-A2-06` `total()` is 7900 for 1 M1, 1 S2, 2 D2, 8900 after D2 is set to 3, and 6500 after S2 is removed from the 7900 cart; `FR-A2-07` a new `Cart` on the same storage has the same lines.
- [X] T032 [A2] Add the A2 checks to `test/browser/menu-page.test.js`: `FR-A2-04` each cart line shows name, unit price, quantity field and subtotal; `FR-A2-08` Place order is off with "Your cart is empty" as its `aria-describedby` reason; `FR-A1-10` on the closed server the cart can be filled and Place order is off with the closed reason; `FR-A1-04` M3's Add is off and points to "Sold out"; `FR-AX-02` the live region announces the new total and the quantity correction; `FR-AX-01` add, quantity and remove with the keyboard only; research R10 at 390: View cart opens the `<dialog>` with focus on its heading, and Escape and Close return focus to the bar; and `reach` entries for Empty cart and Quantity refused.

### Implementation for A2

- [X] T033 [A2] Write `Cart` in `public/js/cart.js` (`contracts/cart-module.md`, DOM-free, storage passed in): `add(dish)`, `setQuantity(dishCode, text)` (research R9: `/^\d+$/` on the trimmed text, 1 to 99), `remove(dishCode)`, `total()`, `lines()`, `count()`, saved under `mesa-tica.cart` after every change, each line holding what `data-model.md` `Cart.lines` lists (one line per `dishCode`, quantity 1 to 99). Every editing method returns `{ ok }` or `{ ok: false, error }` and changes nothing on an error. Makes T031 pass.
- [X] T034 [A2] Add the cart to `public/index.html` and `public/js/menu-page.js`: an Add button on each card (off, with `aria-describedby` to the "Sold out" label, for sold-out dishes); the cart section with a heading, each line's name, unit price, a labelled `<input type="text" inputmode="numeric" autocomplete="off">` (research R9), the field error next to it, Remove, the subtotal and the total formatted by `formatColones`; Place order off with a visible reason while the cart is empty or the restaurant is closed; announcements of the total and corrections in `#announce`; at phone width a fixed bar with the item count, total and View cart that opens the cart in a `<dialog>` with `showModal()` (research R10).
- [X] T035 [A2] Add the cart column, the phone cart bar and the full-screen cart `<dialog>` to `public/css/menu.css` per `../005-design-system/contracts/layouts.md` "Menu page `/`", using only tokens. Makes T032 pass with T034.

**Checkpoint**: `npm test` passes `a2-cart`; the Empty cart and Quantity refused states pass `checkState`; the check values show on the page and survive a reload.

---

## Phase 5: Story A3 - Place a pickup order (Priority: P1)

**Goal**: Place order sends the cart with one submission id. The server, in one transaction, returns the existing order for a known id, or validates and creates the order. The customer sees the number, a private tracking link with Copy link, and "Pay at pickup"; a stale cart shows every change first; a lost answer never makes a second order.

**Independent Test**: Quickstart section 2 "Place order", "Resend", "Stale price" and the restart at closing; in the browser, place the demo cart, press twice, abort the answer, reload, and check exactly one order exists for each accepted submission and none for a refused one.

### Tests for A3 (write first, see them fail)

- [X] T036 [P] [A3] Write `test/a3-place-order.test.js` against a real server from `test/helpers.js` (`contracts/ordering-api.md`). Before the tests that place many orders (`FR-A3-17`'s 100 tokens, `FR-A3-05`'s 20 posts and `SC-003`'s 100 submissions), set every dish's stock to 999 with `openDb`, since the seed stock (M1 40, S1 3) runs out first: `400 bad_request` for a missing body, a non-object, or a `submissionId` not matching `^[A-Za-z0-9_-]{16,64}$`; `FR-A3-07` `empty_cart`; `bad_items` for each case in the reason table; `FR-A3-08` `bad_quantity` for `0`, `100`, `1.5` and `"2"`; `FR-A3-09` `closed` with `nextOpening` on the closed server; `FR-A3-10` and `FR-A3-11` `menu_changed` with every change in one list, plus `dishes`, for a stale price (M1 seen at 4000), an unknown code (`ended`), M3 (`sold_out`), and T1 changed in the temp DB to contain nuts, renamed "Tres leches de coco", and without "nut free" or "vegetarian" (`contains_nuts`, `renamed`, `lost_tag`); `FR-A3-27` T1's description, ingredients, an added tag, and spicy added then removed are each accepted; `FR-A3-12` after each refusal the `"Order"` and `OrderLine` counts and every stock are unchanged; `FR-A3-13` the same id with the fixed items is then accepted; `FR-A3-14` the total is from the current prices; `FR-A3-15` the order lines keep the old name and price after M1 is changed in the DB; `FR-A3-16` numbers are unique and the status is Received; `FR-A3-17` the token is 22 base64url characters and 100 tokens are distinct; `FR-A3-04` the same id sent again, with other items and after a restart on the closed clock with the same `DATA_DIR`, returns the same order; `FR-A3-05` 20 concurrent posts with one id make one order; `FR-A3-22` and `FR-A3-23` no route takes payment or changes or cancels an order (`PUT`, `PATCH`, `DELETE` on `/api/orders` and `/api/orders/1` give 404 or 405); `SC-003` 100 mixed submissions (valid, repeated, lost-answer retries, refused); `SC-006` (closed and stale-price parts), `SC-008`, `SC-009`.
- [X] T037 [P] [A3] Add the A3 tests to `test/a2-cart.test.js` (`contracts/cart-module.md`): `FR-A3-03` `getSubmission()` creates a 32-hex-character id once and returns the same id after a reload; `FR-A3-24` while locked, `add`, `setQuantity` and `remove` return `locked` and change nothing, and `unlock()` keeps the lines and id; `updatePrices(menu)` rewrites price, name, `containsNuts`, tags and stock, lowers a quantity to the stock, removes sold-out and missing lines, unlocks and keeps the id; `FR-A3-21` the lines and id are cleared only by `clear()`.
- [X] T038 [P] [A3] Add the A3 tests to `test/privacy-stack.test.js`: `FR-A3-01` an order is accepted with no cookie or auth header; `FR-A3-02` and `SC-007` `name`, `phone`, `email` and `address` fields sent with an order are ignored and their values appear nowhere in the SQLite file, and `public/index.html` has no field asking for them; the tracking token never appears in the server output after orders and retries (constitution III).
- [X] T039 [A3] Add the A3 checks to `test/browser/menu-page.test.js`: `FR-A3-06` Place order is off and the cart locked while the answer is held with `page.route`, and each off control's `aria-describedby` names the visible `#cart-locked` text; `FR-A3-18` the confirmation shows the number, status Received, the tracking link, Copy link, the save tip and "Pay at pickup"; `FR-A3-19` with clipboard permission granted Copy link shows "Link copied", and with it failing the link shows selected in a read-only field with "Copy the link by hand"; `FR-A3-20` an aborted answer shows "Not confirmed yet. Press Place order to try again.", keeps the cart locked, and the retry sends the same `submissionId`; `FR-A3-25` after a reload the last order shows with Dismiss, and Dismiss removes it; with a retry's `200` fulfilled by `page.route` with `"status": "Preparing"`, the confirmation and the stored `lastConfirmation.status` still say Received; a `500` and a `404` from `POST /api/orders` each unlock the cart and show "Something went wrong. Try again."; `FR-A3-26` no request URL or body ever holds the kept token; `FR-AX-02` the change list, Not confirmed yet, the confirmation and the copy result are announced; and `reach` entries for Submitting, Not confirmed yet, Menu changed (conflict) (a stored cart with M1 at 4000), Refused: closed, Confirmed, Last order kept and Copy failed.

### Implementation for A3

- [X] T040 [A3] Write `OrderStore` in `src/data/order-store.js` (research R4, plan "Accepting an order is one transaction"): `transaction(work)` runs `BEGIN IMMEDIATE`, `work()`, `COMMIT`, and `ROLLBACK` then rethrow on any error, and throws if `work()` returns a thenable; `findBySubmission(submissionId)`; `createOrder(submissionId, items, now)` reads the current dish rows, writes the `"Order"` row (`data-model.md` `Order.number`, `Order.submissionId`, `Order.trackingToken` from `randomBytes(16).toString('base64url')`, `Order.submittedAt`, `Order.status`, `Order.version`, `Order.total` from the current prices, `Order.cancellationReason` and `Order.customerConfirmedAt` left `NULL`) and one `OrderLine` row per item (`OrderLine.orderNumber`, `OrderLine.dishName`, `OrderLine.price`, `OrderLine.quantity`), and returns `{ number, trackingLink: '/track/<token>', status, submittedAt, total }`.
- [X] T041 [A3] Add `validate(items, now)` and `placeOrder(submissionId, items)` to `src/ordering/ordering-controller.js` in the Order of checks in `contracts/ordering-api.md`: `placeOrder` runs `OrderStore.transaction(() => findBySubmission → validate → createOrder)`; `validate` returns the first of `empty_cart`, `bad_items`, `bad_quantity`, `closed` (with `nextOpening`), or `menu_changed` with every `ended` (unknown code), `sold_out`, `price`, `renamed`, `contains_nuts` and `lost_tag` change and the current `dishes`, never refusing for the FR-A3-27 changes. The `stock` change and past end dates come in A5.
- [X] T042 [A3] Add `POST /api/orders` → `placeOrder` to `src/server.js`: JSON object check and the `submissionId` pattern → `400`, `200` with the order, `422` with the reason body; unknown extra fields ignored. Makes T036 and T038 pass.
- [X] T043 [P] [A3] Add `getSubmission()`, `updatePrices(menu)`, `clear()`, `isLocked()` and `unlock()` to `public/js/cart.js` per `contracts/cart-module.md` and research R18, with `data-model.md` `Cart.submissionId` (16 bytes from `crypto.getRandomValues` as hex) and `Cart.locked`; `add`, `setQuantity` and `remove` return `locked` while locked. Makes T037 pass.
- [X] T044 [A3] Add Place order to `public/js/menu-page.js` per the "How MenuPage uses it on Place order" table in `contracts/cart-module.md`: `POST /api/orders` with `cart.getSubmission()` and `AbortSignal.timeout(10000)`; "Placing your order…" with the cart locked; while locked, the cart's off controls (quantity fields, Remove, Add and Place order) each have `aria-describedby="cart-locked"`, naming the visible `<p id="cart-locked">` under the cart heading that says "Placing your order…" or "Not confirmed yet. Press Place order to try again." (check 8 of `checkState`); on 200 save `localStorage["mesa-tica.lastConfirmation"]` (`data-model.md` `lastConfirmation.number`, `lastConfirmation.trackingLink`, and `lastConfirmation.status` always `"Received"`), call `cart.clear()` and show the Confirmed card with the status "Received" (FR-A3-18, FR-A3-25), even when a retry's 200 returns the order with a later `status`, and `location.origin + trackingLink`, Copy link (`navigator.clipboard.writeText`, and on failure a selected read-only field) and the tip; on `menu_changed` call `updatePrices` and list each change with the page texts in the `changes[]` table; on any other 422 call `unlock()` and show the refusal ("We are closed. Opens {day} at {time}" for `closed`); on a network error or timeout show "Not confirmed yet"; on any other answer (a `400`, `404`, `405`, `413`, `500` or anything not listed) call `unlock()` and show the error message "Something went wrong. Try again."; on load show Not confirmed yet for a locked cart and the Last order kept card with Dismiss for a stored confirmation, which is never sent anywhere.
- [X] T045 [A3] Add the confirmation, last-order and change-list placement to `public/css/menu.css` per `../005-design-system/contracts/layouts.md` "Menu page `/`", using only tokens. Makes T039 pass with T044.
- [X] T045a [A3] Add to `test/browser/menu-page.test.js`, at 1280 and 390: `FR-AX-01` fill the demo cart, Tab to Place order and press Enter; when the confirmation shows, focus is inside it on "Order #{n}" and matches `:focus-visible`, not on the page body. Run it and see it fail: Place order turns off when the cart empties, so focus drops to `body`.
- [X] T045b [A3] In `confirmed()` in `public/js/menu-page.js`, give the confirmation's "Order #{n}" line `tabindex="-1"` and focus it, the way Remove focuses the cart heading and Dismiss the menu heading. Makes T045a pass.

**Checkpoint**: `npm test` passes `a3-place-order`, `a2-cart` and `privacy-stack`; the seven A3 states pass `checkState`; quickstart section 2 works by hand, restart at closing included. This is the MVP: A1 + A2 + A3 take a real order.

---

## Phase 6: Story A4 - Find a dish by search and tags (Priority: P2)

**Goal**: A search box and tag filters narrow the menu to dishes whose name or ingredients hold the search text (case, accents and outer spaces ignored) and that have every picked tag. "Contains nuts" is a warning, never a filter.

**Independent Test**: `menu-filter.js` alone against the seed menu: "chicken" gives exactly M1 and M4, "pina" gives D3, vegan + gluten free gives only dishes with both. On the page, a search with no match shows "No dishes match" and its clear control.

### Tests for A4 (write first, see them fail)

- [X] T046 [P] [A4] Add the A4 tests to `test/a4-search.test.js`, importing `public/js/menu-filter.js` and using the seed menu from `GET /api/menu`: `FR-A4-01`, `FR-A4-02` and `SC-004` "chicken" gives exactly M1 and M4, "CHICKEN", "Chicken" and "  chicken " give the same, "chick" finds the same, "pina" and "PIÑA" give D3; `FR-A4-04` and `SC-005` for all 32 subsets of the five tags, every dish shown has every picked tag and every dish hidden misses one; `FR-A4-05` "casado" with vegetarian gives only M2; `FR-A4-06` a search with no match gives an empty list; `FR-A4-07` "fish" still gives M3, sold out; `FR-A4-08` `FILTER_TAGS` is the five tags in FR-A4-03 and holds no "contains nuts"; an empty search with no tags gives every dish.
- [X] T047 [A4] Add the A4 checks to `test/browser/menu-page.test.js`: `FR-A4-06` "No dishes match" and Clear search and tags, which empties the search and unpicks the tags; `FR-A4-08` D1's card has the "Contains nuts" text and no filter offers it; `FR-AX-03` "{n} dishes shown" is announced after a search and a tag change; `FR-AX-01` search and tags with the keyboard only; and `reach` entries for No matches and Contains nuts.

### Implementation for A4

- [X] T048 [P] [A4] Write `public/js/menu-filter.js` (research R11, DOM-free): `normalize(s)` (`NFD`, strip `\p{M}`, lower case, trim), `FILTER_TAGS`, and `filterMenu(dishes, query, pickedTags)` matching the name and every entry of `data-model.md` `Dish.ingredients`, and every picked tag in `Dish.tags`; `Dish.containsNuts` is never a filter. Makes T046 pass.
- [X] T049 [A4] Add the search field (visible label, no placeholder), the tag filter buttons (`<button class="filter" aria-pressed>`), the No matches block with Clear search and tags, the `.nuts` warning on cards with `containsNuts`, and the "{n} dishes shown" announcement to `public/index.html` and `public/js/menu-page.js`.
- [X] T050 [A4] Add the search and filter bar to `public/css/menu.css` per `../005-design-system/contracts/layouts.md` "Menu page `/`", using only tokens. Makes T047 pass with T049.

**Checkpoint**: `npm test` passes `a4-search`; No matches and Contains nuts pass `checkState`; quickstart section 3's search and tag checks work by hand.

---

## Phase 7: Story A5 - Order only what is in stock and in season (Priority: P2)

**Goal**: Nobody can order more of a dish than is left, two orders at once can't take more than is left, an accepted order lowers the stock in the same transaction, and a dish past its end date is gone from the menu and from search.

**Independent Test**: Set S1's stock low and D3's end date in the past in the temp DB, then add, raise quantities and place orders (quickstart "Too many"); open the menu on 30 Nov and 1 Dec Costa Rica time.

### Tests for A5 (write first, see them fail)

- [X] T051 [P] [A5] Add the A5 tests to `test/a5-stock-season.test.js`: `FR-A5-07` with D3's end date set to `2026-11-30`, `GET /api/menu` holds D3 at `2026-11-30T16:00:00Z` and at `2026-12-01T05:59:00Z` (still 30 Nov in Costa Rica) and not at `2026-12-01T06:00:00Z`, so search can't find it; `FR-A5-06` the seed D3 shows with `endDate: "2026-12-31"`; `FR-A5-10` `stockLabel` gives "Only 1 left" to "Only 5 left" for 1 to 5 and nothing for 0 or 6 and above.
- [X] T052 [P] [A5] Add the A5 tests to `test/a3-place-order.test.js`: `FR-A5-03` S1 × 4 is refused with a `stock` change `to: 3`; A3 scenario 3: after another order takes 2 of 3, S1 × 3 is refused with `to: 1`; `FR-A5-04` an accepted order lowers each dish's stock by its quantity, and when one line's stock update changes no row the order, its lines and every stock change roll back; `FR-A5-05` two concurrent orders of S1 × 2 with stock 3 give one 200 and one 422, and the stock ends at 1; `FR-A5-08` a cart with D3 past its end date gets an `ended` change; a dish with stock 0 gets `sold_out`; `SC-006` (more than is left).
- [X] T053 [P] [A5] Add the A5 tests to `test/a2-cart.test.js`: `FR-A5-02` `setQuantity` above the line's stock and `add` on a line already at its stock return `only_left` with `left` and keep the quantity.
- [X] T054 [A5] Add the A5 checks to `test/browser/menu-page.test.js`: `FR-A5-10` S1's card shows "Only 3 left" and M1's shows no count; `FR-A5-02` typing 4 in S1's quantity keeps the previous value with "Only 3 left" next to the field; and the `reach` entry for Low stock.

### Implementation for A5

- [X] T055 [A5] In `src/ordering/ordering-controller.js`, make `getMenu()` return only dishes in season (`data-model.md` `Dish.endDate`, research R3: `endDate === null || endDate >= today`, today from `Intl.DateTimeFormat('en-CA', { timeZone })`), and add to `validate` the `ended` change for a dish past its end date and the `stock` change (`to` = stock left) when a quantity is above `Dish.stock` and the stock is at least 1. Makes T051's `FR-A5-07` and T052's refusals pass.
- [X] T056 [A5] In `createOrder` in `src/data/order-store.js`, lower each dish's stock with `UPDATE Dish SET stock = stock - ? WHERE code = ? AND stock >= ?` inside the same transaction and throw when `changes` is 0 (research R4; `data-model.md` `Dish.stock`). Makes T052's `FR-A5-04` and `FR-A5-05` pass.
- [X] T057 [P] [A5] In `public/js/cart.js`, narrow `data-model.md` `Cart.lines` quantity to no more than the line's stock in `add` and `setQuantity`, returning `only_left` with `left` (`contracts/cart-module.md`). Makes T053 pass.
- [X] T058 [P] [A5] Add `stockLabel(stock)` to `public/js/format.js`: "Only {n} left" for 1 to 5, else an empty string (FR-A5-10). Makes T051's `FR-A5-10` pass.
- [X] T059 [A5] In `public/js/menu-page.js`, show `stockLabel` as a `dish-label` with `data-kind="low"` on each card and "Only {n} left" next to the quantity field on `only_left`. Makes T054 pass.
- [X] T059a [A5] Add to `test/browser/menu-page.test.js`, at 390: `FR-A5-02` pressing Add on the Beef empanada a 4th time shows "Only 3 left" in a `.field-error` in that card's Add row, in the viewport, and pressing Add on a Chicken casado line stored at 99 shows "Enter a whole number from 1 to 99" there; each line keeps its quantity. Run it and see it fail: at 390 the cart is closed, so the message only reaches `#announce`.
- [X] T059b [A5] In `dishCard` in `public/js/menu-page.js`, show a refused Add's text (`only_left` or `max_99`, the texts of the spec's Quantity refused state) in a `.field-error` in the card's Add row at every width, announce it, and hide it on that card's next accepted Add. Makes T059a pass.

**Checkpoint**: `npm test` passes `a5-stock-season`, `a3-place-order` and `a2-cart`; Low stock passes `checkState`; quickstart's "Too many" check works by hand.

---

## Phase 8: Polish and the done gate

**Purpose**: The constitution's done gate for this feature.

- [X] T060 Run `npm run test:browser` and check that `afterAll` finds all 18 menu states checked at 1280 and 390 with the demo set; review every screenshot in `test/browser/screenshots/menu/` against the 005 visual checklist and fix what fails.
- [X] T061 After Ian approves the Open screenshots, run `npx playwright test --update-snapshots` once to write `test/browser/menu-page.test.js-snapshots/open-1280-chromium-darwin.png` and `open-390-chromium-darwin.png`, commit them, and add the two "approved" rows and the 36 menu review rows to `specs/005-design-system/screenshot-review.md` (columns in `../005-design-system/data-model.md` Review record). Run `npm run test:browser` again and see `toHaveScreenshot` pass.
- [X] T062 [P] Do the keyboard-only pass in quickstart section 3 at 1280 and 390, and write the date and result, plus SC-002 "not measured" (research R14), in `specs/001-customer-ordering/status.md`, one line per story A1 to A5.
- [X] T063 [P] Run quickstart sections 1 and 2 by hand from a fresh clone (`npm run setup` twice, `npm test`, the fake-clock checks, the restart at closing) and fix any step in `specs/001-customer-ordering/quickstart.md` that doesn't match.
- [X] T064 Check every FR and SC ID in `spec.md` (FR-A1-01 to FR-AX-03, SC-001 and SC-003 to SC-009) appears in at least one test name in this feature's own test files (`test/setup.test.js`, `a1-menu`, `a2-cart`, `a3-place-order`, `a4-search`, `a5-stock-season`, `privacy-stack`, `sc-load` and `test/browser/menu-page.test.js`), not anywhere under `test/`, because the FR-AX and SC IDs repeat across features and a match in another feature's test proves nothing for this one; list any gap with `grep`, and add the missing test. FR-A5-09 is tested by 002, and SC-002 by the usability procedure.

---

## Phase 9: Iteration 2 - dish photos on the menu and the order limit (2026-12-01)

**Purpose**: FR-A1-11 to FR-A1-14 (photos, story A1) and FR-A3-28 to FR-A3-34 and SC-010 (the order limit from the peer review of 2026-11-30, story A3). The task IDs go on from the highest ID in any `specs/*/tasks.md` (004's T297), so this phase starts at T298. Every existing task ID above is kept.

**Independent Test**: Photos: give some dishes photos, open `/` at 1280 and 390, and check the photo with the dish name as its `alt`, the placeholder on the others and on a photo answered `404`, and the menu text before any photo arrives. Order limit: quickstart rows "Too many orders" and "Order limit after a restart".

### Before any code

- [X] T298 [A1] Bring `specs/004-menu-admin/` in line with FR-A1-12 (research R20 "Conflict with 004"), text only, keeping every task ID: in `spec.md`, FR-M6-10 becomes "The system shall show the designed placeholder from 001 FR-A1-12, in the same photo frame, for a dish without a photo", M6 scenario 10 says the card shows the placeholder, the edge case "A photo that can't load" says the placeholder takes its place, and the "Dish with photo" state's last sentence points to 001's "Dish without photo" state; in `research.md`, R19's "a placeholder picture" alternative and R20's "a customer card with no photo is drawn as before" and "the 8 approved reference images … stay exactly as they are" say the menu Open images change by 001 T312; in `tasks.md`, T291's "and nothing when it is" and "A card with no photo is drawn exactly as before" point to 001 T306, and T294's "no `--update-snapshots`" excludes the menu Open images, which 001 T312 updates; in `plan.md`, the principle V row, and in `data-model.md`, the "Seed data" paragraph ("No new seed rows"), say the same of the approved reference images (added to this list on 2026-12-01, analyze H2). No row of `specs/005-design-system/screenshot-review.md` is touched.
- [X] T299 [P] Add the 2 new menu states after 004's T282 (which adds Dish with photo): `menu('Dish without photo')` and `menu('Refused: too many orders')` at the end of the menu rows in `test/browser/states.js`, neither `key`; the same rows, with the text from this spec's Screen States table, in the menu table under "Screen States (all four pages)" in `specs/005-design-system/spec.md`, with its count line made "85 states, 170 screenshots", and the same counts in `specs/005-design-system/data-model.md` "Review record". Run `npm test` and see `d6-screenshots` fail for the 4 missing review rows (they come in T312). *Done as a check on 2026-12-01 (analyze H3): 005 had already added both rows to `states.js`, 005's spec (85 states, 170 screenshots) and data-model. Nothing was added again and no count was changed. T298 also updated 004 `plan.md` (principle V) and `data-model.md` (Seed data), per analyze H2.*

### Tests for the photos (write first, see them fail)

Written after 004's T285 to T288 (the photo table, `photo` in `/api/menu`, `GET /photos/{id}`) and before 004's T291, so they fail on the card.

- [X] T300 [A1] Add the photo checks to `test/browser/menu-page.test.js`, on their own server at `MOMENT` with `demoSet`, so the other menu states never see a photo (research R21), with photos put on dishes through `openDb` (a `DishPhoto` row with a JPEG made in the page by `page.evaluate` on a `<canvas>`, and `Dish.photoId` set): `FR-A1-11` M1's card has one `img` inside `.dish-photo`, above the `h2`, whose `src` is `/photos/{id}` on the test server and whose `alt` is "Chicken casado", and the request guard sees no other host; `FR-A1-12` D2's card (no photo) has a `.dish-photo-placeholder` with `aria-hidden="true"`, no `img`, and the same frame size as M1's at both widths, and with `/photos/*` answered `404` by `page.route`, M1's card shows the placeholder in place of the photo and still has its name, price and Add; `FR-A1-13` every card's `img` has `loading="lazy"`, `width="1200"` and `height="900"`; at 390 with every seed dish given a photo, no request for the last dish's photo is made before a scroll and one is made after `scrollIntoViewIfNeeded` on its card; with every `/photos/*` held by `page.route`, every name, price and Add shows and Add puts the dish in the cart; M1's card has the same bounding box before and after its held photo is released; `FR-AX-01` Tab never stops on a photo or a placeholder; and the `reach` entry for Dish without photo (the Open setup, checked on the Iced tea card). Run it and see it fail.
- [X] T301 [P] [A1] Update `test/sc-load.test.js` (research R21): `SC-001` and `FR-A1-14` before the run, give every seed dish a 1,048,576-byte photo through `openDb` (`FF D8 FF` then filler, a `DishPhoto` row, `Dish.photoId`); each of the 100 customers fetches `/`, its CSS and JS and `/api/menu`, and at the same time every `photo` address `/api/menu` names; only the menu load is timed, and its p95 is under 2 s; every photo answer is `200`. Against `BASE_URL`, it uses whatever photos `/api/menu` names. See it fail before 004's T288 (`/photos/{id}` is `404`).

### Tests for the order limit (write first, see them fail)

- [X] T302 [A3] Extend `test/helpers.js` (research R22): `startServer({ dataDir, now, env, orderLimit = 100000 })` sets `TEST_ORDER_LIMIT=String(orderLimit)`, and leaves it unset when `orderLimit` is `null`, so every existing test keeps placing many orders from `127.0.0.1` and the order limit tests get the real 5; `placeOrder(server, lines, { address, submissionId })` sends `X-Forwarded-For: <address>` when given and the given `submissionId` (else a new one), and returns `{ status, body }` when called with `{ raw: true }` in place of throwing on a non-`200`. Run `npm test`: everything still passes, since the server doesn't read the variable yet.
- [X] T303 [P] [A3] Write `test/a3-order-limit.test.js` (plan "Iteration 2 tests", `contracts/ordering-api.md` "Order of checks" step 4, research R22 to R24). With `OrderLimit` imported from `src/ordering/order-limit.js` and explicit times: `FR-A3-28` 5 `record`s at t0 to t0+4 min, then `allows` is false at t0+14 min 59.999 s and true at t0+15 min; `FR-A3-32` after `record` for 1000 addresses at t0, one `allows` at t0+30 min leaves the `Map` with at most 1 key; `forget` takes one time back out. Against real servers started with `orderLimit: null` at `2026-11-30T17:00:00Z`, every dish's stock set to 999 with `openDb`: `FR-A3-28` 5 orders get `200` and the 6th new submission gets `429 {"reason":"too_many_orders"}` with no other field, and the `"Order"` and `OrderLine` counts and every stock are unchanged by it; after `clock.advance` to 1 s before 15 minutes from the first order, the same submission still gets `429`, and at 15 minutes it gets `200`; `FR-A3-29` after the refusal, resending each of the first 5 submissions gets `200` with its own order, 20 concurrent resends of the 5th make no order and no refusal, and on a fresh server 4 orders plus 3 resends of the 4th leave room for a 5th order; on another fresh server, 20 concurrent new submissions from one address make exactly 5 orders and 15 `429`s; `FR-A3-30` on a server at 09:50 Costa Rica time (`2026-11-30T15:50:00Z`), one `closed` refusal, then `clock.advance` to 10:00, one `empty_cart`, one `bad_quantity` and one `menu_changed` refusal, then 5 orders, all accepted; `FR-A3-31` with `env: { RAILWAY_ENVIRONMENT_NAME: 'test' }`, 5 orders with `X-Forwarded-For: 203.0.113.7, 10.0.0.1`, then a 6th with `203.0.113.7, 10.0.0.2` gets `429` and one with `198.51.100.9, 10.0.0.1` gets `200`; without that variable, 5 orders each with a different `X-Forwarded-For` then a 6th all count as the one connection, so the 6th gets `429`; `FR-A3-33` after those orders, neither `203.0.113.7` nor `198.51.100.9` appears in the bytes of `mesa.sqlite` or `mesa.sqlite-wal` or in the server's `output()`, and the `"Order"` and `OrderLine` columns are those in `data-model.md`; `FR-A3-34` 5 orders, `close()`, `startServer` on the same `DATA_DIR`, and a 6th order gets `200`; `SC-010` the above in one run of 100 mixed submissions from 3 addresses behind the simulated Railway. Also: `TEST_ORDER_LIMIT=1` with no `TEST_NOW` leaves the limit at 5. Run it and see it fail. *Its FR-A3-31 and SC-010 headers change in T333 (analyze H1, 2026-12-01).*
- [X] T304 [A3] Add the order limit checks to `test/browser/menu-page.test.js`: `FR-A3-28` with `POST /api/orders` fulfilled `429 {"reason":"too_many_orders"}` by `page.route`, the cart is unlocked with its lines, "Too many orders from this connection. Try again in a few minutes." shows in the refusal alert and is announced (`FR-AX-02`), Place order is on, and pressing it again sends the same `submissionId`; a `429` with another reason still shows "Something went wrong. Try again."; and the `reach` entry for Refused: too many orders. Run it and see it fail: today a `429` shows "Something went wrong. Try again.".

### Implementation for the photos

- [X] T305 [P] [A1] Add `public/img/icons/dish.svg`: one shape (a plate with a fork and knife) on a `0 0 24 24` `viewBox`, one `path`, no color, no size, like the other icons in `public/img/icons/`, so `d1-tokens` still passes.
- [X] T306 [A1] After 004's T291, in `dishCard` in `public/js/menu-page.js` and in `public/css/menu.css` (research R20, R21): every card starts with `<div class="dish-photo">` above the `h2`, holding `<img src="{photo}" alt="{name}" width="1200" height="900" loading="lazy" decoding="async">` when `photo` is a string, or `<span class="dish-photo-placeholder" aria-hidden="true"></span>` when it is `null`; the `img` gets a one-time `error` listener that replaces it with the placeholder; `.dish-photo` is the card width with `aspect-ratio: 4 / 3`, a token radius and `--color-page`, its `img` fills it with `object-fit: cover`, and `.dish-photo-placeholder::before` shows `dish.svg` by `mask-image` in `--color-muted`, centred, with the forced-colors rule every icon has; only tokens. Makes T300 pass with 004's T291, and T301 with 004's T288.

### Implementation for the order limit

- [X] T307 [P] [A3] Write `src/ordering/order-limit.js` (research R22, `data-model.md` "Order count"): `OrderLimit` with `{ max = 5, windowMs = 15 * 60 * 1000 }`, a `Map` from address to times, `allows(address, now)` (drop that address's times with `now - t >= windowMs`, delete an empty key, sweep every stale key at most once per window, return `times.length < max`), `record(address, now)` and `forget(address, now)`; a `ponytail:` comment naming the one-process ceiling and a shared store as the upgrade. Makes T303's `OrderLimit` tests pass.
- [X] T308 [A3] In `src/ordering/ordering-controller.js` and `src/server.js` (plan "The order limit sits inside that transaction", `contracts/ordering-api.md` "Order of checks"): `OrderingController` takes `orderLimit`; `placeOrder(submissionId, items, address)` runs `findBySubmission` → `orderLimit.allows(address, now)` (else `{ reason: 'too_many_orders' }`) → `validate` → `createOrder` → `orderLimit.record(address, now)` inside `OrderStore.transaction`, and calls `forget` if the transaction throws after `record`; `server.js` makes one `OrderLimit` with `max` from `TEST_ORDER_LIMIT` only when `TEST_NOW` is also set and it is a whole number from 1, else 5; `orderAddress(req)` is the trimmed first `X-Forwarded-For` entry when `ON_RAILWAY`, else (or when that is empty) `req.socket.remoteAddress` (research R24; `clientAddress(req)` for sign-in stays as it is); `postOrder` passes it and answers `too_many_orders` with `429`; the log line stays `method route-pattern status`. Makes T303 pass. *`orderAddress` is replaced by `clientAddress` in T334 (analyze H1, 2026-12-01).*
- [X] T309 [A3] In `public/js/menu-page.js`, per `contracts/cart-module.md` "How MenuPage uses it on Place order": a `429` with `reason` `too_many_orders` calls `cart.unlock()` and shows "Too many orders from this connection. Try again in a few minutes." in the refusal alert, announced; any other `429` stays in "any other answer". Makes T304 pass.

### The last X-Forwarded-For entry (analyze H1, 2026-12-01)

- [X] T333 [A3] In `test/a3-order-limit.test.js` (FR-A3-31, research R24), the test first: rename the FR-A3-31 test to "behind Railway the last X-Forwarded-For entry is the address"; on the Railway server, 5 orders with `X-Forwarded-For: 192.0.2.{i}, 203.0.113.7` (a different fake first entry each time, `i` from 1 to 5) get `200`, a 6th new submission with `192.0.2.99, 203.0.113.7` gets `429 {"reason":"too_many_orders"}`, and one with `192.0.2.1, 198.51.100.9` gets `200`; the part without Railway stays as it is. In SC-010, send `10.0.0.1, {address}` so each of the 3 addresses is the last entry. FR-A3-33 still searches for `203.0.113.7` and `198.51.100.9`. Run it and see it fail: today the 6th order with a new fake first entry gets `200`.
- [X] T334 [A3] In `src/server.js` (research R24): delete `orderAddress(req)` and its comment, and have `postOrder` pass `clientAddress(req)` (002 research R3), so orders and sign-in read the same last entry. Nothing else changes. Makes T333 pass; `npm test` still passes every 002 sign-in test.

### X-Real-IP, the address Railway sets (live check 2026-12-02)

- [X] T336 [A3] The test first (FR-A3-31, research R24). In `test/helpers.js`, `placeOrder` and `signIn` send `address` as `X-Real-IP`, and a new `forwardedFor` option sends a fake `X-Forwarded-For`. In `test/a3-order-limit.test.js`, rename the FR-A3-31 test to "behind Railway the X-Real-IP header is the address"; on the Railway server (`env: { RAILWAY_ENVIRONMENT_NAME: 'test' }`), 5 orders with `X-Real-IP: 203.0.113.7` and a different fake `X-Forwarded-For` each time (`192.0.2.{i}`, `i` from 1 to 5) get `200`, a 6th new submission with `X-Real-IP: 203.0.113.7` and `X-Forwarded-For: 192.0.2.99` gets `429 {"reason":"too_many_orders"}`, and one with `X-Real-IP: 198.51.100.9` gets `200`. Without that variable, 5 orders each with a different fake `X-Real-IP` and a different fake `X-Forwarded-For` get `200` and the 6th gets `429`, because only the connection counts. In SC-010, send each of the 3 addresses as `X-Real-IP`, with a fake `X-Forwarded-For`. FR-A3-33 still finds neither `203.0.113.7` nor `198.51.100.9` in the bytes of `mesa.sqlite` or `mesa.sqlite-wal` or in the server's `output()`. Run it and see it fail: today the 6th order with a new fake `X-Forwarded-For` gets `200`. 002's T337 adds the sign-in test.
- [X] T338 [A3] In `src/server.js` (research R24, 002 research R3): `clientAddress(req)` reads the trimmed `X-Real-IP` header when `ON_RAILWAY`, else (or when it is missing or empty) `req.socket.remoteAddress`, for both the order limit and the sign-in limit; `X-Forwarded-For` isn't read. Nothing else changes. Makes T336 and 002's T337 pass; `npm test` still passes.
- [X] T310 [P] Update `docs/project2/diagrams/03-class.mmd` and the A1 and A3 diagrams per research R25 (`OrderLimit` with `allows`, `record` and `forget`, `OrderingController --> OrderLimit`, `placeOrder(submissionId, items, address)`, the `429 too_many_orders` refusal in `A3-place-order` or as a **Not drawn** line, and the photo or placeholder as a **Not drawn** line under `A1-browse-menu` in `diagrams/README.md`), render them with `npx @mermaid-js/mermaid-cli@12.2.0`, and check that no two lines cross, by eye and with the segment-pair script from 004 research R15. No new diagram file. Done 2026-12-02: `03-class`, `A1-browse-menu` and `A3-place-order` rendered and looked at; `03-class` has no crossings (research R25); the `429` is a **Not drawn** line.

### Messages in the phone cart (screen-reader check 2026-12-03)

The automated screen-reader check on 2026-12-03 read Chrome's accessibility tree. It found that `#announce` sits outside `dialog#cart-dialog`, so while the phone cart is open Chrome hides it (`activeModalDialog`) and nothing written to it is announced. FR-AX-02 already asks for these messages, so no requirement changes. It is not a VoiceOver pass: T275a in 005 still checks the cart by ear.

- [X] T339 The test first (FR-AX-02 at 390 px, research R10). In `test/browser/menu-page.test.js`, add `FR-AX-02 at 390 the open phone cart exposes the cart total, a refused quantity, the menu changes, "Placing your order…" and the confirmation to screen readers`: at 390, with the stored Chicken casado cart at ₡4,000 that the Menu changed (conflict) state uses, open View cart, set the quantity to 2, then to 1.5, press Place order and get the menu changes, then press it again with the answer held, then let it go. After each step, Chrome's accessibility tree (`Accessibility.getFullAXTree` over CDP) has a polite live region that is not ignored with that step's text: "Cart total ₡8,000", "Enter a whole number from 1 to 99", the menu changes as `#announce` has them, "Placing your order…", and "Order #{n} placed. Status Received. Pay at pickup.". Run it and see it fail: today Chrome ignores `#announce` while the cart is open.
- [X] T340 In `public/index.html` and `public/js/menu-page.js` (research R10): a polite live region (`div.vh` with `aria-live="polite"`) inside `dialog#cart-dialog`. `announce(text)` writes to `#announce` as before and, while a dialog is open, to that dialog's region too. The region is emptied when the cart closes, so an old message is not read when it opens again. Nothing visible changes: every screenshot stays the same. Makes T339 pass.

### Focus after a refused order (screen-reader check 2026-12-03)

The automated screen-reader check on 2026-12-03 found that Place order is off while it waits and focus is moved only on a confirmation, so after "menu changed" at 1280 and at 390 (in the phone cart) focus had dropped to the page body. The code does the same after closed, too many orders and Not confirmed yet. A keyboard or screen reader user loses their place. FR-AX-01 and FR-AX-02 already cover this, so no requirement changes. Ian chose this fix on 2026-12-03, knowing that the focus ring then shows in 4 review screenshots at 390: Not confirmed yet, Menu changed (conflict), Refused: closed and Refused: too many orders. Their rows in 005's `screenshot-review.md` are written after he has looked at them, not in these tasks.

- [X] T345 The test first (FR-AX-01, research R18). In `test/browser/menu-page.test.js`, add `FR-AX-01 at {width} focus goes back to Place order after menu changed, Not confirmed yet and too many orders, and to the cart heading after closed`, at 1280 and at 390: with the stored Chicken casado cart at ₡4,000 that the Menu changed (conflict) state uses, press Place order and get the menu changes; press it again with the answer aborted (Not confirmed yet); again with a `429 too_many_orders`; and again with a `422 closed`, which turns Place order off. After the first three, `document.activeElement` is `#place-order`; after closed it is `#cart-heading`. Run them and see them fail: today focus is on the page body.
- [X] T346 In `public/js/menu-page.js` `placeOrder()` (research R18): after any answer but a confirmation, if focus is on the page body or on a control that is off, focus Place order, or the cart heading when Place order is off. The confirmation still focuses "Order #{n}" (T045b). No CSS changes. Makes T345 pass.

### Done gate for iteration 2

- [X] T311 [P] Add to `specs/001-customer-ordering/quickstart.md` section 2 the rows "Too many orders" (6 curl orders with new submission ids on a server started without `TEST_ORDER_LIMIT`, the 6th `429`; a resend of the 1st `200`; then `grep` the database file and the server log for `127.0.0.1` and find nothing) and "Order limit after a restart" (restart, a 6th order `200`), and to section 3 "Photos on the menu" (a photo saved in menu admin shows on `/` with its name read by VoiceOver; a dish with none shows the placeholder).
- [X] T312 Run `npm run test:browser` and check that `afterAll` finds all 21 menu states checked at 1280 and 390. Review the new screenshots (Dish without photo and Refused: too many orders) and every menu screenshot that now shows placeholders against the 005 visual checklist, and fix what fails. The reviewer then adds the 4 new review rows to `specs/005-design-system/screenshot-review.md` and updates the date of the menu review rows whose screenshots changed (Result `pass` rows only). The menu Open images now differ from their reference images, so the reviewer appends one new `approved` row with the new image's SHA-256 for menu Open at 1280 and one at 390; no existing `approved` row is changed. Only after those 2 rows exist, run `npx playwright test test/browser/menu-page.test.js --update-snapshots` once for the menu Open images, then `npm run test:browser` and `npm test` again and see `toHaveScreenshot` and `d6-screenshots` pass. The other 6 reference images must pass unchanged.
- [ ] T313 [P] Do the keyboard-only pass for the photo cards (Tab skips photos and placeholders, Add on a card with a photo works) and for the order limit refusal (the message is read, Place order is reachable) at 1280 and 390, and write the date and result as one more line in `specs/001-customer-ordering/status.md` for A1 and one for A3.
- [X] T314 Check that FR-A1-11 to FR-A1-14, FR-A3-28 to FR-A3-34, SC-001 and SC-010 each appear in at least one test name in this feature's own test files (the rule in T064, with `test/a3-order-limit.test.js` added to its list), list any gap with `grep`, and add the missing test.
- [ ] T315 Run the deploy on Railway and write the results in `specs/001-customer-ordering/status.md` (research R24): 5 orders from one computer, each with a different fake `X-Real-IP` and a different fake `X-Forwarded-For`, get `200`; the 6th, with another fake of each, gets `429` with the message on the page, and so does a 7th with no header of ours (FR-A3-31 takes `X-Real-IP`, the one Railway's proxy sets; a `200` means Railway lets the customer's `X-Real-IP` through, which opens 002's sign-in limit too, so it goes back to the spec's owner before the hand-in, and nothing is changed here); the Railway log lines show no address; after a redeploy a new order is accepted; a dish photo and a placeholder show on `/` from the Railway address only.

**Checkpoint**: `npm test` passes `a3-order-limit`, `sc-load` and every older test with the high test limit; all 21 menu states pass `checkState`; the menu Open reference images match their new approved rows and the other 6 match their old ones.

---

## Dependencies and execution order

### Phases

- **Setup (Phase 1)**: none. T002 to T004 in parallel after T001.
- **Foundational (Phase 2)**: after Setup; blocks every story. T005 first, then the tests T006 to T010 in parallel, then T011 → T012 → T013, then T014. T015, T016, T018, T019, T020 and T022 can run beside the DB work; T017 needs T015 and T016; T021 needs T018 to T020.
- **A1 (Phase 3)**: after Foundational.
- **A2 (Phase 4)**: `Cart` (T031, T033) needs only Foundational and can start beside A1. The page part (T032, T034, T035) needs A1's page (T029).
- **A3 (Phase 5)**: the API part (T036, T040 to T042) needs A1's controller (T027, T028). The Cart part (T037, T043) needs T033. The page part (T039, T044, T045) needs A2's page.
- **A4 (Phase 6)**: `menu-filter.js` (T046, T048) needs only Foundational and can start beside A1. The page part needs A1's page.
- **A5 (Phase 7)**: after A3, since it adds to `validate`, `createOrder` and `Cart`.
- **Polish (Phase 8)**: after every story.
- **Iteration 2 (Phase 9)**: after Phase 8. T298 and T299 first (T299 after 004's T282). Photos: T300 and T301 after 004's T285 to T288 and before 004's T291, seen failing; T305 any time; T306 after 004's T291. Order limit: T302, then T303 and T304 seen failing, then T307 → T308 → T309, then T333 seen failing → T334, then T336 (with 002's T337) seen failing → T338. Phone cart messages: T339 seen failing → T340. Focus after a refused order: T345 seen failing → T346. T310 any time. T311 to T315 last, T312 after every code task in this phase and in 004's M6.

### Story order

```text
Setup → Foundational ─┬─ A1 ──┬─ A2 page ── A3 page ─┐
                      │       ├─ A3 API ─────────────┼─ A5 ── Polish
                      │       └─ A4 page ────────────┘
                      ├─ A2 Cart module ── A3 Cart part
                      └─ A4 menu-filter
```

### Within each story

- The test tasks come first, are run, and fail before the code task that makes them pass.
- Store → controller → route → page module → page CSS.
- `test/browser/menu-page.test.js`, `public/js/menu-page.js`, `public/index.html` and `public/css/menu.css` are shared by every story, so tasks on them never run in parallel with each other.

## Parallel examples

### Foundational

```text
T006 test/setup.test.js   T007 test/a4-search.test.js   T008 test/a5-stock-season.test.js
T009 test/privacy-stack.test.js   T010 test/d1-tokens.test.js
then, beside the DB work: T015 tokens.css   T016 parts.css   T018 states.js   T019 checks.js   T020 data-sets.js   T022 usability-procedure.md
```

### A1

```text
T023 test/a1-menu.test.js   T024 test/sc-load.test.js
T026 public/js/format.js    T030 public/css/menu.css (beside T027 to T029)
```

### A2 and A4 module work beside A1

```text
T031 test/a2-cart.test.js → T033 public/js/cart.js
T046 test/a4-search.test.js → T048 public/js/menu-filter.js
```

### A3

```text
T036 test/a3-place-order.test.js   T037 test/a2-cart.test.js   T038 test/privacy-stack.test.js
T043 public/js/cart.js (beside T040 to T042 on the server)
```

### A5

```text
T051 test/a5-stock-season.test.js   T052 test/a3-place-order.test.js   T053 test/a2-cart.test.js
T057 public/js/cart.js   T058 public/js/format.js (beside T055 and T056 on the server)
```

### Iteration 2

```text
T299 states.js + 005 spec   T301 test/sc-load.test.js   T303 test/a3-order-limit.test.js
T305 public/img/icons/dish.svg   T307 src/ordering/order-limit.js   T310 diagrams   T311 quickstart.md
T333 test/a3-order-limit.test.js   T334 src/server.js
T336 test/helpers.js + test/a3-order-limit.test.js   T338 src/server.js
T339 test/browser/menu-page.test.js   T340 public/index.html + public/js/menu-page.js
T345 test/browser/menu-page.test.js   T346 public/js/menu-page.js
```

## Implementation strategy

### MVP first (A1 to A3, all P1)

1. Phase 1 and Phase 2. Stop and check: setup twice, `npm test`, headers on `/`.
2. A1. Stop and check: the menu and the open or closed message at the four edge times.
3. A2. Stop and check: the check values and the refused quantities.
4. A3. Stop and check: quickstart section 2. This is the MVP: a guest can place one real pickup order, exactly once.

A1 alone is a first demo: it already replaces the printed menu.

### Then the P2 stories

5. A4 (search and tags), checked on its own with `a4-search` and its two states.
6. A5 (stock and seasons), checked with `a5-stock-season` and the stock refusals.
7. Polish and the done gate, then 002 to 005 build on the same server, database, harness and design files.
8. Iteration 2 (Phase 9): the order limit can ship on its own (T302 to T304, T307 to T309); the photos wait for 004's M6 routes and then replace 004's "no photo, no space" card with the placeholder.

## Notes

- The long-text set (005 FR-D6) can't be built until 004's `POST /api/staff/menu` exists, so in this feature the menu states run with the demo set only; 004 or 005 adds `longTextSet` and the second loop pass.
- Tests that need other values (stock 0, a past end date, a renamed T1) change the temporary DB through `openDb` from `test/helpers.js`, never the seed.
- Commit after each task or each red-green pair.
