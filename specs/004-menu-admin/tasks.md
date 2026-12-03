---

description: "Task list for 004 Menu Admin, built after 003 Order Tracking"
---

# Tasks: Menu Admin

**Input**: Design documents from `specs/004-menu-admin/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/menu-admin-api.md](contracts/menu-admin-api.md), [quickstart.md](quickstart.md). 001 to 003 are done: the server, the SQLite file with migration steps 1 and 2, setup with the staff accounts, `src/time.js`, the test clock, `test/helpers.js` with the staff and tracking helpers (`signIn`, `staffFetch`, `assertStaffOnly`, `placeTracked`, `moveOrder`, `trackFetch`), `normalize` and `filterMenu` in `public/js/menu-filter.js`, `formatColones` in `public/js/format.js`, 001's stale-cart checks (`renamed`, `contains_nuts`, `lost_tag`), every shared part in `public/css/parts.css` except the checkbox and Yes or No choice, and the browser harness with 55 states ([../001-customer-ordering/tasks.md](../001-customer-ordering/tasks.md) T001 to T064, [../002-staff-orders/tasks.md](../002-staff-orders/tasks.md) T065 to T124, [../003-order-tracking/tasks.md](../003-order-tracking/tasks.md) T125 to T171). The shared design files follow [../005-design-system/contracts/tokens-and-parts.md](../005-design-system/contracts/tokens-and-parts.md), [layouts.md](../005-design-system/contracts/layouts.md) and [browser-checks.md](../005-design-system/contracts/browser-checks.md).

**Tests**: Required. Constitution I says the test for a requirement comes before its code. Each test name starts with its ID, for example `FR-M5-08 two saves on the same version save exactly one` (plan, Test Plan). Write the test, run it, **see it fail**, then write the code until it passes. A test task always comes before the code task for the same requirement. A test goes in the phase whose code first makes it pass, so a few IDs from one story are tested in another story's phase (for example `FR-M4-13` in M2, where the `/api/staff/menu/{code}` path is first built). Each such test is named in that phase.

**Organization**: The task IDs go on from 003's last task (T171), so this list starts at T172. Phase 1 checks the starting point. Phase 2 adds what every menu admin story needs: migration step 3, `version` in `readMenu()`, the test helpers, the shared 2-second loop, and the menu admin rows in the browser harness. Then there is one phase per story, in the spec's priority order: M1, M2 and M5 (P1), then M3 and M4 (P2). M2 to M5 all go through the one save route (research R3), so each story adds its fields and checks to it. Each story has its own test file and a checkpoint where it can be checked on its own.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: can run in parallel (a different file, and no dependency on a task that isn't done)
- **[M1]…[M5]**: the story from spec.md (User Story 1 to 5 = Story M1 to M5). Setup, Foundational and Polish tasks have no story label.
- Paths are from the repository root: `src/`, `public/`, `test/` (plan, Project Structure).

---

## Phase 1: Setup (the starting point)

**Purpose**: Make sure 001 to 003 are really finished before anything is added to them.

- [ ] T172 Check the starting point in `test/`: on this branch, `npm run setup` then `npm test` and `npm run test:browser` pass with 001's, 002's and 003's suites, and `PRAGMA user_version` in `data/mesa.sqlite` is 2. If anything fails, fix it under 001, 002 or 003 first.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Migration step 3, the dish version in every dish read, the helpers every menu admin test uses, the 2-second loop shared with the board, and the menu admin loop in the browser harness.

**⚠️ CRITICAL**: No story work starts until this phase is done.

### Test harness and tests first

- [ ] T173 Extend `test/helpers.js` (research R14): `setDish(server, code, values)` writes the given `Dish` columns through `openDb` (JSON for `ingredients` and `tags`, `0`/`1` for `available` and `containsNuts`) for the states the seed doesn't have; `readDish(server, code)` returns the row with `version`; `readChanges(server, code)` returns the dish's `DishChange` rows by `id`; `orderSnapshot(server)` returns every `"Order"`, `OrderLine`, `StatusChange` and `ProblemNote` row; `assertStaffOnly` also checks that every `Dish` row and the `DishChange` row count are the same before and after.
- [ ] T174 [P] Update `test/setup.test.js`: after `runSetup`, `PRAGMA user_version` is 3, the `DishChange` table exists, every seed dish has `version` 1 in the table and in `RestaurantStore.readMenu()`, and a second `runSetup` leaves `user_version` at 3 and every version at 1; a file left at step 2 with one placed order (run the step 1 and 2 migrations only, then `POST /api/orders`) keeps its order and dishes after step 3. 001's and 002's setup checks stay as they are. See it fail.
- [ ] T175 [P] Write the schema tests at the top of `test/m5-history-conflict.test.js`: a `DishChange` row with `field` `'colour'` is refused by the `CHECK` and each of the ten allowed fields is accepted; an unknown `dishCode` or `employeeId` is refused by its foreign key; a second row with the same `(dishCode, version, field)` is refused by the `UNIQUE`; an `added` row with `oldValue` and `newValue` `NULL` is accepted; `Dish.version` can't be set to `NULL`. See them fail.

### Database and shared code

- [ ] T176 Add migration step 3 to the `MIGRATIONS` array in `src/db.js`, after step 2 and in its own transaction (001 R6), with the SQL in `data-model.md` "Migration step 3": `data-model.md` `Dish.version`; `DishChange.id`, `DishChange.dishCode`, `DishChange.field`, `DishChange.oldValue`, `DishChange.newValue`, `DishChange.employeeId`, `DishChange.changedAt`, `DishChange.version` and the `UNIQUE (dishCode, version, field)`. No data step: the column default gives the seed dishes version 1. Makes T175 and the table part of T174 pass.
- [ ] T177 In `RestaurantStore.readMenu()` in `src/data/restaurant-store.js`, return `version` as a number with each dish (`data-model.md` `Dish.version`). `OrderingController.getMenu()` stays as it is, so customers never get it (research R12). Makes T174 pass.
- [ ] T178 [P] Move the 2-second loop out of `public/js/staff-page.js` into `public/js/poll.js` (research R11): `poll(url, { onData, onStale, onSignedOut })` asks `url` 2 s after the last answer ends, with `AbortSignal.timeout(5000)`, calls `onData(body)` on `200`, `onStale()` on a failed or late answer, `onSignedOut()` on `401` and then stops, and returns `stop()`. The board, the open order panel and the problems list use it. Change nothing the board does: 002's and 003's tests stay green with no change to them.
- [ ] T179 [P] Add the 23 menu admin rows to `STATES` in `test/browser/states.js`, at the end, after the staff rows (the order is menu, tracking, staff, menu admin, as in `../005-design-system/data-model.md` "States registry"), in the order of the spec's Screen States table (Sign in, Sign-in ended, Loading, List error, No dishes, List, On sale, Sold out, marked, Sold out, 0 left, Ended, Stale, Edit form, Add form, Back in stock, 0 left, Saving, Saved, Refused, Stock changed by orders, Remove nuts warning, Remove vegan too, Still marked sold out, Conflict, History), `page: 'menu-admin'`, `key: true` only for List. That makes the 78 entries in `../005-design-system/data-model.md` "States registry".
- [ ] T180 Create `test/browser/menu-admin-page.test.js` with the loop from browser-checks.md "How a page test uses them": `beforeAll` starts one server at `MOMENT` with `test/helpers.js` and runs `demoSet`; a `reach` map from state name to setup function, empty for now; one test per menu admin state × `WIDTHS` that calls `reach[state]` then `checkState(page, { page: 'menu-admin', state, width, set: 'demo' })`; `afterAll` fails if any menu admin state in `STATES` was never checked. Run `npm run test:browser` and see the 46 menu admin state tests fail.

**Checkpoint**: `npm run setup` twice gives `user_version` 3 and leaves the versions at 1; `npm test` passes `setup`, the schema tests and 001 to 003's suites (the board on `poll.js`); the menu admin loop runs and fails only on unreached states.

---

## Phase 3: Story M1 - Sign in and see the whole menu (Priority: P1) 🎯 MVP

**Goal**: Luis, signed in on the board, opens Menu and sees every dish (on sale, sold out, and ended) in name order, with every field, its status and why, and its end date. The list updates every 2 seconds and shows "Updates stopped" when a check fails. Without a valid sign-in he gets the board's sign-in screen and no dish data.

**Independent Test**: Quickstart section 2 rows "No sign-in" and "The list"; in the browser, open `/staff/menu` signed out (it goes to the board's sign-in and back), compare each row with the stored dish for every seed state, place an order and watch the stock drop within 5 s, abort the polls and see "Updates stopped".

### Tests for M1 (write first, see them fail)

- [ ] T181 [P] [M1] Write `test/m1-list.test.js` (plan Test Plan, `contracts/menu-admin-api.md` "GET /api/staff/menu") with the server clock at `2026-11-29T17:00:00Z`: `FR-M1-01` a cookie from `POST /api/staff/sign-in` gets `200` on `GET /api/staff/menu`; `FR-M1-02` and `SC-002` `assertStaffOnly` on `GET /api/staff/menu`, plus `401 {"reason":"signed_out"}` with no `dishes` key at 8 h after sign-in (`clock.advance`) and for an employee set to `onStaff = 0`; `FR-M1-03` luis and elena get the same answer; `GET /staff/menu` serves the page with 001's headers and no dish data, with no sign-in; `FR-M1-05` all 12 seed dishes are listed, including M3 (marked sold out), S1 at stock 0 and D3 with `endDate` `2026-11-27` (both set with `setDish`), and after M1 is renamed "Chícken casado" and S2 "cheese empanada" with `setDish` the order follows `localeCompare(…, 'en', { sensitivity: 'base' })`; `FR-M1-06` each dish has exactly the keys of the contract's dish object, with values equal to the stored row, and `soldOutWhy` is `"staff"` for M3, `"empty"` for S1 at 0, `"both"` for a dish with `available = 0` and stock 0, and `null` for M1; `FR-M1-07` `today` is `"2026-11-29"`, `ended` is `true` for an end date of 27 Nov and `false` for 29 Nov, and `updated` is the server clock as a `Time`. See them fail.
- [ ] T182 [P] [M1] Write `test/sc-menu-admin-load.test.js` (research R14): fill the menu to 100 dishes through `openDb` for now (T213 switches to the add route), run 10 signed-in pollers on `GET /api/staff/menu` every 2 s, and check `SC-001` p95 of `GET /staff/menu` and of the list under 2 s, and `FR-M1-08` that the stock taken by an order placed with `placeTracked` shows in every poller within 5 s. Local server from `test/helpers.js` only until T213. See it fail.
- [ ] T183 [P] [M1] Add the M1 checks to `test/browser/menu-admin-page.test.js`: `FR-M1-02` a fresh context on `/staff/menu` ends on `/staff#menu` with the board's sign-in screen, and signing in as luis brings it back to `/staff/menu`; after `context.clearCookies()` the next poll goes to `/staff#menu-ended`, which shows "Your sign-in ended. Sign in again."; `FR-M1-04` the board has a Menu link to `/staff/menu` and menu admin a Board link to `/staff`; `FR-M1-05` and `FR-M1-06` the Chicken casado row shows its name, description, ingredients, "₡4,500", the tags "gluten free" and "nut free", "On sale · 40 left" and "No end date", the Fish casado row shows "Sold out · marked by staff · 20 left", and the Horchata row "Contains nuts"; `FR-M1-07` D3 with a past end date (`setDish`) shows "Ended {date} · hidden from customers"; `FR-M1-08` an order placed with `placeTracked` lowers the row's stock within 5 s with no action; `FR-M1-09` with `page.route('**/api/staff/menu', r => r.abort())`, and again with a poll that never answers, "Updates stopped. Last update {time}" shows within 5 s with the list kept, and it clears after the next poll that works; `FR-AX-03` the warning and its clearing are announced in the polite region; `FR-AX-04` sold out, ended, "Contains nuts" and every tag are in text; and `reach` entries for Sign in, Sign-in ended, Loading (hold the first `GET`), List error (fulfil it with `500`), No dishes (fulfil it with `dishes: []`), List, On sale, Sold out, marked (M3), Sold out, 0 left (S1 at 0 with `setDish`), Ended and Stale.

### Implementation for M1

- [ ] T184 [M1] Write `MenuAdminController` in `src/menu-admin/menu-admin-controller.js` (plan Class to module map), built with `{ restaurantStore, orderStore, now, timeZone }`: `listDishes()` returns `{ updated, today, dishes }` with `updated` from `time()` and `today` from `todayIn()` in `src/time.js`, and the dishes from `readMenu()` in name order, each built key by key in the order of the contract's dish object by one `dishView(dish, today)` helper that the later save answers reuse, with `soldOut`, `soldOutWhy` and `ended` per `data-model.md` "Derived, never stored".
- [ ] T185 [M1] Add to `src/server.js` (research R1): `GET /staff/menu` serves `public/staff-menu.html` the way `/staff` serves its page, and `GET /api/staff/menu` → `listDishes()` behind 002's session check, with no new check code. Build `MenuAdminController` with the stores, the server clock and the zone from `readRestaurant()`. Makes T181 and T182 pass.
- [ ] T186 [P] [M1] In `public/staff.html` and `public/js/staff-page.js` (research R1): add the Menu link to the staff nav per `../005-design-system/contracts/tokens-and-parts.md`; after a good sign-in, go to `/staff/menu` when `location.hash` starts with `#menu`; for `#menu-ended`, show "Your sign-in ended. Sign in again." on the sign-in card.
- [ ] T187 [M1] Write `public/staff-menu.html` and `public/js/menu-admin-page.js` (`MenuAdminPage`, the only menu admin module that touches `document` and `fetch`; research R11, R13): the shell like `staff.html` with `/css/menu-admin.css` after `parts.css`; the staff header with Board, Menu (`aria-current="page"`) and Sign out; the heading row with `p.fresh` "Last update {label}" and Add dish (`btn-primary`, wired in M4); one polite region and one `role="alert"` region; `poll('/api/staff/menu', …)` from `poll.js`; the Loading block, the error block "The menu could not load" with Try again, and the empty block "No dishes yet" with Add dish; a `<ul>` with one row per dish of labelled values: the name with its `.tag`s, `.nuts` and the `dish-label` from `data-model.md` "Dish status shown to staff", the description, the ingredients joined with ", ", the price with `formatColones`, "{n} left", and "Ends 30 Nov", "No end date" or "Ended 27 Nov · hidden from customers" from the `YYYY-MM-DD` string with `Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })` (research R10); "Updates stopped. Last update {label}" at the top of the content while stale, the list kept; on `401` go to `/staff#menu`, or `/staff#menu-ended` once a list has loaded; Sign out posts `POST /api/staff/sign-out` and goes to `/staff`; announce the warning and its clearing. Every server text goes in with `textContent`.
- [ ] T188 [P] [M1] Create `public/css/menu-admin.css` with the heading row, the rows of labelled values at 1280 and one card per dish under `60em`, per `../005-design-system/contracts/layouts.md` "Menu admin `/staff/menu`", using only tokens. Makes T183 pass with T187.

**Checkpoint**: `npm test` passes `m1-list` and `sc-menu-admin-load`; the 11 M1 states pass `checkState` at 1280 and 390; quickstart section 2's "No sign-in" and "The list" rows work with curl. This is the MVP: staff see the whole menu as it is stored, and nobody else sees it.

---

## Phase 4: Story M2 - Mark sold out, back in stock, and set the stock (Priority: P1)

**Goal**: One press marks a dish sold out or back in stock. Staff set the stock by hand from 0 to 999, and 0 is sold out for customers. A typed count is refused when orders took some since it was loaded, and the employee sees how many. This phase builds the one save route that M3 to M5 extend.

**Independent Test**: Quickstart section 2 rows "Mark sold out", "Bad stock" and "Stock taken by an order"; reload `/api/menu` after each change; in the browser, mark sold out and back in stock with one press each, type bad counts, and place an order while the stock field is open.

### Tests for M2 (write first, see them fail)

- [ ] T189 [P] [M2] Write `test/m2-stock.test.js` (`contracts/menu-admin-api.md` "POST /api/staff/menu/{code}", research R3 to R6) at `2026-11-29T17:00:00Z`: `FR-M2-01` `{ version: 1, changes: { available: false } }` on D2 answers `200` with `available: false`, `stock: 50` and `version: 2`; `FR-M2-02` `{ available: true }` then clears it; `FR-M2-03` on a dish set to `available = 0` and stock 0, `{ available: true }` alone gets `422` `errors.stock` `stock_required` and saves nothing, and `{ available: true, stock: "15" }` with `stockSeen: 0` saves both with one new version; `FR-M2-04` `"0"`, `"999"` and `" 12 "` are saved as numbers; `FR-M2-05` `"-1"`, `"1.5"`, `"abc"`, `"1000"` and `""` get `422` `stock_format` and leave the row as it was; `FR-M2-06` and `SC-007` after stock `"0"` on M1, the next `/api/menu` has M1 `soldOut: true` and the list has `soldOutWhy: "empty"` with `available` still `true`; `FR-M2-07` stock `"20"` on M3 is saved and `available` stays `false`; `FR-M2-08` with S1 read at stock 3, `placeTracked` with 2 × S1, then stock `"10"` with `stockSeen: 3` gets `409 {"reason":"stock_changed","ordered":2,"left":1,"dish":{…}}` and nothing is saved; `FR-M2-09` the same with `stockSeen: 1` is saved; `FR-M5-12` Mark sold out on S1 after an order took some is saved with no `stockSeen`, because the stock isn't checked when it isn't sent; `FR-M5-14` `{ available: true }` on an on-sale dish and `{ stock: "40" }` on M1 at 40 answer `200` with the version unchanged; `FR-M4-13` `DELETE`, `PUT` and `PATCH` on `/api/staff/menu` and `/api/staff/menu/M1`, with a cookie and `Origin`, get `405` and every `Dish` row stays; `SC-009` 100 runs of "read the stock, place 1 with `placeTracked`, save a count with the stock read" all get `stock_changed` with the new count, and 100 runs of an order and a count sent at once with `Promise.all` end either with the count saved and then lowered by the order, or with `stock_changed` and the order's stock, never with the typed count over an accepted order; `400 bad_request` for a `version` of `"1"` or `1.5`, `changes` not an object, an unknown field, `available: "false"`, `stock: 15`, and `stock` without a whole-number `stockSeen`; `404 not_found` for `X9`. See them fail.
- [ ] T190 [P] [M2] Add `POST /api/staff/menu/D2` with `{ version: 1, changes: { available: false } }` to `test/m1-list.test.js`: `FR-M1-01` and `FR-M1-03` luis's and elena's cookies both save; `FR-M1-02`, `FR-M1-10` and `SC-002` `assertStaffOnly` on it (no session, ended, signed out, no `Origin`, `Origin: https://evil.example`: `401` or `403` and every `Dish` row unchanged).
- [ ] T191 [P] [M2] Add the save half of `FR-M1-08` to `test/sc-menu-admin-load.test.js`: with the 10 pollers running, a stock save by elena shows in every poller within 5 s.
- [ ] T192 [P] [M2] Add the M2 checks to `test/browser/menu-admin-page.test.js`: `SC-008` Mark sold out on an on-sale row and Back in stock on M3 (stock above 0) are one press each, open no form and send one `POST` (counted with `page.on('request')`); `FR-M2-03` Back in stock on a dish at 0 opens "How many are left?" in the row with a stock field, Save and Cancel, `0` there shows the `stock_required` text, and `15` puts the dish on sale; `FR-M2-05`, `FR-M4-11` and `FR-AX-02` `1.5` in a row's stock field shows "Enter a whole number from 0 to 999" under it, with `aria-invalid` and `aria-describedby`, the typed `1.5` kept and focus on the field; `FR-M2-07` a count saved on M3 shows "Still marked sold out. Press Back in stock to sell it."; `FR-M2-09` with an order placed after the field opened, Save shows "1 were ordered since you opened this. {n} left now." and the field holds {n}, and Save again saves it; `FR-M1-08` elena's Mark sold out through the API shows in luis's list within 5 s; the edge case "the dish changes while its form is open": a poll while the stock field is open keeps the typed text; the edge case "sign-in ends while a change is on its way": a `POST` answered `401` goes to `/staff#menu-ended`, and after signing in again no `POST` is sent; `FR-AX-03` Saved and the "Still marked sold out" note in the polite region, refusals and the stock message in the alert region; `FR-AX-01` mark sold out, back in stock and set the stock with the keyboard only; and `reach` entries for Back in stock, 0 left, Saving (hold the `POST`), Saved, Refused, Stock changed by orders and Still marked sold out.

### Implementation for M2

- [ ] T193 [P] [M2] Add `updateDish(code, version, values, employee, at)` to `RestaurantStore` in `src/data/restaurant-store.js` (research R4): one `UPDATE Dish SET <a column per key of values>, version = version + 1 WHERE code = ? AND version = ?` (`data-model.md` `Dish.version`), with lists as JSON and booleans as `0`/`1`, that throws unless exactly 1 row changed. `employee` and `at` are for the history rows M5 adds.
- [ ] T194 [M2] Add to `MenuAdminController` in `src/menu-admin/menu-admin-controller.js` (research R3, R4, R6): a shape check that knows `available` (boolean) and `stock` (string) for now, `version` a whole number, `changes` an object, and `stockSeen` a whole number when `stock` is sent, else `bad_request`; `checkDish(dish, changes, today)`, exported and pure, returning `{ values, errors }` with `stock` per `data-model.md` `Dish.stock` (trimmed, `^\d+$`, 0 to 999, else `stock_format`), `available` per `data-model.md` `Dish.available` (`stock_required` on `stock` only when `changes` sets `available` to `true` and the stock after the save is 0; a save that only sets the stock, including `"0"` on a dish on sale, is never refused for it, per T189's `FR-M2-04` and `FR-M2-06`), and every parsed value equal to the stored one dropped; `saveDish(code, version, stockSeen, changes, employee)` with the shape check first, then in one `OrderStore.transaction`: `readMenu()` → `not_found`; `checkDish` → `invalid` with `errors`; `stock` in `values` and the stored stock not `stockSeen` → `stock_changed` with `ordered`, `left` and the dish; nothing in `values` → the dish; else `updateDish(code, <the stored version>, values, employee, now)` and the dish read again with `dishView`. The sent `version` is compared in M5.
- [ ] T195 [M2] Add `POST /api/staff/menu/{code}` to `src/server.js`: match `^/api/staff/menu/([^/]+)$`, read the body with 001's body reader, pass the session's employee (never one from the body) to `saveDish`, and answer `200`, `400`, `404`, `409` or `422` with the bodies in the contract. Makes T189, T190 and T191 pass.
- [ ] T196 [M2] In `public/js/menu-admin-page.js` (research R5, R13): Mark sold out on an on-sale row and Back in stock on a sold-out row with stock above 0, each one `POST` of `{ version, changes: { available } }` with no form; Back in stock at 0 opens the "How many are left?" step in the row (a stock field, Save and Cancel) that sends `available` and `stock` together; the row's stock field (`<input inputmode="numeric">` with a visible label and Save) keeps the `version` and `stockSeen` of the answer it opened with, and polls don't touch it while it is open; Save busy with "Saving…" while the `POST` runs; on `200`, draw the row and say "Saved", plus "Still marked sold out. Press Back in stock to sell it." when the stock was saved, the stock is above 0 and `available` is `false`; on `422`, the error text from the contract's `errors` table under the field with `aria-invalid` and `aria-describedby`, the typed text kept and focus on the first refused field; on `409 stock_changed`, "{ordered} were ordered since you opened this. {left} left now." under the field, the field set to `left` and `stockSeen` to `left`; on `401`, go to `/staff#menu-ended` and send nothing again. Every server text with `textContent`.
- [ ] T197 [P] [M2] Add the row actions, the stock field with Save, the Back in stock step and the messages under the stock field to `public/css/menu-admin.css` per `../005-design-system/contracts/layouts.md` "Menu admin `/staff/menu`" (state notes), using only tokens. Makes T192 pass with T196.

**Checkpoint**: `npm test` passes `m2-stock` and the new `m1-list` and `sc-menu-admin-load` checks; the 6 M2 states pass `checkState`; quickstart section 2's "Mark sold out", "Bad stock" and "Stock taken by an order" rows work with curl. Two people saving the same dish still both win until M5.

---

## Phase 5: Story M5 - See who changed a dish, and edit safely at the same time (Priority: P1)

**Goal**: Every saved field writes one history entry with the old and new values, the employee from the sign-in and the time, and the dish history shows them newest first. A save on an old version is refused with who changed what and when, the employee's typed value stays, and two saves at once never both win.

**Independent Test**: Quickstart section 2 row "Same version again"; make every change M2 offers and read each dish's history; send two saves on the same version 100 times and check one `200`, one `409` and one history entry each time; in the browser, open a dish in two profiles and save in both.

### Tests for M5 (write first, see them fail)

- [ ] T198 [P] [M5] Add the M5 tests to `test/m5-history-conflict.test.js` (`contracts/menu-admin-api.md` "GET /api/staff/menu/{code}/history" and the `409 conflict`, research R4, R9): `FR-M5-01` and `SC-006` Mark sold out, Back in stock, a stock count, and Back in stock at 0 with a count each write one `DishChange` per changed field, read with `readChanges`, with `field`, `oldValue` and `newValue` as JSON (`true` → `false`, `8` → `0`), `employeeId` luis's from the session, `changedAt` the server clock and `version` the dish's new version; `FR-M5-13` the two-field save writes two rows with one version, one employee and one time; `FR-M5-03` `GET /api/staff/menu/D2/history` lists them newest first, each `{ field, from, to, employee, time, version }` with `time.label` in restaurant time (`11:10` for `17:10Z`), a seed dish has no `added` entry, and an unknown code gets `404`; `FR-M5-04` after `npm run remove-staff -- elena`, the entries elena made still say "Elena"; `FR-M5-07` a save on version 1 after another save gets `409` and nothing is saved, and each saved change adds 1 to `version`; `FR-M5-09` the `409` holds `reason: "conflict"`, the current dish and `lastChange` `{ employee, time, changes: [{ field, from, to }] }` with every field of the last save, for a one-field and a two-field save; `FR-M2-08` another employee's stock save on the same version is a `conflict`, not `stock_changed`, because the version is checked first; `FR-M5-10` saving again with the version and stock from the `409` is checked again and saved; `FR-M5-08` and `SC-003` 100 times, luis's stock save and elena's Mark sold out on the same version with `Promise.all`: one `200`, one `409` whose `lastChange` names the winner, and one save's rows in `DishChange`; M5 scenario 6, 100 times, two Mark sold outs at once: the dish is marked once, one history entry, and the other's `lastChange` is `available` `true` → `false`; `FR-M5-05` and `SC-005` `orderSnapshot` before and after sold out, back in stock and stock changes is the same, and the order still reads the same on `GET /api/staff/orders/{number}` and `trackFetch`; `FR-M5-06` and `SC-004` after each saved change the very next `/api/menu` shows it and has no `version` key. See them fail.
- [ ] T199 [P] [M5] Add `GET /api/staff/menu/D2/history` to the access checks in `test/m1-list.test.js`: `FR-M1-01`, `FR-M1-03` both cookies get `200`; `FR-M1-02` and `SC-002` `assertStaffOnly` on it.
- [ ] T200 [P] [M5] Add the M5 checks to `test/browser/menu-admin-page.test.js`, with history rows written through `openDb` where a field has no control yet (002's precedent): `FR-M5-03` History on D2 opens a panel listing "Price ₡1,000 → ₡1,200, Luis, 11:10" and the routes' entries newest first, ending with "Added at setup", and focus goes back to the History button on close; `FR-M5-09` and `FR-M5-10` with luis and elena in two contexts on the same dish, elena saves stock 0, then luis's stock save shows "Elena changed this dish at {time}: stock 20 → 0" and the current values, his typed count stays in the field, no second `POST` goes out on its own, and Save again saves it; M5 scenario 6, both press Mark sold out on the same version (the second answer held with `page.route` until the first is saved): the second sees "Elena already marked it sold out at {time}"; `FR-AX-03` the conflict in the alert region; `FR-AX-01` open and close the history (Escape) with the keyboard only; and a `reach` entry for History.

### Implementation for M5

- [ ] T201 [P] [M5] In `src/data/restaurant-store.js` (research R4, R9): after the `UPDATE` in `updateDish`, insert one `DishChange` per key of `values` with `data-model.md` `DishChange.dishCode`, `DishChange.field`, `DishChange.oldValue` and `DishChange.newValue` (the stored and new values as JSON), `DishChange.employeeId` = `employee`, `DishChange.changedAt` = `at` and `DishChange.version` = the new version; add `readChanges(code)`, every row of the dish newest first by `id`, joined to `Employee.displayName`, with the values parsed from JSON.
- [ ] T202 [M5] In `src/menu-admin/menu-admin-controller.js`: in `saveDish`, after the dish is found and before `checkDish`, a sent `version` other than the stored one → `conflict` with the dish and `lastChange` (the `readChanges` rows whose `version` is the dish's current version, as one employee, one `Time` and their `changes`); pass the sent version to `updateDish`; add `getHistory(code)` → `not_found` or `{ code, entries }` with each `time` from `time()` in `src/time.js` (`data-model.md` "Derived, never stored" `lastChange`).
- [ ] T203 [M5] Add `GET /api/staff/menu/{code}/history` → `getHistory` to `src/server.js`, matching `^/api/staff/menu/([^/]+)/history$`, answering `200` or `404`. Makes T198 and T199 pass.
- [ ] T204 [M5] In `public/js/menu-admin-page.js` and `public/staff-menu.html` (research R9, R13): a History button per row that opens `dialog.panel` with the history read once, each entry "{Field} {from} → {to}, {employee}, {label}" with prices as `formatColones`, `available` as "Sold out" or "On sale", tags joined with ", ", `containsNuts` as "Contains nuts" or "No nuts warning", and an `endDate` of `null` as "No end date", the `added` entry as "Added, {employee}, {label}", and "Added at setup" at the end when there is none; focus back to the History button on close. On `409 conflict`: in the alert region, "{employee} changed this dish at {label}:" with each change "{field} {from} → {to}" on its own line, or "{employee} already marked it sold out at {label}" (or "back in stock") when every sent field already has the sent value in the `409`'s dish; draw the current values in the row, keep the typed values, take the new `version` and `stockSeen` from the `409`'s dish, and never resend on its own.
- [ ] T205 [P] [M5] Add the history list in the panel and the conflict message to `public/css/menu-admin.css` per `../005-design-system/contracts/layouts.md` "Menu admin `/staff/menu`" (state notes), using only tokens. Makes T200 pass with T204.

**Checkpoint**: `npm test` passes `m5-history-conflict`, with the 100 pairs; History passes `checkState`; quickstart section 2's "Same version again" row and section 3's two-profile stock conflict work. The fields from M3 and M4 join the history and conflicts in their own phases.

---

## Phase 6: Story M3 - Set or remove a seasonal end date (Priority: P2)

**Goal**: Staff set an end date of today or later, change it, or remove it, even after it has passed. Customers see the dish through the end of that day in restaurant time and not from the next day.

**Independent Test**: Quickstart section 2 row "Past end date"; set, change and remove end dates, then load `/api/menu` the day before, on and after the date in restaurant time, and search for the dish.

### Tests for M3 (write first, see them fail)

- [ ] T206 [P] [M3] Write `test/m3-end-date.test.js` at `2026-11-29T17:00:00Z` (`contracts/menu-admin-api.md`, research R10): `FR-M3-01` `endDate` `"2026-11-29"` (today) and `"2026-11-30"` are saved; `FR-M3-02` `"2026-11-28"` gets `422` `errors.endDate` `end_date_past` and nothing is saved, and on D3 with a passed end date (`setDish`), Mark sold out and a stock count are saved with the end date kept and no `end_date_past`; `FR-M3-03` on D3 after its date passed, moving it to `"2026-12-31"` and removing it (`null`) are both saved; `FR-M3-04` with D3 ending `"2026-11-30"`, `/api/menu` has D3 at `2026-12-01T05:59:00Z` (23:59 on 30 Nov in Costa Rica, through `clock.advance`) and not at `06:00:00Z`, and `filterMenu(dishes, 'piña', [])` on that answer is empty; `FR-M3-05` after the end date is removed, or moved to today, the next `/api/menu` has D3 again; `FR-M1-07` `ended` follows each change; `FR-M5-01` each end date save writes one `endDate` entry (`"2026-12-31"` → `null`); `FR-M5-05` `orderSnapshot` is the same after the end date changes; `400 bad_request` for `endDate` `20261130`, `"2026-02-30"` and `"30/11/2026"`, which the date input never sends. See them fail.
- [ ] T207 [P] [M3] Add the M3 checks to `test/browser/menu-admin-page.test.js`: `FR-M3-01` a row's Set end date opens a native `<input type="date">` with `min` and the default set to `today`, and Save shows "Ends {date}"; `FR-M3-02` a past day typed into the field shows "Pick today or a later date" under it with the typed day kept; `FR-M3-03` an Ended row has Change end date and Remove end date, and Remove shows "No end date"; `FR-AX-01` set, change and remove an end date with the keyboard only (arrow keys in the date field).

### Implementation for M3

- [ ] T208 [M3] In `src/menu-admin/menu-admin-controller.js` (research R6, R10): the shape check knows `endDate` (`null`, or a string that is a real `YYYY-MM-DD` day, else `bad_request`); `checkDish` parses it per `data-model.md` `Dish.endDate`, giving `end_date_past` when it is before `today`, and checks it only when it is sent. Makes T206 pass.
- [ ] T209 [M3] In `public/js/menu-admin-page.js`: the end date part of each row, with Set end date when there is none, Change end date and Remove end date when there is one, the date field with `min` and default `today` from the list answer, Save sending `{ version, changes: { endDate } }` and Remove sending `endDate: null`; refusals, conflicts and Saved go through M2's and M5's handling.
- [ ] T210 [P] [M3] Add the end date field and its actions in the row to `public/css/menu-admin.css` per `../005-design-system/contracts/layouts.md` "Menu admin `/staff/menu`", using only tokens. Makes T207 pass with T209.

**Checkpoint**: `npm test` passes `m3-end-date`; the Ended state shows its end date actions; quickstart section 2's "Past end date" row works with curl.

---

## Phase 7: Story M4 - Edit a dish and add new dishes (Priority: P2)

**Goal**: Staff change a dish's name, description, ingredients, price, tags and "Contains nuts" warning, and add new dishes, with every rule checked and every problem named next to its field. Placed orders keep their names and prices, and a stale cart is refused for a new nuts warning, a new name or a lost diet tag.

**Independent Test**: Quickstart section 2 rows "Price and description", "Taken name", "Add Gallo pinto", "The customer menu" and "Placed orders"; edit every field with valid and invalid values, add dishes, then check orders placed before on the board and the tracking page, and place an order with a stale cart.

### Tests for M4 (write first, see them fail)

- [ ] T211 [P] [M4] Write `test/m4-edit-add.test.js` at `2026-11-29T17:00:00Z` (`contracts/menu-admin-api.md`, research R6 to R8): `FR-M4-01` name, description, ingredients, price and tags each saved on M1; `FR-M4-02` the contract's Gallo pinto add answers `201` with every field, code `N13`, and `FR-M4-03` `available: true`, `version: 1`, `soldOut: false`, listed by name and last in `/api/menu`; an add with `stock: "0"` answers `201` with `available: true`, `stock: 0`, `soldOut: true` and `soldOutWhy: "empty"`, with no `stock_required` (data-model `Dish.stock`, 005's long-text `soldOut` dish in T221); `FR-M4-04` a name of spaces only gets `name_required`, 60 characters are saved and 61 get `name_too_long`, `" Gallo pinto "` is saved trimmed, and a description of 300 is saved and 301 gets `description_too_long`; `FR-M4-05` adding `"chicken casado "` or `"Chícken Casado"` and renaming S2 to either gets `name_taken`, and renaming M1 to `"CHICKEN CASADO"` is saved; `FR-M4-06` `"rice, , beans"` is saved as `["rice","beans"]`, `""` and `" , "` get `ingredients_required`, a 41-character piece gets `ingredient_too_long` and 40 is saved, and after adding "achiote" to M1, `filterMenu` on `/api/menu` finds M1 for "achiote"; `FR-M4-07` `"₡4,800"`, `"4,800"` and `"4800"` are saved as 4800, `"999,999"` is saved, and `"0"`, `"-1"`, `"4.5"`, `"48,00"`, `"abc"` and `"1,000,000"` get `price_format`; `FR-M4-08` `"nuts"` and `"Vegan"` get `tag_unknown`, and `["vegetarian","vegan"]` is stored as `["vegan","vegetarian"]`; `FR-M4-09` `containsNuts: true` on S2 (nut free), and an add with both, get `nut_free_and_nuts` on `tags` and `containsNuts`; `FR-M4-10` the warning is set and cleared on Gallo pinto; `FR-M4-14` and `SC-010` an add with no `containsNuts` gets `nuts_required` and saves nothing; `FR-M4-18` an add with vegan only, and taking vegetarian off S3, get `vegan_needs_vegetarian`; `FR-M4-11` one save with a bad name, price and ingredients lists all three in `errors`; `FR-M4-12` the description `<b>Hot</b>` comes back as typed from the list and `/api/menu`; `FR-M4-16`, `FR-M4-17` and `SC-011` with a cart that saw T1 as it was (name, price, `containsNuts` and tags as 001's `contracts/ordering-api.md` items carry them), after each admin change through the route, `POST /api/orders` gets `422 menu_changed` listing `contains_nuts` (with nut free removed, also `lost_tag`), `renamed` "Tres leches de coco", and `lost_tag` for vegetarian, and is accepted after a description change, an ingredients change, an added tag, and spicy added then removed; `FR-M5-01` each edited field writes one entry with JSON values (`4500` → `4800`, tag lists as lists); M5 scenario 8, price and description in one save on D2 give two entries with one version; `FR-M5-02` the add writes one `added` entry with `from` and `to` `null`, luis and the time; `FR-M5-11` 100 pairs of adds with the same name at once with `Promise.all`: one `201` and one `422 name_taken` each time, and one dish per name; M5 scenario 9, a price change on D3 with a passed end date is saved; M5 scenario 10, a description change on S1 after an order took 2 is saved with no `stockSeen` and the stock stays; `FR-M5-05` and `SC-005` after M1 is renamed "Casado de pollo" and set to ₡4,800, a demo order placed before still reads "Chicken casado", 4500 and its total on the staff and tracking routes, and `orderSnapshot` is the same; `FR-M5-14` sending the stored name and price gives no new version; `SC-004` the next `/api/menu` shows each change; `400 bad_request` for `price: 4800`, `tags: "vegan"`, `containsNuts: "yes"` and `fields` not an object; an add missing a field gets its `422` code. See them fail.
- [ ] T212 [P] [M4] Add `POST /api/staff/menu` with the Gallo pinto body to the access checks in `test/m1-list.test.js`: `FR-M1-01`, `FR-M1-03` both cookies can add (with different names); `FR-M1-02`, `FR-M1-10` and `SC-002` `assertStaffOnly` on it, so no dish is added.
- [ ] T213 [P] [M4] In `test/sc-menu-admin-load.test.js`, fill the menu to 100 dishes through `POST /api/staff/menu` in place of `openDb`, and run against `BASE_URL` with `LUIS_PASSWORD` and `ELENA_PASSWORD` when set (research R14, `data-model.md` "Seed data").
- [ ] T214 [P] [M4] Add the M4 checks to `test/browser/menu-admin-page.test.js`: `FR-M4-01` Edit opens `dialog.panel` with labelled fields holding the current values and the counts of characters left for name (60) and description (300), Save and Cancel; `FR-M4-02` and `FR-M4-14` Add dish opens the same fields empty with the "Contains nuts" Yes and No radios and neither picked, and Add dish; `FR-M4-11` and `FR-AX-02` a save with an empty name, the price "4.5" and both nut free and Contains nuts names each problem under its field, linked with `aria-describedby` and `aria-invalid`, keeps everything typed, and moves focus to the first; `FR-M4-12` a description `<b>Hot</b>` makes no `b` element on menu admin or on `/`; `FR-M4-15` and `SC-010` clearing Contains nuts on the Horchata and saving asks "Remove Contains nuts from Horchata?", Keep warning sends nothing and keeps the other changes, and Remove sends the save; `FR-M4-19` picking vegan checks vegetarian, and clearing vegetarian on the Garden salad asks "Remove vegan as well?", where Remove both clears both and Keep both keeps both checked; `FR-M5-14` Save with nothing changed sends no request; `FR-M5-10` with elena saving the stock first, luis's price save in the edit form shows the conflict at the top of the form, keeps 5200 in the price field, resends nothing, and Save again saves it; `FR-AX-01` edit each field, pick tags, answer Contains nuts and add a dish with the keyboard only, and focus goes back to the Edit button or Add dish on close; and `reach` entries for Edit form, Add form, Remove nuts warning, Remove vegan too and Conflict.

### Implementation for M4

- [ ] T215 [P] [M4] Add `addDish(values, employee, at)` to `RestaurantStore` in `src/data/restaurant-store.js` (research R8): insert the dish with rowid `max(rowid) + 1` and code `N` + that rowid, every column from `values` (`data-model.md` `Dish.name`, `Dish.description`, `Dish.ingredients`, `Dish.price`, `Dish.tags`, `Dish.containsNuts`, `Dish.stock`, `Dish.endDate`), `available = 1` (`Dish.available`) and `version = 1` (`Dish.version`), then one `DishChange` with `field` `'added'`, `oldValue` and `newValue` `NULL`, the employee, `at` and version 1 (`data-model.md` `DishChange.field`, `DishChange.oldValue`, `DishChange.newValue`); return the code.
- [ ] T216 [M4] In `src/menu-admin/menu-admin-controller.js` (research R6 to R8): the shape check knows `name`, `description`, `ingredients`, `price` (strings), `tags` (array of strings) and `containsNuts` (boolean), and for an add `fields` must be an object with no `available`; `checkDish` parses them per `data-model.md` `Dish.name`, `Dish.description`, `Dish.ingredients`, `Dish.price` (the pattern `^₡?(\d{1,3}(,\d{3})+|\d+)$` after trimming) and `Dish.tags` (a repeated or unknown tag is `tag_unknown`), with the error codes in the contract's `errors` table, and on the dish as it would be saved checks `vegan_needs_vegetarian` on `tags` (`Dish.tags`) and `nut_free_and_nuts` on `tags` and `containsNuts` (`Dish.containsNuts`); with `dish` `null` (an add), a missing field is its required or format code and a missing `containsNuts` is `nuts_required`; the name rule (research R7): `normalize` from `public/js/menu-filter.js` equal to another dish's gives `name_taken`, checked in `saveDish` only when the name changed and in `addDish` always, against the `readMenu()` rows read inside the transaction; `addDish(fields, employee)`: the shape check, then in one `OrderStore.transaction`: `readMenu()`, `checkDish(null, fields, today)`, the name rule, `RestaurantStore.addDish(values, employee, now)`, and the new dish with `dishView`.
- [ ] T217 [M4] Add `POST /api/staff/menu` → `addDish` to `src/server.js`, with the session's employee, answering `201`, `400` or `422` with the bodies in the contract. Makes T211, T212 and T213 pass.
- [ ] T218 [M4] In `public/js/menu-admin-page.js` and `public/staff-menu.html` (research R13): an Edit button per row and the Add dish button open one native `<form>` in `dialog.panel`, with a visible `<label>` per field, name with `maxlength="60"` and description with `maxlength="300"`, each with its count of characters left, ingredients as comma-separated text, price as text, the five tags as `.choice` checkboxes, "Contains nuts" as a Yes and No `.choice` radio pair (neither picked on Add), stock and end date on Add, Save or Add dish (`btn-primary`) and Cancel; picking vegan checks vegetarian; clearing vegetarian on a vegan dish opens `dialog.confirm` "Remove vegan as well?" with Keep both first and Remove both; Save sends only the fields whose typed value differs from the values the form opened with, with the opened `version` and `stockSeen`, and sends nothing and closes the panel when none differ; a save that clears Contains nuts first opens `dialog.confirm` "Remove Contains nuts from {name}?" with Keep warning first and Remove, and Keep warning sends nothing and keeps the form; a poll never touches an open form; refusals as in M2 for every code in the contract's `errors` table, and a conflict as in M5 at the top of the form, keeping everything typed; focus back to the Edit button or Add dish on close.
- [ ] T219 [P] [M4] Add the checkbox and the Yes or No choice (`label.choice`, the `fieldset` with its `legend`) to `public/css/parts.css` per `../005-design-system/contracts/tokens-and-parts.md` "Checkbox, Yes or No", using only `var(--…)`.
- [ ] T220 [P] [M4] Add the form in the panel (one field per row at both widths, the counts, Save and Cancel at the bottom) and the conflict at the top of the form to `public/css/menu-admin.css` per `../005-design-system/contracts/layouts.md` "Menu admin `/staff/menu`", using only tokens. Makes T214 pass with T218 and T219.

**Checkpoint**: `npm test` passes `m4-edit-add` and the new `m1-list` and `sc-menu-admin-load` checks; all 23 menu admin states pass `checkState` with the demo set; quickstart sections 2 and 3 work end to end.

---

## Phase 8: Polish and the done gate

**Purpose**: The long-text set this feature makes possible, and the constitution's done gate for this feature.

- [ ] T221 Write `longTextSet(server)` in `test/browser/data-sets.js` per `../005-design-system/data-model.md` "Long-text set" and `../005-design-system/contracts/browser-checks.md`: after setup, the 11 dishes through `POST /api/staff/menu` with the `plain`, `lowStock`, `soldOut` and `seasonal` roles (`nuts` is `plain`; `soldOut` is added with stock `"0"`, as T211 checks; `seasonal` with `endDate` `"2026-11-30"`), every dish with at least one ingredient and a name no other dish has, the next order number set to 99945 through `openDb` (the one direct write, 005 research R11), the 55 orders through `POST /api/orders` and their moves, note and reason through 002's and 003's routes, the 99 × `plain` cart, and the same role names as `demoSet`.
- [ ] T222 Add the `long` pass to `test/browser/menu-admin-page.test.js`: the loop runs for `['demo', 'long']`, with a second server at `MOMENT` running `longTextSet`, the edit form opened on `plain` (005 data-model "Menu admin form"), and `afterAll` checking every state in both sets. Fix any sideways scroll, cut-off or overlap it finds in `public/css/menu-admin.css`. The `long` pass for the menu, board and tracking tests stays with 005, whose plan covers all four page tests.
- [ ] T223 Run `npm run test:browser` and check that `afterAll` finds all 23 menu admin states checked at 1280 and 390 with both sets; review every screenshot in `test/browser/screenshots/menu-admin/` against the 005 visual checklist and fix what fails.
- [ ] T224 After Ian approves the List screenshots, run `npx playwright test --update-snapshots` once to write the 1280 and 390 reference images in `test/browser/menu-admin-page.test.js-snapshots/`, commit them, and add the 2 "approved" rows and the 46 menu admin review rows to `specs/005-design-system/screenshot-review.md` (columns in `../005-design-system/data-model.md` Review record). Run `npm run test:browser` again and see `toHaveScreenshot` pass.
- [ ] T224a T186's Menu link changes the staff header, so the 6 staff reference images from 002 T120 (Board, Ready and Cancelled at 1280 and 390) no longer match and `staff-page.test.js`'s `toHaveScreenshot` fails from T186 on. After Ian approves the new Board, Ready and Cancelled screenshots, run `npx playwright test staff-page.test.js --update-snapshots` once to rewrite the 6 images in `test/browser/staff-page.test.js-snapshots/`, update their 6 "approved" rows in `specs/005-design-system/screenshot-review.md` (the new date, and the image each row approves), commit the images with the rows, and run `npm run test:browser` again to see `toHaveScreenshot` pass.
- [ ] T225 [P] Do the keyboard-only pass in quickstart section 3 at 1280 and 390, and write the date and result in `specs/004-menu-admin/status.md`, one line per story M1 to M5. Also do a keyboard-only pass on `/staff` at 1280 and 390, since T186 changes its header (the Menu link, its place in the tab order, and the return from `/staff/menu`), and write it as one more line.
- [ ] T226 [P] Run quickstart sections 1 to 4 by hand from a fresh clone (`npm test`, the curl table, the two browser profiles, `npm run test:browser`) and fix any step in `specs/004-menu-admin/quickstart.md` that doesn't match.
- [ ] T227 Run quickstart section 5 on Railway and write the results in `specs/004-menu-admin/status.md`: the deploy ran migration step 3 once with the orders and menu kept, a price change shows on `/` in another browser, and, optionally, `sc-menu-admin-load` against `BASE_URL` on a test deploy.
- [ ] T228 Check that every FR and SC ID in `spec.md` (FR-M1-01 to FR-M1-10, FR-M2-01 to FR-M2-09, FR-M3-01 to FR-M3-05, FR-M4-01 to FR-M4-19, FR-M5-01 to FR-M5-14, FR-AX-01 to FR-AX-04, SC-001 to SC-011) appears in at least one test name in this feature's own test files (`test/m1-list.test.js`, `m2-stock`, `m3-end-date`, `m4-edit-add`, `m5-history-conflict`, `sc-menu-admin-load` and `test/browser/menu-admin-page.test.js`), list any gap with `grep`, and add the missing test. Only these files count, because the FR-AX and SC IDs repeat across features and a match in another feature's test proves nothing for this one.

---

## Dependencies and execution order

### Phases

- **Setup (Phase 1)**: needs 003's Phase 8 done.
- **Foundational (Phase 2)**: after Setup; blocks every story. T173 first; T174 and T175 in parallel; T176, then T177; T178 and T179 in parallel with the DB work; T180 needs T179.
- **M1 (Phase 3)**: after Foundational. Every other story changes dishes in M1's list, through M1's controller, routes and page.
- **M2 (Phase 4)**: after M1. It builds the save route, `checkDish` and `updateDish` that M3 to M5 extend.
- **M5 (Phase 5)**: after M2. Its history and version check cover every field added later.
- **M3 (Phase 6)**: after M5 (its end date entries need M5's history rows). It edits the same controller, page and CSS as M5, so it doesn't run beside it.
- **M4 (Phase 7)**: after M3 and M5 (its tests check the history of new fields, the `added` entry and a price change on a dish whose end date passed).
- **Polish (Phase 8)**: after every story. T221 needs M4's add route.

### Story order

```text
Setup → Foundational → M1 → M2 → M5 → M3 → M4 → Polish
```

The stories share the save route and the page module, so they are built one after another. Each one still ends at its own checkpoint with its own test file, and the list stays usable after each one.

### Within each story

- The test tasks come first, are run, and fail before the code task that makes them pass.
- Store → controller → route → page module → page CSS.
- `test/m1-list.test.js`, `test/sc-menu-admin-load.test.js`, `test/browser/menu-admin-page.test.js`, `src/menu-admin/menu-admin-controller.js`, `src/data/restaurant-store.js`, `src/server.js`, `public/js/menu-admin-page.js`, `public/staff-menu.html` and `public/css/menu-admin.css` are shared by several stories, so tasks on the same one of them never run in parallel with each other.

## Parallel examples

### Foundational

```text
T174 test/setup.test.js   T175 test/m5-history-conflict.test.js (schema)
T178 public/js/poll.js + staff-page.js   T179 test/browser/states.js (beside T176 and T177)
```

### M1

```text
T181 test/m1-list.test.js   T182 test/sc-menu-admin-load.test.js   T183 test/browser/menu-admin-page.test.js
T186 public/staff.html + staff-page.js   T188 public/css/menu-admin.css (beside T184, T185, T187)
```

### M2

```text
T189 test/m2-stock.test.js   T190 test/m1-list.test.js   T191 test/sc-menu-admin-load.test.js   T192 test/browser/menu-admin-page.test.js
T193 src/data/restaurant-store.js (updateDish)   T197 public/css/menu-admin.css (beside T194 to T196)
```

### M5

```text
T198 test/m5-history-conflict.test.js   T199 test/m1-list.test.js   T200 test/browser/menu-admin-page.test.js
T201 src/data/restaurant-store.js (history rows, readChanges)   T205 public/css/menu-admin.css (beside T202 to T204)
```

### M3

```text
T206 test/m3-end-date.test.js   T207 test/browser/menu-admin-page.test.js
T210 public/css/menu-admin.css (beside T208 and T209)
```

### M4

```text
T211 test/m4-edit-add.test.js   T212 test/m1-list.test.js   T213 test/sc-menu-admin-load.test.js   T214 test/browser/menu-admin-page.test.js
T215 src/data/restaurant-store.js (addDish)   T219 public/css/parts.css   T220 public/css/menu-admin.css (beside T216 to T218)
```

### Polish

```text
T225 status.md (keyboard pass)   T226 quickstart.md (by hand)
```

## Implementation strategy

### MVP first (M1)

1. Phase 1 and Phase 2. Stop and check: 001 to 003's suites still pass with the board on `poll.js`, migration step 3 runs once, and the menu admin loop fails only on unreached states.
2. M1. Stop and check: staff see every dish as stored, in name order, updated within 5 s; nobody else gets dish data. This is the MVP: the menu can be read and checked, and the setup script still fills it.

### Then the rest of the P1 stories

3. M2 (sold out and stock), checked with `m2-stock`, the 100 order-and-count runs and its 6 states. This is the change the rush needs.
4. M5 (history and conflicts), checked with `m5-history-conflict`, the 100 concurrent pairs and History. With M1, M2 and M5, staff can run the menu during service safely.

### Then P2

5. M3 (end dates), checked with `m3-end-date` and the midnight boundary.
6. M4 (edit and add), checked with `m4-edit-add`, the stale-cart orders, the 100 concurrent adds and its 5 states.
7. Polish and the done gate.

## Notes

- No new dependency and no new tool (plan Complexity Tracking). Migration step 3 is the only schema change; 003 R4's `StatusChange` index, if it is ever needed, is now step 4 (data-model).
- `checkDish` and the shape check grow by story: M2 knows `available` and `stock`, M3 adds `endDate`, M4 adds the rest. Until a story adds a field, the route answers `400 bad_request` for it, so each story's tests fail first on their own fields.
- M2 bumps `version` on every save but doesn't compare the sent one; M5 adds the comparison and the history rows, so `FR-M5-07`, `-08` and `-09` fail before M5's code. The `409 stock_changed` comes in M2 because it compares `stockSeen`, not the version.
- A few IDs are tested where their code is first built, not in their own story's file: `FR-M5-12` and `-14` (server side) and `FR-M4-13` in M2, `FR-M2-08`'s conflict case in M5, and `FR-M1-01` to `-03` and `-10` in each phase that adds a staff route.
- Two choices the design left open are made here: a repeated tag is `tag_unknown` (T216), and an `endDate` string that isn't a real day is `400 bad_request` (T208), because the page never sends one.
- The `long` pass for the menu, board and tracking tests (left by 001 to 003 for "004 or 005") stays with 005. This feature writes `longTextSet` and runs it on menu admin only.
- No new diagram: `03-class.mmd` already has this feature's classes (research R15).
- Commit after each task or each red-green pair.
