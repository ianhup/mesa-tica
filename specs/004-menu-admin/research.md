# Research: Menu Admin

The stack, layout, database, migrations and test harness come from
[001-customer-ordering](../001-customer-ordering/plan.md). The staff sign-in, the router's session
and `Origin` checks, `src/time.js`, the polling rule and the test clock come from
[002-staff-orders](../002-staff-orders/plan.md). None of them are chosen again here. "001 R4" means
decision R4 in [001 research](../001-customer-ordering/research.md), "002 R1" means R1 in
[002 research](../002-staff-orders/research.md), and "003 R4" means R4 in
[003 research](../003-order-tracking/research.md). This file settles only what menu admin adds.

## R1. The page, its routes and the sign-in

- **Decision**: `GET /staff/menu` serves `public/staff-menu.html`, a page with no data in it, like `/staff`. Its data comes only from four routes under `/api/staff/menu`, so the router gives them 002's two checks with no new code: the `Origin` check on every non-GET (002 R4, FR-M1-10) and `findSession` on every route (002 R1, FR-M1-02). The `mesa_staff` cookie has `Path=/api/staff`, so a sign-in on the board already covers these routes (FR-M1-01). When a menu admin request gets `401`, the page sends the browser to `/staff#menu`, or to `/staff#menu-ended` once it had loaded the list at least once. `StaffPage` shows its normal sign-in screen, adds "Your sign-in ended. Sign in again." for `#menu-ended`, and after a good sign-in goes to `/staff/menu` when the hash starts with `#menu`. The board header gets a "Menu" link and the menu admin header a "Board" link (FR-M1-04).
- **Rationale**: One sign-in screen, the board's, so there is nothing to keep in step (Screen States "Sign in" is "the same as the board's"). The hash never reaches the server or a log, and the only place it can send the browser is the fixed `/staff/menu`, so it can't become an open redirect. A change refused with `401` is lost with the page, which is what the edge case asks: it is not resent after signing in again.
- **Alternatives considered**: a second copy of the sign-in form on `/staff/menu` (two forms, two sets of tests, the same messages twice); a `?next=` parameter (a redirect target the client writes); serving `/staff/menu` only with a session (the page would need templating, and `/staff` already works without one).

## R2. The dish version and migration step 3

- **Decision**: Migration step 3 in `src/db.js`, after 002's step 2, runs in its own transaction (001 R6): `ALTER TABLE Dish ADD COLUMN version INTEGER NOT NULL DEFAULT 1`, and `CREATE TABLE DishChange` ([data-model.md](data-model.md)). Every saved staff change sets `version = version + 1`. An order lowering the stock (001 R4) never touches `version`.
- **Rationale**: SQLite allows `ADD COLUMN` with `NOT NULL` and a constant default, so the seed dishes on Railway's volume start at version 1 with no data step. This is the column 001 R6 kept the migration runner for. Leaving `version` alone on orders is the spec's own rule (Assumptions: an order is not a staff change), so the rush hour never makes an employee's price change a conflict.
- **Alternatives considered**: a `DishChange` count as the version (one more query on every save, and a gap if a row is ever removed); bumping `version` on orders too (every order during the rush would refuse every open form).

## R3. One save route, and only the changed fields

- **Decision**: Every change to an existing dish goes through one route, `POST /api/staff/menu/{code}`, with `{ version, stockSeen, changes }`. `changes` holds only the fields the employee changed, with the values as typed: Mark sold out is `{ "available": false }`, Back in stock is `{ "available": true }` (plus `"stock"` when 0 are left), a stock count is `{ "stock": "15" }`, an end date is `{ "endDate": "2026-11-30" }` or `null`, and the edit form sends the fields whose typed value differs from the values it opened with. The page sends nothing when nothing differs (FR-M5-14). On the server, `checkDish` parses each sent field and drops any whose parsed value equals the stored one, so a field written is always a field changed. If nothing is left, the answer is `200` with the dish as it is: no write, no history, no new version.
- **Rationale**: Sold out, stock, end date and the edit form are all "change some fields of one dish", so one code path does the version check, the stock check, the field checks and the history (FR-M5-12, -13, -01). Fields that weren't sent aren't read, checked or written, so an end date that has already passed doesn't block a price change (M5 scenario 9), and orders taking stock don't block a description change (M5 scenario 10).
- **Alternatives considered**: one route per action (four copies of the version and history logic); sending the whole form (every save would check every field, which the 2026-11-29 clarification rules out).

## R4. One transaction per save

- **Decision**: `MenuAdminController.saveDish(code, version, stockSeen, changes, employee)` first refuses a body of the wrong shape (`400`). Then, inside `OrderStore.transaction` (001 R4, `BEGIN IMMEDIATE`), in this order:
  1. `RestaurantStore.readMenu()` and find the dish. None: `404`.
  2. `version` differs from the stored one: `409 conflict` with the current dish and its last save from `readChanges(code)`.
  3. `checkDish(dish, changes, today)`, plus the name rule (R7). Any problem: `422 invalid` with every problem by field.
  4. `stock` is among the changed fields and the stored stock differs from `stockSeen`: `409 stock_changed`.
  5. Nothing changed: `200` with the dish.
  6. `RestaurantStore.updateDish(code, version, values, employee, at)`: one `UPDATE Dish SET <changed columns>, version = version + 1 WHERE code = ? AND version = ?`, which must change 1 row, then one `DishChange` row per changed field, each with the same employee, time and new version.
  
  The answer is the dish read again after the commit. The controller uses `OrderStore.transaction` because it is the one transaction helper for the one SQLite connection that every store shares.
- **Rationale**: The read, the checks and both writes happen under one write lock, the same way B3 does it, so two saves on the same version can't both win, and the dish row and its history commit together or not at all (FR-M5-07, -08, SC-003). `DatabaseSync` is synchronous and `transaction` refuses Promises, so nothing interleaves inside it (002 R5). Refusals happen before any write, so a refused save leaves nothing behind. The version is checked before the fields, so an employee with a stale form first sees what changed, then fixes their fields on the current dish.
- **Alternatives considered**: a conditional `UPDATE` with no transaction, like 002's `markHandled` (the history rows would be a second write that could fail on its own); a `transaction` method on `RestaurantStore` too (a second copy of the same helper for the same connection).

## R5. A typed stock count against orders

- **Decision**: When the page opens a stock field (in a row, in Back in stock, or in the edit form), it keeps `stockSeen`, the stock in the answer it was showing. The save sends it. Orders lower the stock without changing `version` (R2), so with the same version, a different stock can only mean orders took some. The answer is `409 {"reason":"stock_changed","ordered":2,"left":3,"dish":{…}}`, with `ordered = stockSeen - stock`. The page shows "2 were ordered since you opened this. 3 left now.", puts 3 in the stock field, and sets `stockSeen` to 3, so pressing Save with a new count is checked against 3 (FR-M2-08, -09, scenarios 8 and 9). Another employee changing the stock changed `version`, so that is a normal conflict (step 2 of R4). A save that doesn't change the stock never checks it.
- **Rationale**: This is the clarification of 2026-11-29 exactly. Orders only ever lower the stock (001 R4), and stock is never given back on a cancel (001 FR-A5-09), so `ordered` is always the number the customer side took. The check is inside the same transaction as `placeOrder`'s stock decrease, so a typed count can never land on top of an order (SC-009).
- **Alternatives considered**: saving `stock - ordered` for the employee (the spec says nothing is saved and they enter the count again); adding the typed count as a delta (staff count portions, they don't add them).

## R6. Checking the fields

- **Decision**: `MenuAdminController.checkDish(dish, changes, today)` is a pure exported method, like `StaffController.canChange`. It takes the stored dish (`null` when adding) and the fields as typed, and returns `{ values, errors }`: `values` holds the parsed fields that differ from the dish, and `errors` holds a code per field. The server parses everything, and the page sends text as typed, so there is one copy of the rules.
  - `name`: trimmed, 1 to 60 characters (JavaScript `length`). `description`: trimmed, 1 to 300. Spaces only counts as empty (FR-M4-04).
  - `ingredients`: the typed text split on commas, each piece trimmed, empty pieces dropped; at least one, each 1 to 40 characters (FR-M4-06). Saved as the JSON list 001 already uses.
  - `price`: matches `^₡?(\d{1,3}(,\d{3})+|\d+)$` after trimming, then a whole number from 1 to 999,999. "₡4,800", "4,800" and "4800" are 4800; "0", "-1", "4.5", "48,00" and "abc" are refused (FR-M4-07).
  - `stock`: matches `^\d+$` after trimming, from 0 to 999 (FR-M2-04, -05), as 001 R9 does for quantities.
  - `tags`: a list of distinct tags from vegan, vegetarian, gluten free, spicy, nut free, stored in that order (FR-M4-08).
  - `containsNuts`, `available`: `true` or `false`. When adding, a missing `containsNuts` is `nuts_required` (FR-M4-14).
  - `endDate`: `null` or a real `YYYY-MM-DD` date; a date before `today` is `end_date_past` (FR-M3-01, -02). Only checked when sent.
  - Rules on the dish as it would be saved (the stored dish with `values` on top): "vegan" without "vegetarian" is `vegan_needs_vegetarian` on `tags` (FR-M4-18); "nut free" with `containsNuts` is `nut_free_and_nuts` on both fields (FR-M4-09); a save that sets `available` to true while the stock after the save is 0 is `stock_required` on `stock` (FR-M2-03). A save that only sets the stock, including to 0 on a dish on sale, is saved (FR-M2-04, -06), and an add may start at stock 0.
  
  A value of the wrong JSON type, or a field the route doesn't know, is `400 bad_request`, because the page never sends one.
- **Rationale**: A stored dish already passes the dish-wide rules, so those rules can only fail because of what this save changes, and checking them on the merged dish refuses exactly that (Gallo pinto with "nut free" getting "Contains nuts"). The price pattern accepts commas only as thousands separators, which is what "thousands commas" means. Parsing on the server means the browser can't send a price the server didn't check, and the page has no rules to keep in step.
- **Alternatives considered**: a `dish-rules.js` shared by the page and the server (the page needs none of the rules to show the server's answer); `<input type="number">` for price and stock (it hides what was typed, 001 R9).

## R7. Unique dish names

- **Decision**: A name is taken when `normalize(name)` equals `normalize` of another dish's name, using `normalize` from `public/js/menu-filter.js` (001 R11: accents removed, lower case, trimmed). `saveDish` checks it only when the name changed, and `addDish` always, both against the `readMenu()` rows they already read inside the transaction (R4). A taken name is `name_taken` on `name` in the `422` (FR-M4-05).
- **Rationale**: SQLite can't fold accents in a `UNIQUE` index, so the database can't make this rule. The check runs under the write lock, so two adds of "Gallo pinto" at the same moment run one after the other, and the second one sees the first (FR-M5-11, M5 scenario 7). Reusing the customer search's `normalize` means "Chícken Casado" and "chicken casado " fold the same way in search and here. 100 names is nothing to scan.
- **Known limit**: there is no database backstop, unlike `"Order".submissionId`. A `nameKey` column with a `UNIQUE` index would need a migration step that runs JavaScript to fill it. Add it only if a second process ever writes dishes.
- **Alternatives considered**: `UNIQUE (lower(trim(name)))` (SQLite's `lower` is ASCII-only, so "Chícken" and "Chicken" would both pass); a user function in an index (any other tool that opens the file would then fail on it).

## R8. Adding a dish

- **Decision**: `POST /api/staff/menu` calls `MenuAdminController.addDish(fields, employee)`. `fields` must have every field but `endDate` (FR-M4-02). Inside `OrderStore.transaction`: `readMenu()`, `checkDish(null, fields, today)`, the name rule, then `RestaurantStore.addDish(values, employee, at)`. It inserts the dish with `available = 1` and `version = 1` (FR-M4-03), and the code `N<rowid>` (for example `N13`), and one `DishChange` with `field = 'added'`. The answer is `201` with the new dish. New dishes go to the end of the customer menu, which keeps setup order (001 data model), because menu order is out of scope.
- **Rationale**: Customers never see the code, but the cart keys on it, so it must never be reused. Dishes are never deleted (FR-M4-13), so the next rowid is new, and the primary key is the backstop. Inserting under the write lock keeps it unique.
- **Alternatives considered**: a random code (longer, for no gain); the name as the key (renaming would break carts and history).

## R9. History and the conflict message

- **Decision**: `RestaurantStore.readChanges(code)` returns every `DishChange` of the dish, newest first by `id`, joined to `Employee.displayName`. Removed employees keep their row (002 R12), so their name stays (FR-M5-04). `oldValue` and `newValue` are JSON, so a price stays a number, a tag list stays a list, and an end date can be `null`. `GET /api/staff/menu/{code}/history` sends each entry with its `Time` from `timeLabel` (002 R8, FR-M5-03). A `409 conflict` carries `lastChange`: the entries whose `version` is the dish's current version, which are all the fields of the last save, with one employee and one time. The page writes "Elena changed this dish at 12:41: stock 8 → 0". When every field the employee sent already has the value they wanted, the page says "Elena already marked it sold out at 12:41" (or the matching words for back in stock), as in M5 scenario 6. Dishes from setup have no "Added" row, so their history ends with "Added at setup".
- **Rationale**: The history and the conflict text come from the same rows, so they always agree, and the 409 needs no second request (as in 002 R5). `UNIQUE (dishCode, version, field)` stops two saves from both writing history for the same version, even if the code ever moves outside the transaction.
- **Alternatives considered**: one history row per save with a JSON list of fields (the spec asks for one entry per field); storing the display name in the row (the join already keeps it, since employees are never deleted).

## R10. "Today" and end dates

- **Decision**: The server decides "today" with 002's `todayIn(zone, now)`. `listDishes()` sends `today` and, for each dish, `ended: endDate !== null && endDate < today` (FR-M1-07). The page uses `today` as the `min` of a native `<input type="date">` and as the default when the employee sets an end date. The server still refuses an earlier day (R6). The customer side doesn't change: `getMenu()` already shows only `endDate IS NULL OR endDate >= today` (001 R3), which covers FR-M3-04 and -05 and search. Labels like "Ends 30 Nov" are made by the page from the `YYYY-MM-DD` string, with `Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })`, so no time zone is involved.
- **Rationale**: One clock, the server's, decides past and future, and tests move it (002 R14). A calendar day needs no time zone to show.
- **Alternatives considered**: a text field for the date (the browser's date input is keyboard-accessible and gives the right value).

## R11. The list updates within 5 seconds

- **Decision**: The page asks `GET /api/staff/menu` every 2 seconds, waits for each answer, and gives up after 5 s, the same loop as the staff board (002 R9). That loop moves out of `staff-page.js` into `public/js/poll.js` (`poll(url, { onData, onStale, onSignedOut })`), and both pages use it. A failed or late poll keeps the last list and shows "Updates stopped. Last update {label}". The next good answer replaces the list and clears it (FR-M1-08, -09). An open form or panel isn't touched by a poll: it keeps what the employee typed and the `version` and `stockSeen` it opened with (edge case "the dish changes while its form is open"). A history panel is read once when it opens.
- **Rationale**: The constitution fixes polling every 2 s, and 002 already showed it meets 5 s. One loop in one file means the board and the menu list fail and recover the same way, which 005 FR-D5-07 asks for. 100 dishes every 2 s from 10 staff is about 5 small requests a second.
- **Alternatives considered**: a second copy of the loop in the new page (two loops that drift apart); polling only while no form is open (another employee's change would not show for as long as a form stayed open).

## R12. What customers see, and placed orders

- **Decision**: No customer code changes. `GET /api/menu` reads the `Dish` table on every request with no cache (001), so a saved change shows on the next load (FR-M5-06, SC-004), and `soldOut = !available || stock === 0` already shows a dish with 0 left as sold out (FR-M2-06, SC-007). Placed orders keep their own `OrderLine.dishName`, `price` and `"Order".total` (001 FR-A3-15), and nothing in this feature writes `"Order"` or `OrderLine`, so they can't change (FR-M5-05, SC-005). The stale-cart check for "Contains nuts", a new name and a lost diet tag is already in 001's `validate` (`contains_nuts`, `renamed`, `lost_tag`), and this feature tests it end to end through the admin routes (FR-M4-16, -17, SC-011). `getMenu()` builds each dish from the fields in 001's contract, so the new `version` column isn't sent to customers.
- **Rationale**: The rules were placed in 001 so that this feature only has to write the `Dish` row. The tests here prove that the admin writes reach those rules.

## R13. The page

- **Decision**: `/staff/menu` has a header (Menu admin, "Board" link, Sign out, Add dish), the freshness line, and the dish list in name order (FR-M1-05). At 1280 px each dish is a row, and at 390 px a card with labelled values (005 FR-D3-17). Each row shows the FR-M1-06 values, its status from the shared dish label (005 FR-D2-13), and its one-step actions: Mark sold out or Back in stock, the stock field with Save, the end date with Set, Change and Remove, plus Edit and History. Mark sold out and Back in stock with stock above 0 are one button and no form (SC-008). Back in stock with 0 left opens the "How many are left?" step in the row. Edit, Add dish and History open in a modal `<dialog>`, as a panel at 1280 px and full screen at 390 px (005 FR-D3-18). The forms are native `<form>` elements with a visible `<label>` per field, `maxlength` and a count for name (60) and description (300), checkboxes for the tags, and a Yes and No radio pair for "Contains nuts" with no default when adding (FR-M4-14). Picking vegan checks vegetarian. Clearing vegetarian on a vegan dish asks "Remove vegan as well?" (FR-M4-19). Clearing "Contains nuts" asks "Remove Contains nuts from {dish}?" with Remove and Keep warning before anything is sent (FR-M4-15). A refusal puts each problem in text under its field, linked with `aria-describedby` and `aria-invalid` (FR-AX-02), and focus moves to the first refused field. One polite live region says "Saved", "Still marked sold out. Press Back in stock to sell it.", "Updates stopped" and its clearing. One `role="alert"` region carries refusals, conflicts and "{n} were ordered since you opened this" (FR-AX-03). Every text from the server goes in with `textContent`, never `innerHTML` (FR-M4-12). The page checks and shows "Still marked sold out" itself, when a stock save comes back with `available: false` and stock above 0 (FR-M2-07).
- **Rationale**: Native elements give keyboard use and focus with no custom code (FR-AX-01), as in 002 R13. The two confirmations happen before the request, so the server never has to remember a half-made decision.
- **Alternatives considered**: the edit form inline in the row (the row at 390 px has no room for nine fields); a server flag to confirm the nuts removal (the confirmation is a page step, and the browser test checks it).

## R14. Tests

- **Decision**: The same runners, `test/helpers.js`, sign-in helper and movable clock as 002 R14. Every POST sends `Origin: <baseUrl>`. Tests that need a dish state the seed doesn't have (0 left, a past end date, marked sold out with 20 left) write the temporary DB directly, as 001 does. The concurrency tests use `Promise.all`: 100 pairs of saves on the same version (one `200`, one `409 conflict`, one history entry each time; SC-003), 100 pairs of Mark sold out (one history entry; M5 scenario 6), 100 pairs of adds with the same name (one `201`, one `422 name_taken`; FR-M5-11), and 100 runs of "load the stock, place an order, save a count" plus 100 runs of an order and a count sent at once (the count is never saved over an order; SC-009). `test/sc-menu-admin-load.test.js` adds dishes up to 100, runs 10 signed-in pollers every 2 s, and checks p95 page and list load < 2 s (SC-001) and that a change shows in every poller within 5 s (FR-M1-08), locally and against Railway with `BASE_URL`. The browser test makes polls fail with `page.route('**/api/staff/menu', r => r.abort())` and checks that Save with no change sends no request.
- **Rationale**: Everything runs offline with no new tool, and every timing and concurrency rule runs against the real transaction.

## R15. Class diagram additions

The spec needs these, and `docs/project2/diagrams/03-class.mmd` didn't have them. They were added in this run. No new diagram file was made: the menu admin flows are described under **Not drawn** in `docs/project2/diagrams/README.md`. The diagram was rendered with `npx @mermaid-js/mermaid-cli@12.2.0` and checked for crossing lines, by eye and with a script that tests every pair of line segments in the SVG.

- New group `M_MenuAdmin`, the letter from the spec's stories M1 to M5: `MenuAdminPage` (page) and `MenuAdminController` (controller) with `+listDishes()`, `+getHistory(code)`, `+addDish(fields, employee)`, `+saveDish(code, version, stockSeen, changes, employee)` and `+checkDish(dish, changes, today)`. `checkDish` is pure, like `canChange` and `canSendNote`.
- `RestaurantStore`: `+addDish(values, employee, at)`, `+updateDish(code, version, values, employee, at)`, `+readChanges(code)`. The dish rows already belong to `RestaurantStore` (`readMenu()`), so their writes go there, with the time as `at` from the controller's clock (002 R15).
- `Dish`: `+Integer version`.
- New entity `DishChange`: `dishCode`, `field`, `oldValue`, `newValue`, `employeeId`, `changedAt`, `version`.
- Lines: `MenuAdminPage ..> MenuAdminController : JSON`, `MenuAdminController --> RestaurantStore`, `RestaurantStore ..> DishChange : saves`, and `RestaurantStore ..> Dish` now says `saves` instead of `reads`.
- Left out on purpose, and listed under **Not drawn**: `MenuAdminController` also calls `OrderStore.transaction(work)` (R4). That line crossed `OrderingController --> OrderStore` in every layout tried. `DishChange` is linked to `RestaurantStore` with a `saves` line, the way `Session` is linked to `StaffStore`, and has `dishCode` as a field. A `Dish *-- DishChange` line, like `Order *-- StatusChange`, pushed one of the staff tables to the far right in all 40 orderings tried, where its line crossed two others.
