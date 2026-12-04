---

description: "Task list for 002 Staff Order Management, built after 001 Customer Ordering"
---

# Tasks: Staff Order Management

**Input**: Design documents from `specs/002-staff-orders/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/staff-api.md](contracts/staff-api.md), [contracts/staff-commands.md](contracts/staff-commands.md), [quickstart.md](quickstart.md). 001 is done: its server, database, migrations, setup, design files and test harness are in place ([../001-customer-ordering/tasks.md](../001-customer-ordering/tasks.md), T001 to T064). The shared design files follow [../005-design-system/contracts/tokens-and-parts.md](../005-design-system/contracts/tokens-and-parts.md), [layouts.md](../005-design-system/contracts/layouts.md) and [browser-checks.md](../005-design-system/contracts/browser-checks.md).

**Tests**: Required. Constitution I says the test for a requirement comes before its code. Each test name starts with its ID, for example `FR-B3-08 two changes on the same version save exactly one` (plan, Test Plan). Write the test, run it, **see it fail**, then write the code until it passes. A test task always comes before the code task for the same requirement.

**Organization**: The task IDs go on from 001's last task (T064), so this list starts at T065. There is no project setup here: Phase 1 only checks the starting point, and Phase 2 adds what every staff story needs (migration step 2, the staff accounts, the test helpers, the shared parts and the browser loop). Then one phase per story, B1 to B5, in the spec's priority order. Each story has its own test file and a checkpoint where it can be checked on its own.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: can run in parallel (a different file, and no dependency on a task that isn't done)
- **[B1]…[B5]**: the story from spec.md (User Story 1 to 5 = Story B1 to B5). Setup, Foundational and Polish tasks have no story label.
- Paths are from the repository root: `src/`, `public/`, `scripts/`, `test/` (plan, Project Structure).

---

## Phase 1: Setup (the starting point)

**Purpose**: Make sure 001 is really finished before anything is added to it.

- [X] T065 Check the starting point in `test/`: on this branch, `npm run setup` then `npm test` and `npm run test:browser` pass with 001's suites, and `PRAGMA user_version` in `data/mesa.sqlite` is 1. If anything fails, fix it under 001 first.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: Migration step 2, the two staff accounts, the test helpers every staff test uses, the shared parts the staff page needs, and the staff loop in the browser harness.

**⚠️ CRITICAL**: No story work starts until this phase is done.

### Test harness and tests first

- [X] T066 Extend `test/helpers.js` (research R14): export `STAFF = { luis: { user: 'luis', password: 'luis-test-pass', displayName: 'Luis' }, elena: { user: 'elena', password: 'elena-test-pass', displayName: 'Elena' } }`; `runSetup(dataDir, env)` passes `LUIS_PASSWORD` and `ELENA_PASSWORD` from `STAFF` unless `env` overrides them (an empty string tests the missing case) and returns `{ code, output }`; `startServer({ dataDir, now, env })` takes extra `env` (for `RAILWAY_ENVIRONMENT_NAME`), spawns with `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`, and returns `clock.advance(ms)`, which sends `{ advance: ms }` and resolves when the server answers `{ ok: true }`; `signIn(server, user, { address })` posts to `/api/staff/sign-in` with `Origin: <baseUrl>` (and `X-Forwarded-For: <address>` when given) and returns the `mesa_staff=…` cookie; `staffFetch(server, path, { cookie, method, body, origin })` sends JSON with `Origin: <baseUrl>` unless `origin` says otherwise; `assertStaffOnly(server, { method, path, body })` checks that the request gets `401 {"reason":"signed_out"}` with nothing else in the body with no cookie, with a cookie whose `Session.endsAt` was set into the past through `openDb`, and with a cookie after sign-out; that a non-GET with a valid cookie gets `403 {"reason":"cross_site"}` with no `Origin` and with `Origin: https://evil.example`; and that the row counts of `"Order"`, `StatusChange` and handled `ProblemNote`, and every `"Order".version`, are the same before and after.
- [X] T067 [P] Update `test/setup.test.js`: after `runSetup`, `PRAGMA user_version` is 2 and the tables `Employee`, `Session`, `RefusedSignIn`, `StatusChange` and `ProblemNote` exist; 001's seed checks stay as they are. See it fail.
- [X] T068 [P] Write the schema tests in `test/b1-sign-in.test.js`: an `Employee` with username `Luis`, `lUIS`, `1abc` or `''` is refused by the `CHECK` (data-model `Employee.username`: every character `a` to `z`, not only the first), `onStaff = 2` is refused and a new row gets `onStaff` 1; a `Session` for an unknown employee is refused by the foreign key; `FR-B1-20` `RefusedSignIn` has only `address` and `at` (no username, no password); constitution III: after setup, each `passwordHash` matches `^scrypt:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]{86}$` and the SQLite file never holds `luis-test-pass` or `elena-test-pass`. See them fail.
- [X] T069 [P] Write the schema tests in `test/b3-status.test.js`: a `StatusChange` to `Cancelled` with `reason` `NULL` and one to `Preparing` with a reason are both refused by the `CHECK`; an unknown `orderNumber` or `employeeId` is refused by its foreign key. See them fail.
- [X] T070 [P] Write the schema tests in `test/b4-problems.test.js`: a second `ProblemNote` on the same order is refused (`UNIQUE`); `text` of `''`, `'   '` and 201 characters is refused and 200 characters is accepted; `handled = 1` without `handledBy` or `handledAt`, and `handled = 0` with either, are refused by the table `CHECK`; a new note gets `handled` 0. See them fail.
- [X] T071 [P] Write the setup account tests in `test/b5-remove-staff.test.js` per `contracts/staff-commands.md` (plan Test Plan puts them here): with both variables set, setup prints `luis created.` and `elena created.` and exits 0, and both accounts exist with `onStaff` 1 and display names Luis and Elena; with `LUIS_PASSWORD` empty it prints `luis not created: set LUIS_PASSWORD.`, exits 0, and the menu and `elena` are still set up; a second run with other passwords, and after `luis` is set to `onStaff = 0` in the temp DB, prints nothing for staff and leaves every `passwordHash` and `onStaff` unchanged; the output of every run holds neither password. See them fail.

### Database, accounts and the test clock

- [X] T072 [P] In `src/server.js`, when `TEST_NOW` is set and `process.send` exists, take `{ advance: ms }` on `process.on('message')`, add it to the clock's offset (the clock stays `TEST_NOW` plus the time since start, 001 R1, plus the offset) and answer `{ ok: true }`. Nothing changes when `TEST_NOW` isn't set.
- [X] T073 Add migration step 2 to the `MIGRATIONS` array in `src/db.js`, after step 1 and in its own transaction (001 R6). It only adds tables, with every column and rule in `data-model.md`: `Employee.username`, `Employee.displayName`, `Employee.passwordHash`, `Employee.onStaff`; `Session.id`, `Session.employeeId`, `Session.startedAt`, `Session.endsAt`; `RefusedSignIn.address`, `RefusedSignIn.at` and the index on `(address, at)`; `StatusChange.id`, `StatusChange.orderNumber`, `StatusChange.fromStatus`, `StatusChange.toStatus`, `StatusChange.employeeId`, `StatusChange.changedAt`, `StatusChange.reason`; `ProblemNote.id`, `ProblemNote.orderNumber`, `ProblemNote.text`, `ProblemNote.sentAt`, `ProblemNote.handled`, `ProblemNote.handledBy`, `ProblemNote.handledAt` and the ProblemNote table `CHECK`. Makes T067, T069, T070 and the table part of T068 pass.
- [X] T074 [P] Write `src/staff/password.js` (research R2): `hashPassword(password)` returns `scrypt:<salt>:<key>` with a 16-byte `randomBytes` salt and a 64-byte key from the async `crypto.scrypt` with the default cost, both base64url (`data-model.md` `Employee.passwordHash`); `checkPassword(password, stored)` runs scrypt with the stored salt and compares with `timingSafeEqual`, returning `false` for a string not in that shape.
- [X] T075 Add the staff accounts to `scripts/setup.js` (research R11, `contracts/staff-commands.md`): after the menu, insert `luis` (Luis) and `elena` (Elena) each only if missing, with `hashPassword` of `LUIS_PASSWORD` or `ELENA_PASSWORD` (`data-model.md` `Employee.username`, `Employee.displayName`, `Employee.passwordHash`, `Employee.onStaff`); print `luis created.` or `luis not created: set LUIS_PASSWORD.`; never print or log a password; never change an existing account. Makes T071 and the hash part of T068 pass.

### Shared parts and browser harness (005 owns them after this feature)

- [X] T076 [P] Add to `public/css/parts.css` the parts 001 left for the staff page, per `../005-design-system/contracts/tokens-and-parts.md`, using only `var(--…)`: the staff nav in the header (`.staff-nav`), `btn-danger`, the text area with a count (`.count`), the freshness line (`.fresh`), the confirm dialog (`dialog.confirm`, buttons stacked under `60em`, research R6), the panel (`dialog.panel`, `--panel-width` at 1280 and full screen under `60em`) and the quoted reason (`blockquote.reason`).
- [X] T077 [P] Add the 21 staff rows to `STATES` in `test/browser/states.js`, after the menu rows, in the order of the spec's Screen States table (Sign in, Sign-in refused, Too many tries, Sign-in ended, Signed out, Loading, Board, Empty column, Empty filter, Stale, Order open, Ready, Collected, Cancelled, Collect confirm, Cancel form, Change refused, Conflict, Problems list, No problems, Note already handled), `page: 'staff'`, `key: true` only for Board, Ready and Cancelled.
- [X] T078 [P] Extend `demoSet(server)` in `test/browser/data-sets.js` per the Demo set in `../005-design-system/data-model.md`: `roles.staff` is `{ user: 'luis', password }` from `STAFF`, and the five demo orders (#1 1 × M1, 1 × S2, 2 × D2; #2 1 × M2; #3 2 × S2; #4 1 × D1; #5 1 × M1) are placed in that order through `POST /api/orders`, with their numbers in `roles.orders` as `received`, `preparing`, `ready`, `collected` and `cancelled`. They stay Received until B3 moves them (T101), and the note comes in B4 (T110).
- [X] T079 Create `test/browser/staff-page.test.js` with the loop from browser-checks.md "How a page test uses them": `beforeAll` starts one server at `MOMENT` with `test/helpers.js` and runs `demoSet`; a `reach` map from state name to setup function, empty for now; one test per staff state × `WIDTHS` that calls `reach[state]` then `checkState(page, { page: 'staff', state, width, set: 'demo' })`; `afterAll` fails if any staff state in `STATES` was never checked. Run `npm run test:browser` and see the 42 staff state tests fail.

**Checkpoint**: `npm run setup` twice with the two variables (accounts made once, never changed); `npm test` passes `setup`, the schema tests and the setup account tests; the staff loop runs and fails only on unreached states.

---

## Phase 3: Story B1 - Sign in and view the order board (Priority: P1) 🎯 MVP

**Goal**: Luis signs in at `/staff` with the account setup made and sees the board in columns by status, oldest first, with the filters, the last update time and the stale warning. Every staff request without a valid sign-in, or from another website, gets nothing.

**Independent Test**: Quickstart section 2 rows "No sign-in" to "Board" and "Sign out"; in the browser, sign in, check the columns, each filter, "Last update", a new order showing within 5 s, the stale warning when the orders request fails, and Sign out.

### Tests for B1 (write first, see them fail)

- [X] T080 [P] [B1] Write `test/b1-sign-in.test.js` (plan Test Plan, `contracts/staff-api.md`): `FR-B1-01` luis and elena sign in with their setup passwords and get `200 {"displayName":…}`; `FR-B1-02` `POST`, `PUT`, `PATCH` and `DELETE` on `/api/staff/sign-up`, `/api/staff/employees` and `/api/staff/employees/luis` give 404 or 405 and change no `Employee` row; `FR-B1-03` both accounts reach every staff route that exists; `FR-B1-04` a wrong password, the username `nobody` and an employee set to `onStaff = 0` in the temp DB each get `401 {"reason":"wrong_sign_in"}` with no cookie and no order data; `400 bad_request` for a missing, non-string, empty or 201-character username or password; `FR-B1-06` with `clock.advance`, a session works 7 h 59 min after sign-in and gets 401 at 8 h, and signing in again starts a new 8 hours; `FR-B1-07` and `SC-003` `assertStaffOnly` on `GET /api/staff/orders`; `FR-B1-17` after `POST /api/staff/sign-out` (204, `Max-Age=0`) the same cookie gets 401, and sign-out with no session is also 204; `FR-B1-19` and `SC-009` with the server started with `RAILWAY_ENVIRONMENT_NAME` set, 10 wrong sign-ins with `X-Forwarded-For: 1.2.3.4`, then an 11th wrong one and a correct one, both get `429 {"reason":"too_many_tries"}`, a sign-in from `5.6.7.8` still works, `X-Forwarded-For: 5.6.7.8, 1.2.3.4` is still blocked (the last entry counts, research R3), successful sign-ins never count, and after `clock.advance` of 15 minutes from the 10th refusal `1.2.3.4` signs in; `FR-B1-20` after the block, `luis` from another address still signs in; `FR-B1-21` a sign-in with no `Origin` or `Origin: https://evil.example` gets `403 cross_site` and no cookie; the cookie is `mesa_staff=…; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=28800` without `Secure`, and with `; Secure` when `RAILWAY_ENVIRONMENT_NAME` is set; `GET /staff` serves the page with 001's headers and no order data without a sign-in; the server output after these tests holds no password and no session id; `SC-007` and `FR-B1-05` (research R14) `StaffController.signIn` called directly 100 times each for a wrong password, an unknown username and a removed employee, with a new address each try: the same answer each time, and the gap between the medians is smaller than the p10 to p90 spread of each case.
- [X] T081 [P] [B1] Write `test/b1-board.test.js`: `FR-B1-08` and `FR-B1-10` `filter` defaults to `active`, `active`, `collected`, `cancelled` and `all` are accepted and anything else is `400 bad_request`; `FR-B1-09` three orders placed at 11:02, 11:05 and 11:09 list in that order in `active`, and two orders with the same `submittedAt` (set in the temp DB) list lower number first; `FR-B1-10` Collected #12 (11:02) and #14 (11:09) list #14 first in `collected`, and the same newest-first order, ties higher number first, holds for `cancelled` and `all`; `FR-B1-11` and `FR-B1-18` with yesterday's #9 Collected and #10 Preparing (rows set in the temp DB), `active` and `all` hold #10, and `collected` and `all` don't hold #9; the edge case: an order whose status is changed in the temp DB leaves `active` and joins `collected` on the next request; `FR-B1-12` each order has `number`, `status`, `version`, `placed`, `lines` with only `dishName` and `quantity` (no price), and `total`, and the demo #1 reads 1 × Chicken casado, 1 × Cheese empanada, 2 × Iced tea and 7900; `FR-B1-14` `updated` is the server clock as a `Time`; `FR-B2-06` and `FR-B2-07` `timeLabel` from `src/time.js` gives `11:02` for today, `Yesterday 20:55` and `27 Nov 20:55`, in America/Costa_Rica: at `2026-12-01T05:59:00Z` an order at `2026-11-30T06:00:00Z` is `00:00` (today) and one at `2026-11-30T05:59:00Z` is `Yesterday 23:59`, and `todayIn` and `midnightIn` agree with those times; the same labels with the server started under `TZ=Asia/Tokyo`.
- [X] T082 [P] [B1] Write `test/sc-staff-load.test.js` (research R14): seed 200 active orders through `POST /api/orders`, run 10 signed-in pollers on `GET /api/staff/orders` every 2 s, then place new orders: `SC-001` p95 board load under 2 s, and `SC-002` (new orders part) p95 from the order's `200` to showing in every poller under 5 s. Against `BASE_URL` with `LUIS_PASSWORD` and `ELENA_PASSWORD` when set, else a local server from `test/helpers.js`. Locally it first sets every dish's stock to 999 with `openDb` from `test/helpers.js`, since the seed stock (M1 40, S1 3) runs out long before 200 orders. Against `BASE_URL` there is no `openDb`: the run goes to a test deploy, in opening hours (Railway never sets `TEST_NOW`), whose stock was raised to 999 beforehand with `railway ssh` and `node --input-type=module -e "import { openDb } from './src/db.js'; openDb('/data').exec('UPDATE Dish SET stock = 999')"`; the test reads `GET /api/menu` first and stops with a clear message when `open` is false or a dish it orders has less stock than the run needs.
- [X] T083 [P] [B1] Add the B1 checks to `test/browser/staff-page.test.js`: `FR-B1-02` the page has no sign-up link or account control; `FR-B1-04` a wrong password shows "Wrong username or password" with the username kept and the password cleared; `FR-B1-08` after sign-in, Active is pressed and the Received, Preparing and Ready columns show; `FR-B1-13` an order placed through `POST /api/orders` shows within 5 s, and a picked Cancelled filter stays pressed through the next poll; `FR-B1-14` "Last update {time}" moves on each poll; `FR-B1-15` with the orders request aborted by `page.route`, "Updates stopped. Last update {time}" shows within 5 s with the last cards kept; `FR-B1-16` and `SC-008` when the route is let through again, the warning clears and the current board, with an order placed during the gap, shows within 5 s; `FR-B1-17` Sign out shows "You signed out." and the next orders request gets 401; `FR-AX-02` the new order, the warning and its clearing are announced in the polite region; `FR-AX-03` column headings and cards show the status as text; `FR-AX-01` sign in, the filters and Sign out with the keyboard only; and `reach` entries for Sign in, Sign-in refused, Too many tries (fulfil the sign-in with `429 too_many_tries`), Sign-in ended (`context.clearCookies()`, then the next poll), Signed out, Loading (hold the orders request), Board, Empty column (fulfil the orders answer with only the Received order), Empty filter (fulfil `collected` with `orders: []`) and Stale.

### Implementation for B1

- [X] T084 [P] [B1] Write `src/time.js` (research R7, R8): `todayIn(zone, now)` as `YYYY-MM-DD` from `Intl.DateTimeFormat('en-CA', { timeZone })`; `midnightIn(zone, now)` as `new Date(`${today}T00:00:00${offset}`)` with the offset from `timeZoneName: 'longOffset'`; `timeLabel(at, now, zone)` gives `HH:MM` for today, `Yesterday HH:MM` for the day before, else `D Mon HH:MM` from `Intl.DateTimeFormat('en-GB', …)`; and `time(at, now, zone)` returns `{ at, label }`. Makes the `src/time.js` part of T081 pass.
- [X] T085 [P] [B1] Write `StaffStore` in `src/data/staff-store.js` (plan Class to module map, research R1 to R3): `findEmployee(username)` returns the employee only when `data-model.md` `Employee.onStaff` is 1; `createSession(employeeId, at)` deletes rows past `Session.endsAt`, then inserts `Session.id` from `randomBytes(32).toString('base64url')`, `Session.employeeId`, `Session.startedAt` = `at` and `Session.endsAt` = `at` + 8 h, and returns the id; `findSession(sessionId)` returns `{ id, endsAt, employee: { username, displayName } }` only when the joined `Employee.onStaff` is 1; `endSession(sessionId)` deletes the row; `recentRefusals(address)` returns the 10 newest `RefusedSignIn.at` for `RefusedSignIn.address`; `recordRefusal(address, at)` inserts one row and deletes rows older than 30 minutes.
- [X] T086 [P] [B1] Add `listOrders(statusFilter)` to `OrderStore` in `src/data/order-store.js` (research R7): `statusFilter` is `{ statuses, placedSince, newestFirst, orActive }`; one query on `"Order"` by `data-model.md` (001) `Order.status` and `Order.submittedAt` (`all` is placed since midnight OR active), sorted `submittedAt, number` or `submittedAt DESC, number DESC`; a second query reads the `OrderLine` rows for the listed numbers, grouped in JS into `{ dishName, quantity }`.
- [X] T087 [B1] Write `StaffController` in `src/staff/staff-controller.js` (plan Class to module map), built with `{ orderStore, staffStore, now, timeZone }`: `signIn(username, password, address)` in the order of `contracts/staff-api.md` and research R2 and R3 (blocked address → `too_many_tries` before any password check, and not recorded; `findEmployee`; `checkPassword` against the employee's hash or, when there is none, against a dummy hash made once at construction; a refusal records the address and returns `wrong_sign_in`; success returns `{ sessionId, displayName }` from `createSession`); `signOut(sessionId)` calls `endSession`; `listOrders(statusFilter)` turns `active`, `collected`, `cancelled` or `all` into the store's filter with `midnightIn`, and returns `{ filter, updated, orders }` with every time as a `Time` from `src/time.js`.
- [X] T088 [B1] Add the staff routes and checks to `src/server.js` (plan "Every staff request is checked in the router", research R1, R3, R4): `GET /staff` serves `public/staff.html`; for every non-GET under `/api/staff/`, `Origin` must be present and its host equal `Host`, else `403 cross_site` before anything runs; every staff route except sign-in and sign-out reads the `mesa_staff` cookie, calls `StaffStore.findSession` and refuses with `401 signed_out` unless a session comes back with `endsAt` after the clock's now, then passes the session's employee to the controller; `POST /api/staff/sign-in` (400 for a bad body, 200 with the cookie, plus `; Secure` when `RAILWAY_ENVIRONMENT_NAME` is set, 401, 429), with the address from `req.socket.remoteAddress` or, when `RAILWAY_ENVIRONMENT_NAME` is set, the last `X-Forwarded-For` entry; `POST /api/staff/sign-out` (204, cookie with `Max-Age=0`); `GET /api/staff/orders` (400 for an unknown filter). Build `StaffController` with the zone from `RestaurantStore.readRestaurant()` at startup. Makes T080, T081 and T082 pass.
- [X] T089 [B1] Write `public/staff.html` and `public/js/staff-page.js` (`StaffPage`, the only staff module that touches `document` and `fetch`; research R9, R13): the shell like `index.html` with `/css/staff.css` after `parts.css`, the site header with the staff nav (Board, Sign out; 004 adds Menu, B4 adds Problems), one polite region and one `role="alert"` region; the sign-in card (labelled fields, Sign in, the messages for refused, Too many tries, Sign-in ended and Signed out); the board with the filters as `button.filter aria-pressed`, `p.fresh` "Last update {label}", three columns headed by their status label and count, cards with the number, `placed.label`, "{quantity} × {dishName}" lines and the total with `formatColones`, and the empty blocks "No orders {status}" and "No {filter} orders"; polling every 2 s after the last answer, with `AbortSignal.timeout(5000)`; a failed or late poll keeps the board and shows "Updates stopped. Last update {label}", and the next good answer replaces it all and clears it; a 401 stops polling and shows "Your sign-in ended. Sign in again."; announcements of new order numbers, the warning and its clearing.
- [X] T090 [P] [B1] Create `public/css/staff.css` with the sign-in card and the board from `../005-design-system/contracts/layouts.md` "Staff board `/staff`": the filters and freshness row, the three equal columns at 1280, the wrapping nav and stacked columns under `(width < 60em)`, using only tokens. Makes T083 pass with T089.

### X-Real-IP, the address Railway sets (live check 2026-12-02)

- [X] T337 [B1] The test first (FR-B1-19, research R3), after 001's T336 changes `signIn` in `test/helpers.js`: in `test/b1-sign-in.test.js`, rename the FR-B1-19 test to end "by the X-Real-IP header"; on the Railway server (`env: { RAILWAY_ENVIRONMENT_NAME: 'test' }`), 10 wrong sign-ins with `X-Real-IP: 203.0.113.7` and a different fake `X-Forwarded-For` each time (`192.0.2.{i}`, `i` from 1 to 10) get `401`, the 11th, with `X-Real-IP: 203.0.113.7` and another fake `X-Forwarded-For`, gets `429 {"reason":"too_many_tries"}`, and a correct sign-in with `X-Real-IP: 198.51.100.9` gets `200`. Run it and see it fail: today the 11th gets `401`. Its code task is T338 in `specs/001-customer-ordering/tasks.md`.

**Checkpoint**: `npm test` passes `b1-sign-in`, `b1-board` and `sc-staff-load`; the 10 B1 states pass `checkState` at 1280 and 390; quickstart section 2's sign-in, board and sign-out rows work with curl. This is the MVP: staff can see every order without handwritten tickets.

---

## Phase 4: Story B2 - Inspect an order (Priority: P1)

**Goal**: Opening an order shows its number, time placed, each line with quantity, unit price and subtotal, the total, the status and the history of who changed what and when, with prices as saved when it was accepted.

**Independent Test**: Open orders in each status (history rows set in the temp DB) and compare every field with the stored rows; rename and reprice M1 in the temp DB and check the opened order still shows the old name and price.

### Tests for B2 (write first, see them fail)

- [X] T091 [P] [B2] Write `test/b2-inspect.test.js` (`contracts/staff-api.md` "GET /api/staff/orders/{number}"): `FR-B2-01` the demo #1 placed at 11:02 has `number`, `placed.label` `11:02`, lines with `dishName`, `price`, `quantity` and `subtotal` (4500, 1400, 2 × 1000 = 2000), `total` 7900 and `status` Received; `FR-B2-02` after M1 is renamed and set to 4800 in the temp DB, the line still says Chicken casado at 4500 and the total is 7900; `FR-B2-03` with `StatusChange` rows written in the temp DB (Received → Preparing by luis at 11:10, Preparing → Ready by elena at 11:25), `history` lists them in that order with `employee` Luis and Elena and their labels; `FR-B2-04` with a cancel row and `cancellationReason` set, the answer has the reason and the history's last entry has who and when; `404 not_found` for an unknown number and for `abc`; `FR-B1-07` and `SC-003` `assertStaffOnly` on `GET /api/staff/orders/1`.
- [X] T092 [P] [B2] Add the B2 checks to `test/browser/staff-page.test.js`: `FR-B2-01` opening #1 shows the panel with the number, "Placed 11:30" (the demo server's clock, `MOMENT`, when `demoSet` places it), each line's quantity, unit price and subtotal, the total and the status label; `FR-B2-04` a cancelled order shows the reason in a quoted block, who and when, on #5, which the test cancels itself: the demo set cancels #5 only from T101 on, so while #5 is still Received the test writes through `openDb` #5's `status` Cancelled, `version` 2 and `cancellationReason` "We ran out of rice today. Sorry!" and one `StatusChange` row Received → Cancelled by luis at `2026-11-30T17:20:00Z` with that reason, sees the quoted reason, "Luis" and "11:20", and then puts #5 back (status Received, version 1, reason `NULL`, the row deleted); once T101 has cancelled #5 the test writes nothing and checks the reason, "Luis" and the time of #5's last history entry; `FR-B2-03` and `FR-B2-05` with #1 open, the test writes through `openDb` #1's `status` Preparing and `version` 2 and one `StatusChange` row Received → Preparing by luis at `2026-11-30T17:10:00Z` (the demo set has no history rows until T101), and within 5 s the panel shows Preparing and the history lines read "Placed 11:30" and "Received → Preparing, Luis, 11:10"; the test then puts #1 back (status Received, version 1, the row deleted) so the later states still see the demo set; `FR-AX-01` open and close the order with the keyboard, and Back to board and Escape return focus to the card; and the `reach` entry for Order open.

### Implementation for B2

- [X] T093 [B2] Add `getOrder(number)` to `OrderStore` in `src/data/order-store.js`: the `"Order"` row, its `OrderLine` rows (`data-model.md` (001) `OrderLine.dishName`, `OrderLine.price`, `OrderLine.quantity`) and its `StatusChange` rows ordered by `StatusChange.id`, joined to `Employee.displayName` whether or not the employee is still on the staff; `null` when there is no such order.
- [X] T094 [B2] Add `getOrder(number)` to `StaffController` in `src/staff/staff-controller.js`: the answer in `contracts/staff-api.md` with `subtotal` = price × quantity, `placed` and each history `time` as a `Time`, and `cancellationReason`; B3 adds `moves`, and B4 adds `customerConfirmed` and `notes`.
- [X] T095 [B2] Add `GET /api/staff/orders/{number}` to `src/server.js` (404 for an unknown or non-number). Makes T091 pass.
- [X] T096 [B2] In `public/js/staff-page.js`, open an order from its card in `dialog.panel` with `showModal()`: Back to board, the status label, the lines with `formatColones`, the total, "Placed {label}" then one line per history entry, and for a cancelled order the reason in `blockquote.reason` with who and when; poll `GET /api/staff/orders/{number}` every 2 s while it is open, the same way as the board; on `close`, return focus to the card.
- [X] T097 [P] [B2] Add the order panel's content to `public/css/staff.css` per `../005-design-system/contracts/layouts.md` "Staff board `/staff`", using only tokens. Makes T092 pass with T096.

**Checkpoint**: `npm test` passes `b2-inspect`; Order open passes `checkState`; the kitchen can read every line and price of any order.

---

## Phase 5: Story B3 - Move an order through its statuses (Priority: P1)

**Goal**: Staff move an order Received → Preparing → Ready → Collected, or cancel it before Collected with a reason. Each move checks the version seen and saves the status and its history in one transaction; of two changes on one version, exactly one wins and the other sees what happened.

**Independent Test**: Quickstart section 2 rows "Start preparing" to "Cancel, no reason", and section 3's two-person checks; `b3-status` tries every pair of statuses and 100 concurrent pairs.

### Tests for B3 (write first, see them fail)

- [X] T098 [P] [B3] Add the B3 tests to `test/b3-status.test.js` (`contracts/staff-api.md` "POST /api/staff/orders/{number}/status", research R5, R6): `FR-B3-01` and `FR-B3-02` `canChange` (exported, pure) for all 25 pairs of the 5 statuses gives `null` only for the four forward moves and the three cancels, `final` from Collected and Cancelled, and `not_allowed` with `next` otherwise; the same 25 pairs through the route save only the allowed ones, with `422` and nothing saved for the rest; `FR-B3-03` `moves` in the order answer is the table in `data-model.md` "Order lifecycle" for each status; `FR-B3-04` a cancel with no reason, `''` and `'   '` gives `reason_required`, 201 characters after trimming gives `reason_too_long`, 200 is accepted, and nothing is saved on a refusal; `FR-B3-05` the trimmed reason is in `"Order".cancellationReason`; `FR-B3-06` and `SC-006` every saved change has one `StatusChange` with the old and new status, the session's employee (an `employee: 'elena'` in luis's body is ignored) and the server clock's time; `FR-B3-07` each save adds 1 to `version`, and an old version gets `409`; `FR-B3-08` two changes on the same version with `Promise.all` give one 200 and one 409, and exactly one `StatusChange`; `FR-B3-09` the 409 body holds the current order with its history, whose last entry names who changed it, to what and when, and the DB is the same as before the refused request; `FR-B3-10` after the 409 the order keeps the winner's status and version; `FR-B3-11` a new change on the current version is accepted, and one that is no longer allowed (after the other person cancelled) gets `final`; `400 bad_request` for a version of `1.5` or `"1"` and an unknown `to`; `404` for an unknown order; `FR-A5-09` (001) a cancel gives back no stock; `SC-004` 100 times, two employees on the same version: one 200 and one 409 with the current state, every time; `SC-005` after every test in the file, each order's `StatusChange` rows follow only allowed moves; `FR-B1-07`, `FR-B1-21` and `SC-003` `assertStaffOnly` on the status route, which also covers the edge case of a sign-in that ends while a change is on its way.
- [X] T099 [P] [B3] Add the status-change part of `SC-002` to `test/sc-staff-load.test.js`: with the 10 pollers running, saved status changes show in every poller within 5 s for 95% of changes.
- [X] T100 [P] [B3] Add the B3 checks to `test/browser/staff-page.test.js`: `FR-B3-03` the panel offers Start preparing and Cancel on Received, Mark ready and Cancel on Preparing, Mark collected and Cancel on Ready, and nothing on Collected and Cancelled; `FR-B3-13` Mark collected opens "Mark #3 collected?" with Go back first, and Go back and Escape send no request (counted with `page.on('request')`) and return focus to Mark collected; the cancel form's count changes as the reason is typed; `FR-B3-09` after elena moves #1 through the API, pressing Start preparing shows "Elena changed this order to Preparing at {time}", the current history and the moves still allowed; `FR-B3-10` no second status request is sent after the conflict; `FR-B3-12` a typed reason stays in the field after a conflict until the panel closes; with the status request held by `page.route`, a double press (two `click()`s at once) on Start preparing sends exactly one request (counted with `page.on('request')`), the pressed button shows its busy text with `data-busy`, every move button is `disabled` until the answer arrives, and no conflict with yourself is shown; `FR-B3-14` with `page.route` on the status request aborting it, holding it past 5 s and fulfilling it with `500`, one case at a time: Start preparing on #1 leaves the panel showing Received with its moves, and Confirm cancel on #3 with a typed reason leaves #3 Ready with the reason in the field; the same three cases on `POST /api/staff/sign-in` keep the username and the password; each shows "Not saved. Check the connection." in the alert region; `FR-AX-02` a saved change is announced in the polite region, and a refusal and a conflict in the alert region; `FR-AX-01` every move, the confirm dialog and the cancel form with the keyboard only; and `reach` entries for Ready, Collected, Cancelled, Collect confirm, Cancel form, Change refused (Confirm cancel with only spaces gives "Enter a reason") and Conflict.

### Implementation for B3

- [X] T102 [B3] Write `canChange(from, to, reason)` and `moves(status)` in `src/staff/staff-controller.js`, exported and pure, from one table (research R6): `null`, `final`, `not_allowed` with `next`, `reason_required` or `reason_too_long` on `reason.trim()`.
- [X] T103 [P] [B3] Add `saveStatus(number, to, reason, employee, at)` to `OrderStore` in `src/data/order-store.js` (research R5, plan "A status change is one transaction"): `UPDATE "Order"` setting `data-model.md` `Order.status`, `Order.version` = `version + 1` and, on a cancel, `Order.cancellationReason` `WHERE number = ? AND version = ?`, throwing when `changes` isn't 1; then insert the `StatusChange` row with `StatusChange.orderNumber`, `StatusChange.fromStatus`, `StatusChange.toStatus`, `StatusChange.employeeId` from the session, `StatusChange.changedAt` = `at` and `StatusChange.reason` (only on a cancel). Never touches `Dish.stock` (001 FR-A5-09).
- [X] T104 [B3] Add `changeStatus(number, version, to, reason, employee)` to `StaffController` in `src/staff/staff-controller.js`: inside `OrderStore.transaction`, `getOrder` → `not_found`, a different version → `conflict` with the full `getOrder` answer, `canChange` refusing → its code, else `saveStatus` with the trimmed reason and the clock's now; return the order read again after the commit. Add `moves` to the `getOrder` answer.
- [X] T105 [B3] Add `POST /api/staff/orders/{number}/status` to `src/server.js`: `400` unless `version` is a whole number and `to` is one of the 5 statuses; `200`, `404`, `409` and `422` with the bodies in `contracts/staff-api.md`; the employee from the session only. Makes T098 and T099 pass.
- [X] T101 [B3] In `demoSet` in `test/browser/data-sets.js`, sign in as luis and move the demo orders through `POST /api/staff/orders/{number}/status`: #2 to Preparing, #3 to Ready, #4 to Ready then Collected, #5 to Cancelled with "We ran out of rice today. Sorry!". Needs T105's route, so it comes after it.
- [X] T106 [B3] In `public/js/staff-page.js`, offer the panel's `moves` as buttons (Start preparing, Mark ready, Mark collected, Cancel), sending the version on screen; each is the shared busy button (`<span class="idle">`/`<span class="busy">`, `data-busy`, `../005-design-system/contracts/tokens-and-parts.md` "Button"), and while a move is being sent the pressed button is busy and every move button (and Confirm cancel) is `disabled`, so a double press sends one request and can't make a conflict with yourself; they come back when the answer, a refusal or a network error arrives (T100's double-press check); Mark collected opens `dialog.confirm` on top of the panel and sends only when `returnValue === 'confirm'`, then returns focus (005 research R6); Cancel swaps the moves for the reason `<textarea maxlength="200">` with its count, Confirm cancel (`btn-danger`) and Keep order; a 422 shows its page text ("Move it to {next} first", "Enter a reason", "Use 200 characters or fewer", "This order is {status}. It can't change.") above the moves; a 409 shows "{employee} changed this order to {status} at {label}" from the last history entry, draws the current order and its moves, keeps the typed reason, and sends nothing more; a 200 announces the new status. Every staff save (the moves, sign-in from T089, and Mark handled when B4's T114 adds it) is sent with `AbortSignal.timeout(5000)`, and a network error, a timeout or a `5xx` keeps the fields as typed, leaves the board and panel as they were, and shows "Not saved. Check the connection." in the alert region (FR-B3-14).
- [X] T107 [P] [B3] Add the moves, the cancel form and the refusal and conflict messages in the panel to `public/css/staff.css` per `../005-design-system/contracts/layouts.md` "Staff board `/staff`", using only tokens. Makes T100 pass with T106.

**Checkpoint**: `npm test` passes `b3-status` and `sc-staff-load`; the 7 B3 states pass `checkState`; quickstart sections 2 and 3 work by hand with two browser profiles.

---

## Phase 6: Story B4 - See customer pickups and problem notes (Priority: P2)

**Goal**: The board card and the opened order show "Customer says picked up, {time}" without changing the status, a badge counts unhandled problem notes, and staff mark each note handled exactly once.

**Independent Test**: Set `customerConfirmedAt` and write `ProblemNote` rows in the temp DB (003 writes them later), then check the card, the order, the badge, the problems list and two staff marking the same note at once.

### Tests for B4 (write first, see them fail)

- [X] T108 [P] [B4] Add the B4 tests to `test/b4-problems.test.js` (`contracts/staff-api.md` "GET /api/staff/problems" and "POST /api/staff/problems/{id}/handled"): `FR-B4-01` with `customerConfirmedAt` set on a Ready order, its board order and `getOrder` answer have `customerConfirmed` as a `Time`, and it is `null` on a Received or Cancelled order (the "I got it" on a Cancelled order edge case); `FR-B4-02` setting it leaves `status` and `version` as they were, and luis can still move the order to Collected; `FR-B4-03` `openProblems` on the board answer counts the unhandled notes and is 0 with none; `FR-B4-04` `GET /api/staff/problems` lists only unhandled notes, oldest first by `sentAt` then `id`, each with `id`, `orderNumber`, `text` and `sent`; `FR-B4-05` `getOrder` lists the order's notes handled or not, with `handledBy` and `handledTime` on handled ones; `FR-B4-06` and `SC-006` marking a note handled saves `handled` 1, the session's employee and the server time, and answers `200` with them; `FR-B4-07` two marks at once with `Promise.all` give one 200 and one `409 already_handled` with the first one's `handledBy` and `handledTime`, and the row is written once; `FR-B4-09` the stored note has `handled` 1, and no answer from `GET /api/menu` or `POST /api/orders` holds `handledBy` or `handledAt` (003 checks the tracking page under the same ID); the edge case: a note on an order cancelled afterwards stays in the list until handled; `404` for an unknown note; `FR-B1-07` and `SC-003` `assertStaffOnly` on both routes.
- [X] T109 [P] [B4] Add the B4 checks to `test/browser/staff-page.test.js`: `FR-B4-01` with `customerConfirmedAt` set on #3, its card and panel show "Customer says picked up, {time}" within 5 s; `FR-B4-03` the Problems button shows no number with no unhandled notes; `FR-B4-08` a note written in the temp DB shows the badge "1" within 5 s, and the problems list shows it on its next poll; `FR-B4-04` the list shows each note's order number, text, time sent, Open order and Mark handled; `FR-B4-07` a note handled by elena through the API, then Mark handled on the page, shows "Elena already handled this at {time}"; `FR-AX-02` the badge change is announced; `FR-AX-01` open the problems list, open an order from it and mark a note handled with the keyboard only; and `reach` entries for Problems list, No problems and Note already handled.
- [X] T109a [B4] Add the failed-save check for Mark handled to `test/browser/staff-page.test.js` (`FR-B3-14`, the rule T106 sets for every staff save): with `page.route` on `POST /api/staff/problems/{id}/handled` aborting it, holding it past 5 s and fulfilling it with `500`, one case at a time, Mark handled on #4's note (T110) shows "Not saved. Check the connection." in the alert region, the note stays in the problems list with its Mark handled button, the badge still shows "1", and the note's `handled` is still 0 through `openDb`. Same file as T109, so not in parallel with it.
- [X] T110 [P] [B4] In `demoSet` in `test/browser/data-sets.js`, add the note "My horchata was missing from the bag." on #4 by writing the `ProblemNote` row through `openDb`, as the last line of Seed data in `data-model.md` allows before 003 exists; 003 swaps it for its note route.

### Implementation for B4

- [X] T111 [B4] Add to `OrderStore` in `src/data/order-store.js` (research R10): `listProblems()` returns unhandled notes ordered by `data-model.md` `ProblemNote.sentAt` then `ProblemNote.id`; `markHandled(noteId, employee, at)` runs `UPDATE ProblemNote SET handled = 1, handledBy = ?, handledAt = ? WHERE id = ? AND handled = 0` (`ProblemNote.handled`, `ProblemNote.handledBy`, `ProblemNote.handledAt`) and, when no row changed, reads the note back for who and when, or `null` when there is none; `listOrders` also returns `COUNT(*)` of unhandled notes and each order's `Order.customerConfirmedAt` (001); `getOrder` also returns the order's notes joined to `Employee.displayName`.
- [X] T112 [B4] Add `listProblems()` and `markHandled(noteId, employee)` to `StaffController` in `src/staff/staff-controller.js`, with every time as a `Time`; add `openProblems` to the `listOrders` answer, and `customerConfirmed` (a `Time` only while the status is Ready or Collected, else `null`) to the `listOrders` and `getOrder` answers, and `notes` to `getOrder`.
- [X] T113 [B4] Add `GET /api/staff/problems` and `POST /api/staff/problems/{id}/handled` (`200`, `409 already_handled`, `404`) to `src/server.js`. Makes T108 pass.
- [X] T114 [B4] In `public/js/staff-page.js` and `public/staff.html`: the Problems button with its `.badge` in the staff nav (no number at 0), updated from `openProblems` on each board poll and announced when it changes; the problems list in its own `dialog.panel`, polled every 2 s while open, with Open order and Mark handled for each note, "No open problems" when empty, and "{handledBy} already handled this at {label}" next to the note on a 409; "Customer says picked up, {label}" on the card and in the panel; the order's notes in the panel, handled ones with who and when.
- [X] T115 [P] [B4] Add the badge, the problems panel and the note rows to `public/css/staff.css` per `../005-design-system/contracts/layouts.md` "Staff board `/staff`", using only tokens. Makes T109 and T109a pass with T114.

**Checkpoint**: `npm test` passes `b4-problems`; the 3 B4 states and Ready with "Customer says picked up" pass `checkState`; quickstart section 3's badge and double-mark check works by hand.

---

## Phase 7: Story B5 - Take an employee off the staff (Priority: P3)

**Goal**: `npm run remove-staff -- <username>` takes an employee off the staff: they can't sign in, any sign-in they still have stops working, and their name stays in the history.

**Independent Test**: Quickstart section 4: run the command for a signed-in elena, then check her next poll and change get 401 with nothing saved, a new sign-in fails with the usual message, and #1's history still says Elena.

### Tests for B5 (write first, see them fail)

- [X] T116 [B5] Add the B5 tests to `test/b5-remove-staff.test.js` (`contracts/staff-commands.md` "npm run remove-staff"): `FR-B5-01` `npm run remove-staff -- elena` prints `elena is off the staff.`, exits 0 and sets her `onStaff` to 0; `FR-B5-02` and `FR-B1-04` elena's correct password then gets `401 wrong_sign_in`; `FR-B5-03` and `SC-003` a session elena had before the command gets 401 on her next `GET /api/staff/orders` and on a status change, and nothing is saved; `FR-B5-04` a change elena saved and a note she handled before the command still show "Elena" in `getOrder`'s history and notes; `FR-B5-05` `nobody` prints `No staff member nobody.`, `elena` again prints `elena was already off the staff.`, and no username prints `Usage: npm run remove-staff -- <username>`, each exiting 1 with every `Employee` row unchanged; the command works on a DB that still needs migration step 2.

### Implementation for B5

- [X] T117 [P] [B5] Add `removeEmployee(username)` to `StaffStore` in `src/data/staff-store.js` (research R12): `UPDATE Employee SET onStaff = 0 WHERE username = ? AND onStaff = 1` (`data-model.md` `Employee.onStaff`), returning `removed`, `already_removed` or `unknown`; the row is never deleted.
- [X] T118 [B5] Write `scripts/remove-staff.js` and add `"remove-staff": "node scripts/remove-staff.js"` to `package.json`: open and migrate the DB at `DATA_DIR`, call `removeEmployee`, and print the line and exit with the code in `contracts/staff-commands.md` for each case. Makes T116 pass.

**Checkpoint**: `npm test` passes `b5-remove-staff`; quickstart section 4 works by hand with elena signed in.

---

## Phase 8: Polish and the done gate

**Purpose**: The constitution's done gate for this feature.

- [X] T119 Run `npm run test:browser` and check that `afterAll` finds all 21 staff states checked at 1280 and 390 with the demo set; review every screenshot in `test/browser/screenshots/staff/` against the 005 visual checklist and fix what fails.
- [X] T120 After Ian approves the Board, Ready and Cancelled screenshots, run `npx playwright test --update-snapshots` once to write their 1280 and 390 reference images in `test/browser/staff-page.test.js-snapshots/`, commit them, and add the 6 "approved" rows and the 42 staff review rows to `specs/005-design-system/screenshot-review.md` (columns in `../005-design-system/data-model.md` Review record). Run `npm run test:browser` again and see `toHaveScreenshot` pass.
- [ ] T121 [P] Do the keyboard-only pass in quickstart section 3 at 1280 and 390, and write the date and result in `specs/002-staff-orders/status.md`, one line per story B1 to B5.
- [x] T122 [P] Run quickstart sections 1 to 4 by hand from a fresh clone (setup twice with the variables, `npm test`, the curl table, two browser profiles, remove-staff) and fix any step in `specs/002-staff-orders/quickstart.md` that doesn't match.
- [ ] T123 Run quickstart section 6 on Railway and write the results in `specs/002-staff-orders/status.md`: the deploy log shows the two "created" lines and no password, the cookie has `Secure`, and after 10 wrong sign-ins, each with a different fake `X-Real-IP` and a different fake `X-Forwarded-For`, the 11th gives `429`. If it gives `401`, change research R3 and T088's address rule before the hand-in.
- [X] T124 Check every FR and SC ID in `spec.md` (FR-B1-01 to FR-AX-03, SC-001 to SC-009) and 001's FR-A5-09 appears in at least one test name in this feature's own test files (`test/b1-sign-in.test.js`, `b1-board`, `b2-inspect`, `b3-status`, `b4-problems`, `b5-remove-staff`, `sc-staff-load` and `test/browser/staff-page.test.js`), list any gap with `grep`, and add the missing test. Only these files count, because the FR-AX and SC IDs repeat across features and a match in another feature's test proves nothing for this one.

### Messages in the panels (screen-reader check 2026-12-03)

The automated screen-reader check on 2026-12-03 read Chrome's accessibility tree. It found that `#announce` and `#alert` sit outside `dialog#panel` and `dialog#problems-panel`, so while either is open Chrome hides both (`activeModalDialog`) and nothing written to them is announced. FR-AX-02 already asks for these messages, so no requirement changes. It is not a VoiceOver pass: T275a in 005 still checks the panels by ear.

- [X] T341 The test first (FR-AX-02, research R13). In `test/browser/staff-page.test.js`, add `FR-AX-02 the open order panel exposes a saved status change, a refused change and a conflict to screen readers`: open a new order and press Start preparing ("Order #{n} is now Preparing", polite); press Cancel and Confirm cancel with a reason of spaces ("Enter a reason", assertive); press Keep order, let elena mark it ready through the route, and press Mark ready ("Elena changed this order to Ready at {time}", assertive). Add `FR-AX-02 the open problems list exposes a handled note to screen readers`: Mark handled on the demo note ("Note on #{n} marked handled", polite). After each step, Chrome's accessibility tree (`Accessibility.getFullAXTree` over CDP) has a live region that is not ignored with that text. Run them and see them fail: today Chrome ignores both regions while a panel is open.
- [X] T342 In `public/staff.html` and `public/js/staff-page.js` (research R13): one polite region and one `role="alert"` region (`div.vh`) inside `dialog#panel` and inside `dialog#problems-panel`. `announce` and `alertText` write to `#announce` or `#alert` as before and, while a panel is open, to the matching region in that panel too. An order opened from the problems list is open on top of it, and `dialog#panel` comes first in the page, so the first open panel found is the one on top. A panel's regions are emptied when it closes. Nothing visible changes: every screenshot stays the same. Makes T341 pass.

### Focus after a refused change (screen-reader check 2026-12-03)

The automated screen-reader check on 2026-12-03 found that every move button and Confirm cancel are off while a change saves and focus is put back only after a `200`, so after a conflict and after Confirm cancel with no reason focus had dropped to the page body. The code does the same after any other refusal and when no answer comes. A keyboard or screen reader user loses their place in the order panel. FR-AX-01 and FR-AX-02 already cover this, so no requirement changes. Ian chose this fix on 2026-12-03, knowing that the focus ring then shows in the Change refused and Conflict review screenshots at 1280 and 390. Their rows in 005's `screenshot-review.md` are written after he has looked at them, not in these tasks.

- [X] T347 The test first (FR-AX-01, research R13). In `test/browser/staff-page.test.js`, add `FR-AX-01 after a refused change, a conflict or no answer, focus is back on the reason field, the pressed button, or the order heading when that button is gone`: open a new order, with the panel's own polls aborted so it keeps what it shows. Press Cancel and Confirm cancel with a reason of spaces (`#cancel-reason`). Type a reason, let elena start preparing through the route, and press Confirm cancel (`#confirm-cancel`, which still shows). Press Keep order, let elena mark it ready, and press Mark ready (`#panel-heading`, since Mark ready is gone). With the status route aborted, press Mark collected and Confirm ("Not saved", Mark collected). After each step, `document.activeElement` is the one named. Run it and see it fail: today focus is on the page body.
- [X] T348 In `public/js/staff-page.js` `send()` (research R13): after a refused reason, focus the reason field. After any other refusal, a conflict or no answer, if focus is on the page body or on a control that is off, focus the button for the same move if it still shows, else the order heading. No CSS changes. Makes T347 pass.

---

## Dependencies and execution order

### Phases

- **Setup (Phase 1)**: needs 001's Phase 8 done.
- **Foundational (Phase 2)**: after Setup; blocks every story. T066 first, then the tests T067 to T071 in parallel, with T072 and T074 beside them; T073 → T075. T076, T077 and T078 can run beside the DB work; T079 needs T077 and T078.
- **B1 (Phase 3)**: after Foundational.
- **B2 (Phase 4)**: after B1, for the session check, the router and the page.
- **B3 (Phase 5)**: after B2, since the 409 answer and the moves are part of `getOrder`.
- **B4 (Phase 6)**: its API part needs B2 (`getOrder`), and FR-B4-02's move to Collected needs B3. It edits the same controller, store and page files as B3, so it comes after B3.
- **B5 (Phase 7)**: needs B1 (sign-in) and B3 (the status change in FR-B5-03). It touches only `staff-store.js`, a new script and `package.json`, so it can run beside B4.
- **Polish (Phase 8)**: after every story. T341 seen failing → T342. T347 seen failing → T348.

### Story order

```text
Setup → Foundational → B1 → B2 → B3 ─┬─ B4 ─┬─ Polish
                                     └─ B5 ─┘
```

### Within each story

- The test tasks come first, are run, and fail before the code task that makes them pass.
- Time and store → controller → route → page module → page CSS.
- `test/browser/staff-page.test.js`, `public/js/staff-page.js`, `public/staff.html`, `public/css/staff.css`, `src/staff/staff-controller.js`, `src/data/order-store.js` and `src/server.js` are shared by several stories, so tasks on the same one of them never run in parallel with each other.

## Parallel examples

### Foundational

```text
T067 test/setup.test.js   T068 test/b1-sign-in.test.js   T069 test/b3-status.test.js
T070 test/b4-problems.test.js   T071 test/b5-remove-staff.test.js
beside them: T072 src/server.js (test clock)   T074 src/staff/password.js
beside the DB work: T076 parts.css   T077 states.js   T078 data-sets.js
```

### B1

```text
T080 test/b1-sign-in.test.js   T081 test/b1-board.test.js   T082 test/sc-staff-load.test.js   T083 test/browser/staff-page.test.js
T084 src/time.js   T085 src/data/staff-store.js   T086 src/data/order-store.js
T090 public/css/staff.css (beside T087 to T089)
```

### B2

```text
T091 test/b2-inspect.test.js   T092 test/browser/staff-page.test.js
T097 public/css/staff.css (beside T093 to T096)
```

### B3

```text
T098 test/b3-status.test.js   T099 test/sc-staff-load.test.js   T100 test/browser/staff-page.test.js
T102 src/staff/staff-controller.js (canChange)   T103 src/data/order-store.js (saveStatus)
T101 test/browser/data-sets.js (after T105's route)   T107 public/css/staff.css (beside T104 to T106)
```

### B4 beside B5

```text
T108 test/b4-problems.test.js   T109 test/browser/staff-page.test.js   T110 test/browser/data-sets.js
T116 test/b5-remove-staff.test.js → T117 src/data/staff-store.js → T118 scripts/remove-staff.js
```

## Implementation strategy

### MVP first (B1)

1. Phase 1 and Phase 2. Stop and check: setup twice makes the accounts once, `npm test` passes the schema and account tests.
2. B1. Stop and check: sign in, the board with its filters and freshness line, the stale warning, sign out, and every staff request refused without a sign-in. This is the MVP: the board replaces handwritten tickets.

### Then the rest of the P1 stories

3. B2 (inspect an order), checked with `b2-inspect` and Order open.
4. B3 (move an order), checked with `b3-status`, the 100 concurrent pairs and the 7 B3 states. With B1 to B3 the staff side of one-pager B is complete.

### Then P2 and P3

5. B4 (pickups and problem notes), checked with `b4-problems` and its 3 states.
6. B5 (remove an employee), checked with `b5-remove-staff`.
7. Polish and the done gate, then 003 writes the "I got it" taps and the problem notes this feature shows.

## Notes

- The long-text set (005 FR-D6) needs 004's `POST /api/staff/menu`, so in this feature the staff states run with the demo set only, as 001's menu states do; 004 or 005 adds `longTextSet` and the second loop pass.
- Before 003 exists, tests write "I got it" (`"Order".customerConfirmedAt`) and `ProblemNote` rows straight into the temporary DB through `openDb`, as the last line of Seed data in `data-model.md` allows. Rows from another day or time (yesterday's orders, history at 11:10) are written the same way.
- `test/setup.test.js` changes from `user_version` 1 to 2 here (T067); 001's seed checks in it stay.
- Commit after each task or each red-green pair.
