---

description: "Task list for 003 Order Tracking, built after 002 Staff Order Management"
---

# Tasks: Order Tracking

**Input**: Design documents from `specs/003-order-tracking/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/tracking-api.md](contracts/tracking-api.md), [quickstart.md](quickstart.md). 001 and 002 are done: the server, the SQLite file with migration steps 1 and 2, setup with the staff accounts, `src/time.js`, the test clock, `test/helpers.js` with the staff helpers, the design files and the browser harness are in place ([../001-customer-ordering/tasks.md](../001-customer-ordering/tasks.md) T001 to T064, [../002-staff-orders/tasks.md](../002-staff-orders/tasks.md) T065 to T124). The shared design files follow [../005-design-system/contracts/tokens-and-parts.md](../005-design-system/contracts/tokens-and-parts.md), [layouts.md](../005-design-system/contracts/layouts.md) and [browser-checks.md](../005-design-system/contracts/browser-checks.md).

**Tests**: Required. Constitution I says the test for a requirement comes before its code. Each test name starts with its ID, for example `FR-C1-08 every token that matches nothing gets the same answer` (plan, Test Plan). Write the test, run it, **see it fail**, then write the code until it passes. A test task always comes before the code task for the same requirement.

**Organization**: The task IDs go on from 002's last task (T124), so this list starts at T125. There is no project setup and no migration here (data-model "No migration step"): Phase 1 only checks the starting point, and Phase 2 adds what every tracking story needs (test helpers, the tracking rows in the browser registry, the demo tracking links, the two shared parts tracking is the first to use, the SC-003 procedure and the browser loop). Then one phase per story, C1 to C5, in the spec's priority order. Each story has its own test file and a checkpoint where it can be checked on its own.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: can run in parallel (a different file, and no dependency on a task that isn't done)
- **[C1]…[C5]**: the story from spec.md (User Story 1 to 5 = Story C1 to C5). Setup, Foundational and Polish tasks have no story label.
- Paths are from the repository root: `src/`, `public/`, `test/` (plan, Project Structure).

---

## Phase 1: Setup (the starting point)

**Purpose**: Make sure 001 and 002 are really finished before anything is added to them.

- [ ] T125 Check the starting point in `test/`: on this branch, `npm run setup` then `npm test` and `npm run test:browser` pass with 001's and 002's suites, and `PRAGMA user_version` in `data/mesa.sqlite` is 2. If anything fails, fix it under 001 or 002 first.
  Run 2026-12-02: `npm test` passed (151 tests). `npm run test:browser` failed 6 tests, all on check 12 in `test/browser/checks.js` (FR-D6-08, matches the reference image), because the reference images only came in `ae51988`. Not passed as written.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The helpers every tracking test uses, the tracking rows and demo links for the browser harness, the parts tracking is the first page to need, and the SC-003 procedure that must exist before the page code.

**⚠️ CRITICAL**: No story work starts until this phase is done.

- [X] T126 Extend `test/helpers.js` (research R11): `placeTracked(server, items)` posts to `POST /api/orders` with a fresh `submissionId` (default items the demo cart 1 × M1, 1 × S2, 2 × D2) and returns `{ number, token }`, the token cut from `trackingLink`; `moveOrder(server, cookie, number, ...steps)` takes each step as a status or `['Cancelled', reason]`, reads the version from `GET /api/staff/orders/{number}` and posts `POST /api/staff/orders/{number}/status` with `staffFetch`, failing on anything but `200`; `trackFetch(server, path, { method, body })` fetches `/api/track/<path>` with no cookie and returns `{ status, headers, body }` with `body` parsed as JSON when it is JSON.
- [X] T127 [P] Add the 16 tracking rows to `STATES` in `test/browser/states.js`, right after the menu rows and before the staff rows (the order is menu, tracking, staff, menu admin, as in `../005-design-system/data-model.md` "States registry"), in the order of the spec's Screen States table (Loading, Can't load, Link not valid, Received, Preparing, Ready, "Ready, tapped", Collected, Cancelled, Stale, Note form, Note refused, Not sent, Note sent, Note seen, Note window closed), `page: 'tracking'`, `key: true` only for Received, Ready and Cancelled.
- [X] T128 [P] In `demoSet(server)` in `test/browser/data-sets.js`, keep each demo order's token from its `trackingLink` in `roles.tracking` under the same names as `roles.orders` (`received`, `preparing`, `ready`, `collected`, `cancelled`), per the Demo set in `../005-design-system/data-model.md`.
- [X] T129 [P] Add to `public/css/parts.css` the two parts 001 and 002 left for the tracking page, per `../005-design-system/contracts/tokens-and-parts.md`, using only `var(--…)`: the large status label (`.status.status-lg`, `--text-3xl`) and the steps (`ol.steps` with `li[data-step="done|current|todo"]`, a wrapping flex row, the current step bold in terracotta with a thick underline, to-come steps muted). The step icons wait for 005's `public/img/`.
- [X] T130 [P] Write `specs/003-order-tracking/usability-procedure.md` for SC-003 (research R12): the task (open the link for an order in each status and say what the status is and whether to go pick it up), the pass mark (9 of 10 test users with basic smartphone skills within 15 seconds, without help), what counts as help, how to time it, and a results table marked "not measured" until test users exist. Constitution I: this is written before any page code.
- [X] T131 Create `test/browser/tracking-page.test.js` with the loop from browser-checks.md "How a page test uses them": `beforeAll` starts one server at `MOMENT` with `test/helpers.js` and runs `demoSet`; a `reach` map from state name to setup function, empty for now; one test per tracking state × `WIDTHS` that calls `reach[state]` then `checkState(page, { page: 'tracking', state, width, set: 'demo' })`; `afterAll` fails if any tracking state in `STATES` was never checked. Run `npm run test:browser` and see the 32 tracking state tests fail.

**Checkpoint**: `npm test` still passes 001's and 002's suites with the new helpers; the tracking loop runs and fails only on unreached states.

---

## Phase 3: Story C1 - Open the order from its tracking link (Priority: P1) 🎯 MVP

**Goal**: Helen opens `/track/{token}` with no sign-in and sees only that order: its number, lines, total, time placed, status and the time of the current status. Every wrong, cut-short or missing token, and every order number, gets the same "not valid" answer with no order data. No staff detail is ever sent.

**Independent Test**: Quickstart section 2 (the page, the order, the wrong tokens, the log); in the browser, open a demo link and compare every field, then open `/track/`, `/track/1` and a changed token and see "This link is not valid" with no order data.

### Tests for C1 (write first, see them fail)

- [X] T132 [P] [C1] Write `test/c1-open.test.js` (plan Test Plan, `contracts/tracking-api.md`), with orders from `placeTracked` and moves from `moveOrder`: `FR-C1-01` `GET /api/track/<token>` with no cookie or auth header gives `200`, and `GET /track/<token>` gives `200` HTML; `FR-C1-02` two orders, each token's answer holds only its own number and lines; `FR-C1-03` the demo order's answer has `number`, `lines` 1 × Chicken casado, 1 × Cheese empanada, 2 × Iced tea, `total` 7900, `placed.label` the time placed and `status` Received; `FR-C1-04` after M1 is renamed and repriced in the temp DB through `openDb`, the line still reads Chicken casado and the total 7900; `FR-C1-05` an order placed at 20:55 Costa Rica time reads `20:55`, then `Yesterday 20:55` after `clock.advance` of 24 h, then `28 Nov 20:55` after 48 h; `FR-C1-06`, `FR-C1-07`, `FR-C1-08` and `SC-004` (research R11) `/api/track/`, 100 random 22-character tokens, every one-character change of a real token, every cut-short prefix and the order number each get `404 {"reason":"not_found"}` with the same body and the same headers (apart from `Date`) as `GET /api/nothing`; `FR-C1-09`, `FR-C1-10` and `SC-005` after luis and elena both move the order and a `ProblemNote` row written through `openDb` is marked handled by elena through 002's route, the answer's keys at every depth equal the contract's key list, and the body holds no `Luis`, `Elena`, `luis`, `elena`, the token, `version`, `price` or `handled` key; `SC-005` 1,000 orders placed through `POST /api/orders` (stock raised in the temp DB) have 22-character base64url tokens, all different; `FR-C1-11` `Cache-Control: no-store` and `Referrer-Policy: no-referrer` on `/track/<token>` and `/api/track/<token>`; `FR-C1-12` the CSP `default-src 'self'` on `/track/<token>`, and no `http://` or `https://` in `public/track.html`, `public/css/tracking.css` and `public/js/tracking-page.js`; `FR-C1-13` after every request in the file, `server.output()` holds `GET /api/track/:token 200` and `404` lines and none of the tokens used; `FR-C1-14` a Collected and a Cancelled order still answer `200` with their final status (and the reason) after `clock.advance` of 3 days; `FR-C1-15` a Received order has `statusTime: null`, and after Preparing then Ready, `statusTime` is the time of the Ready move only; `GET /track`, `/track/x` and `/track/<token>` serve the same bytes (research R1).
- [X] T133 [P] [C1] Write `test/sc-tracking-load.test.js` (research R11): 100 pollers on `GET /api/track/<token>` every 2 s while luis moves orders with `moveOrder`; `SC-001` 95% of saved changes show in every poller within 5 s. Against `BASE_URL` with `LUIS_PASSWORD` and `ELENA_PASSWORD` when set, else a local server from `test/helpers.js`. Locally it first sets every dish's stock to 999 with `openDb` from `test/helpers.js`, since the seed stock (M1 40) runs out before the run ends. Against `BASE_URL` there is no `openDb`: the run goes to a test deploy, in opening hours (Railway never sets `TEST_NOW`), whose stock was raised to 999 beforehand with `railway ssh` and `node --input-type=module -e "import { openDb } from './src/db.js'; openDb('/data').exec('UPDATE Dish SET stock = 999')"`; the test reads `GET /api/menu` first and stops with a clear message when `open` is false or a dish it orders has less stock than the run needs. This is the server half of C2's 5 s promise; the page half is in T140.
- [X] T134 [P] [C1] Add the C1 checks to `test/browser/tracking-page.test.js`: `FR-C1-01` a fresh context with no cookies opens the `received` demo link and shows the order; `FR-C1-03` the page shows `#1`, "Placed {time}", "1 × Chicken casado", "1 × Cheese empanada", "2 × Iced tea", ₡7,900 and Received; `FR-C1-06` `/track/`, `/track/1`, the token with one character changed and the token cut short each show "This link is not valid" with the hint to check the confirmation, and no order number, line, total or status in the DOM; and `reach` entries for Loading (hold the `GET` with `page.route`), Link not valid and Received.

### Implementation for C1

- [X] T135 [P] [C1] Add `findByToken(token)` to `OrderStore` in `src/data/order-store.js` (research R3): `WHERE trackingToken = ?` on the whole value, reading only the columns in `data-model.md` "What tracking reads": `Order.number`, `Order.status`, `Order.submittedAt`, `Order.total`, `Order.cancellationReason`, `Order.customerConfirmedAt`; `OrderLine.dishName` and `OrderLine.quantity` ordered by `OrderLine.id`; `StatusChange.changedAt` of the row with the highest `StatusChange.id` for the order; `ProblemNote.text`, `ProblemNote.sentAt` and `ProblemNote.handled`. Returns `null` when nothing matches. Never selects `*`.
- [X] T136 [C1] Write `TrackingController` in `src/tracking/tracking-controller.js` (plan Class to module map), built with `{ orderStore, restaurantStore, now }`: `getTracking(token)` returns `{ reason: 'not_found' }` for a token not matching `^[A-Za-z0-9_-]{22}$` before any DB call, and for a `null` from `findByToken`; otherwise it reads the zone from `restaurantStore.readRestaurant()` on each call and builds the answer key by key in the order of the contract, never by spreading a row: `number`, `status`, `placed` and `gotIt` as a `Time` from `src/time.js` (`gotIt` `null` when empty), `statusTime` `null` for Received else the `Time` of the latest change (`data-model.md` "Derived, never stored" `statusTime`), `lines` as `{ dishName, quantity }`, `total`, `cancellationReason`, `note` as `{ text, sent, seen }` or `null`, and `checked` as `time(now)`. `pickupInstructions` and `contact` start `null` (C3 and C5 fill them), and `canConfirm` and `noteOpen` start `false` (C4 and C5).
- [X] T137 [C1] Add the tracking routes to `src/server.js` (research R1, R2): `GET /track` and `GET /track/{anything}` serve `public/track.html` with `Cache-Control: no-store` added; `GET /api/track/{token}` matches `^/api/track/([^/]+)$` on the raw path with no decoding and answers `200` or the router's own `404 {"reason":"not_found"}`; the log line uses the route pattern `/api/track/:token`, never the path. Build `TrackingController` with the stores and the server clock. Makes T132 and T133 pass.
- [X] T138 [C1] Write `public/track.html` and `public/js/tracking-page.js` (`TrackingPage`, the only tracking module that touches `document` and `fetch`; research R8, R10): the shell like `index.html` with `/css/tracking.css` after `parts.css`, one polite region and one `role="alert"` region; read the token from `location.pathname`; one `GET /api/track/<token>` for now; the Loading block "Loading your order…"; on `404` the "This link is not valid" block with the hint to check the link from the confirmation; on `200` the status area with the status label `status status-lg`, and the order details card with `#{number}`, "Placed {placed.label}", one "{quantity} × {dishName}" line each and the total with `formatColones` from `format.js`. Every server text goes in with `textContent`.
- [X] T139 [P] [C1] Create `public/css/tracking.css` with the one column `--read-max` wide and centred, the status area card and the order details card, per `../005-design-system/contracts/layouts.md` "Tracking page `/track/{token}`", using only tokens. Makes T134 pass with T138.

**Checkpoint**: `npm test` passes `c1-open` and `sc-tracking-load`; Loading, Link not valid and Received pass `checkState` at 1280 and 390; quickstart section 2 works with curl. This is the MVP: Helen can open her order, and only hers, from the link.

---

## Phase 4: Story C2 - Follow the status automatically (Priority: P1)

**Goal**: The open page checks every 2 seconds, shows "Last checked {time}" to the second, and says "Updates unavailable. Last checked {time}" when a check fails, takes over 5 s, or the last good one is more than 5 s old. The warning clears only after a check that works, and only after the current order is on screen.

**Independent Test**: Open the page, move the order from the staff side and time it; abort the checks and see the warning with the kept status; let them through again and see the current status, then the warning clear; pause the clock, jump 11 minutes and fire `visibilitychange`.

### Tests for C2 (write first, see them fail)

- [X] T140 [P] [C2] Write `test/c2-follow.test.js`: `FR-C2-03` `secondsLabel(zone, at)` gives `11:20:04` for `2026-11-30T17:20:04Z` in America/Costa_Rica, the same with the server started under `TZ=Asia/Tokyo`; the answer's `checked.at` is the server clock and `checked.label` is to the second, and moves on by one second after `clock.advance(1000)`; `FR-C2-02` luis moves the order to Preparing between two `GET`s, and the second one shows Preparing, `statusTime` the time of the move and a later `checked` with seconds. See them fail (C1's `checked` has no seconds).
- [X] T141 [P] [C2] Add the C2 checks to `test/browser/tracking-page.test.js` (research R5, R11), with `page.clock` driving time: `FR-C2-01` a `GET` goes out about every 2 s with no action, and never two at once; `FR-C2-02` a move made with `moveOrder` shows within 5 s with no reload; `FR-C2-03` "Last checked {time}" moves on with each good check; `FR-C2-04` a `GET` that never answers counts as failed after 5 s, and with every answer held 4 s and the page in view the warning never shows; `FR-C2-05` with `page.route('**/api/track/**', r => r.abort())`, "Updates unavailable. Last checked {time}" and "May be out of date" show within 5 s with the last status kept; `FR-C2-06` and `FR-C2-07` with #1 moved to Ready during the gap, the route let through again but the answer held, the warning is still there, and once the answer arrives Ready shows and then the warning clears; spec C2 scenario 5, a good check then a failed one brings the warning back with the new time; the edge case of a status skipping steps, Preparing to Collected while offline, shows Collected only; `FR-C2-08` with the first `GET` aborted, "Can't load your order right now. Trying again." shows and "This link is not valid" never does, and the order shows once a check works; `FR-C2-09` with the clock paused, the system time set 11 minutes later and `visibilitychange` fired, the warning shows at once and a `GET` goes out right away, and the warning clears only when it works; a `404` stops the checks; checks go on after Collected and Cancelled; `SC-002` and `SC-006` over 20 cut-and-restore rounds; `FR-AX-02` the warning, its clearing and a status change (only when the status differs) are announced in the polite region; and `reach` entries for Can't load and Stale.

### Implementation for C2

- [X] T142 [P] [C2] Add `secondsLabel(zone, at)` to `src/time.js` (research R4): `HH:MM:SS` in the zone from `Intl.DateTimeFormat('en-GB', { timeZone, hour12: false, … })`. `timeLabel` and `todayIn` stay as they are.
- [X] T143 [C2] In `src/tracking/tracking-controller.js`, set `checked` to `{ at, label: secondsLabel(zone, now) }`. Makes T140 pass.
- [X] T144 [C2] In `public/js/tracking-page.js` (research R5): one `GET` at a time, the next one 2 s after the last ends with `setTimeout`, each with `AbortSignal.timeout(5000)`; keep `lastOkAt`, `failed` and `sentAt` (when the check in flight started); while the page stays in view, a 1-second tick shows stale only for a failed check (`failed`) or a late one (`Date.now() - sentAt > 5000` with the check still in flight), never for the time since the last good check alone (FR-C2-04); on `visibilitychange` to visible, stale when `failed` or `Date.now() - lastOkAt > 5000` (FR-C2-09), and the return also starts a check at once; stale shows the warning message "Updates unavailable. Last checked {checked.label}" above the status area and "May be out of date" under the status label, keeping the last order; only a `200` sets `lastOkAt` and clears `failed`, and it renders the new order before it clears the warning; before the first `200` a failed check shows the Can't load block "Can't load your order right now. Trying again."; a `404` shows Link not valid and stops; any other answer, a network error or a timeout is a failed check; keep checking after Collected and Cancelled; the freshness line `p.fresh` "Last checked {checked.label}"; announce a status change only when it differs from the last one, and the warning and its clearing.
- [X] T145 [P] [C2] Add the stale warning above the status area, the muted "May be out of date" and the freshness line's place to `public/css/tracking.css` per `../005-design-system/contracts/layouts.md` "Tracking page `/track/{token}`" (stale state note), using only tokens. Makes T141 pass with T144.

**Checkpoint**: `npm test` passes `c2-follow`; Can't load and Stale pass `checkState`; quickstart section 4's stop-the-server and lock-the-phone steps work by hand.

---

## Phase 5: Story C3 - Know what to do when Ready or Cancelled (Priority: P1)

**Goal**: Every status is written in words with its explanation and the time it was reached. Ready shows the order number in large text, the restaurant's pickup instructions and "Pay at pickup: {total}". Cancelled shows the reason as written and the restaurant's contact. The link keeps working after the end.

**Independent Test**: Open the page for an order in each status and check the words, the time line, and that pickup instructions show only on Ready and the contact only on Cancelled; put `<b>` and a URL in a cancel reason and see it as plain text.

### Tests for C3 (write first, see them fail)

- [X] T146 [P] [C3] Write `test/c3-status.test.js` (`contracts/tracking-api.md`, research R8): `FR-C3-02` a Ready order's `pickupInstructions` is the setup text "Collect at the Mesa Tica pickup counter. Show your order number and pay at collection."; `FR-C3-03` it is `null` on Received, Preparing, Collected and Cancelled; `FR-C3-04` a Cancelled order has the trimmed reason "We ran out of fish today" and `contact`, and `contact` is `null` on Received, Preparing, Ready and same-day Collected; `FR-C3-05` a cancel reason holding `<b>bold</b>`, `https://example.com` and a line break comes back exactly as saved; `FR-C3-06` `pickupInstructions` and `contact` equal the `Restaurant` row, and after the row is changed in the temp DB through `openDb` the next answer has the new values; the edge case: an order cancelled before its link is first opened answers Cancelled with the reason and contact. See them fail.
- [X] T147 [P] [C3] Add the C3 checks to `test/browser/tracking-page.test.js`: `FR-C3-01` each demo status shows its word and explanation, and the time line "Placed {time}" alone on Received, "Preparing since {time}", "Ready since {time}", "Collected at {time}" and "Cancelled at {time}"; `FR-C3-02` Ready shows "Your order is ready for pickup", the number in `--text-3xl`, the pickup instructions and "Pay at pickup: ₡…" with the order's total; `FR-C3-03` no pickup instructions on the other statuses; `FR-C3-04` Cancelled shows the reason in `blockquote.reason` and the contact; `FR-C3-05` a reason with `<b>` and a URL makes no `b` or `a` element; the steps show Received, Preparing, Ready, Collected with the right `data-step` and `aria-current`, all four done on Collected and no steps on Cancelled; `FR-AX-03` and `FR-C1-09` each status label holds the status as text, and no staff name is in the DOM; and `reach` entries for Preparing, Ready, Collected and Cancelled.

### Implementation for C3

- [X] T148 [C3] In `getTracking` in `src/tracking/tracking-controller.js`, send `pickupInstructions` from `readRestaurant()` only when the status is Ready, and `contact` only when it is Cancelled (`data-model.md` "Derived, never stored" `pickupInstructions` and `contact`; C5 adds the closed note window). Makes T146 pass.
- [X] T149 [C3] In `public/js/tracking-page.js` (research R8): one object holding the five status words and FR-C3-01 explanations; the time line per the contract's "What the page shows from it"; the Ready block with "Your order is ready for pickup", the number in large text, the pickup instructions and "Pay at pickup: {formatColones(total)}"; the Cancelled block with the reason in `blockquote.reason` and the contact; the steps from the status (none on Cancelled); every server text with `textContent`.
- [X] T150 [P] [C3] Add the Ready look (success background, thick green border) and the Cancelled look (error background and border) of the status area, the large order number and the steps under it to `public/css/tracking.css` per `../005-design-system/contracts/layouts.md` "Tracking page `/track/{token}`" (state notes), using only tokens. Makes T147 pass with T149.

**Checkpoint**: `npm test` passes `c3-status`; Preparing, Ready, Collected and Cancelled pass `checkState`; quickstart section 3's Ready and Cancelled rows work with curl.

---

## Phase 6: Story C4 - Tap "I got it" (Priority: P2)

**Goal**: While the order is Ready, Helen taps "I got it". The first tap's time is saved once, the status stays Ready, and the page thanks her in place of the button. A tap on any other status saves nothing and shows the current status.

**Independent Test**: Tap "I got it" on a Ready order twice and from two pages: one time saved, status and version unchanged, the button gone; tap on every other status: `422 not_ready`, nothing saved.

### Tests for C4 (write first, see them fail)

- [X] T151 [P] [C4] Write `test/c4-got-it.test.js` (`contracts/tracking-api.md` "POST /api/track/{token}/got-it", research R6): `FR-C4-01` `canConfirm` is `true` only on Ready before a tap, and `false` on the other four statuses and after a tap; `FR-C4-02` the first tap answers `200` with `gotIt` its time, and a second tap after `clock.advance` answers the same `gotIt`; 002's `GET /api/staff/orders/{number}` then shows `customerConfirmed` with that time; `FR-C4-03` `"Order".status` and `version` are unchanged after the tap, and luis's move to Collected on the version he read before the tap still saves; `FR-C4-04` the `200` body is the full `getTracking` answer; `FR-C4-05` on Received, Preparing, Collected and Cancelled, and on an order cancelled after its page last saw Ready, the tap gets `422 {"reason":"not_ready","tracking":{…}}` with the current status and `customerConfirmedAt` stays `NULL`; the token rule on `…/got-it` (missing, wrong shape, unknown) gives the same `404` as T132; `FR-C1-13` the log shows `POST /api/track/:token/got-it` and never the token; a request body is ignored; `SC-007` 100 Ready orders each get two taps at once with `Promise.all`: one time saved each, and no status changed; before placing the 100 orders, set every dish's stock to 999 with `openDb` (the seed's M1 40 runs out). See them fail.
- [X] T152 [P] [C4] Add the C4 checks to `test/browser/tracking-page.test.js`: `FR-C4-01` "I got it" shows only on Ready; `FR-C4-04` tapping it shows "Thanks. You said you got it at {time}. The restaurant will mark it collected.", the button is gone, the status stays Ready and focus moves to the message; spec C4 scenario 4, after `moveOrder` to Collected the page shows Collected within 5 s; `FR-C4-05` with the order cancelled through the API while the page shows Ready, the tap shows Cancelled with the reason and no thanks line; `FR-C4-06` with the `POST` aborted, "Not sent. Try again." shows in the alert region and the button stays; `FR-C2-10` and spec C4 scenario 8, with the `GET`s aborted and the warning showing, the tap still saves and shows the thanks line, and the warning stays until a `GET` works; the edge case of two pages on one link, a tap on one shows on the other within 5 s; `FR-AX-01` the tap with the keyboard only; `FR-AX-02` the saved and the refused tap are announced; and `reach` entries for "Ready, tapped" and Not sent (the aborted tap).

### Implementation for C4

- [X] T153 [P] [C4] Add `saveConfirmation(number, at)` to `OrderStore` in `src/data/order-store.js` (research R6): `UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ? AND status = 'Ready' AND customerConfirmedAt IS NULL`, per `data-model.md` "What tracking writes" `Order.customerConfirmedAt`; it never touches `Order.status` or `Order.version`.
- [X] T154 [C4] Add `confirmPickup(token)` to `TrackingController` in `src/tracking/tracking-controller.js`: the token shape check, then in one `OrderStore.transaction`: `findByToken` → `not_found`; status not Ready → `not_ready` with the current answer; `customerConfirmedAt` empty → `saveConfirmation(number, now)`; return the answer read again. In `getTracking`, set `canConfirm` to `status === 'Ready' && gotIt === null` (`data-model.md` "Derived, never stored" `canConfirm`).
- [X] T155 [C4] Add `POST /api/track/{token}/got-it` to `src/server.js`: match `^/api/track/([^/]+)/got-it$` on the raw path, read no body, answer `200`, `404` or `422` with the bodies in the contract, and log `/api/track/:token/got-it`. Makes T151 pass.
- [X] T156 [C4] In `public/js/tracking-page.js` (research R10): a native `<button class="btn btn-primary">I got it</button>` in the Ready block while `canConfirm`; on `200`, draw the answer, replace the button with the thanks line (`tabindex="-1"`, focused) and announce it in the polite region, without counting it as a check (the warning stays); on `422 not_ready`, draw `tracking` and announce the new status; anything else shows "Not sent. Try again." in the alert region and keeps the button. Makes T152 pass.

**Checkpoint**: `npm test` passes `c4-got-it`; "Ready, tapped" and Not sent pass `checkState`; quickstart section 3's "I got it" row works with curl, and 002's board shows "Customer says picked up".

---

## Phase 7: Story C5 - Send a problem note (Priority: P2)

**Goal**: On a Ready order, or a Collected one until the end of the day it was collected, Helen sends one note of 1 to 200 characters. It is saved once, shown back with its time and "Sent. The restaurant will look at it.", then "The restaurant has seen your note" once staff mark it handled, with no staff name. After the window closes with no note, the page shows the restaurant's contact instead.

**Independent Test**: Send notes on orders in each status: accepted only on Ready and same-day Collected, saved once (resend and 100 concurrent pairs), refused when a different second note comes; mark it handled from the staff side and see `seen`; move the clock past midnight and see `contact` in place of the field.

### Tests for C5 (write first, see them fail)

- [X] T157 [P] [C5] Write `test/c5-note.test.js` (`contracts/tracking-api.md` "POST /api/track/{token}/note", research R7): `FR-C5-01` `canSendNote` (exported, pure) and `noteOpen` in each status: `true` on Ready and same-day Collected with no note, else `false`; `FR-C5-02` `''`, `'   '`, 201 characters after trimming give `422 note_empty` or `note_too_long` and save nothing, 200 characters is saved trimmed, and a missing or non-string `text` or a non-object body gives `400 bad_request`; `FR-C5-03` Received, Preparing and Cancelled give `422 note_closed` with `tracking` and save nothing; an order Collected at 21:40 still takes a note after `clock.advance` to 23:59, and refuses one at 00:00; `FR-C5-04` the same text sent twice gives two `200`s and one row, and 100 Ready orders each get two identical notes at once with `Promise.all`: one row each (`SC-007` for notes), with every dish's stock set to 999 through `openDb` before the 100 orders are placed; `FR-C5-05` a different second note gives `422 note_exists` with the saved note in `tracking` and no new row; `FR-C5-06` the answer's `note` has the text, `sent` as a `Time` and `seen: false`; `FR-C5-07` after 002's `POST /api/staff/problems/{id}/handled`, `seen` is `true`; `FR-C5-08` the answer then holds no `handledBy`, handled time or staff name; `FR-C5-10` `name`, `phone` and `email` sent with the note are stored nowhere in the SQLite file; `FR-C5-11` a Collected order from an earlier day with no note has `contact` set and `noteOpen: false`, and one with a note has `contact: null`; `FR-C3-05` a note with `<b>`, a URL and a line break comes back exactly as saved; the edge cases: a note on a Ready order keeps its text and `seen` after the order is Collected, and after it is Cancelled; the token rule on `…/note` gives the same `404` as T132; `FR-C1-13` the log shows `POST /api/track/:token/note` and never the token. See them fail.
- [X] T158 [P] [C5] Add `SC-008` to `test/sc-tracking-load.test.js`: with the 100 pollers running, each order gets a note through the route, luis marks the notes handled, and `seen: true` shows in every poller within 5 s for 95% of them.
- [X] T159 [P] [C5] Add the C5 checks to `test/browser/tracking-page.test.js`: `FR-C5-01` "Problem with your order?" and the note field show on Ready and Collected, and not on Received, Preparing or Cancelled; `FR-C5-02` the count shows characters left as Helen types, and Send with an empty, spaces-only or over-200 text shows "Write what went wrong" or "Keep it under 200 characters" with no request sent (counted with `page.on('request')`); `FR-C5-06` a sent note shows its text, "Sent {time}" and "Sent. The restaurant will look at it.", the field is gone and focus moves to the message; `FR-C5-07` and `FR-C5-08` after luis marks it handled through the API, "The restaurant has seen your note" shows within 5 s with no staff name or reply; `FR-C5-09` with the `POST` aborted, "Not sent. Try again." shows and the typed text stays in the field; spec C5 scenario 8 and the midnight edge case, a `422 note_closed` keeps the typed text visible and shows the contact; `FR-C5-11` on a server whose clock is the next day, the Collected order shows "To report a problem, contact the restaurant: {contact}" and no field; `FR-C3-05` a note with `<b>` and a URL makes no `b` or `a` element; `FR-C2-10` with the `GET`s aborted, Send still works; `FR-AX-01` write and send a note with the keyboard only; `FR-AX-02` sent, refused and seen are announced; and `reach` entries for Note form, Note refused, Note sent, Note seen and Note window closed.
- [X] T160 [P] [C5] In `demoSet` in `test/browser/data-sets.js`, replace 002's `openDb` write of the note "My horchata was missing from the bag." on #4 with `POST /api/track/<token>/note` on `roles.tracking.collected`, as 002's T110 left for this feature.

### Implementation for C5

- [X] T161 [P] [C5] Add `saveNote(number, text, at)` to `OrderStore` in `src/data/order-store.js` (research R7): one `INSERT INTO ProblemNote` of `ProblemNote.orderNumber`, `ProblemNote.text` (already trimmed by the controller) and `ProblemNote.sentAt` = `at`, leaving `ProblemNote.handled` at its default, per `data-model.md` "What tracking writes". The table's `UNIQUE` and length `CHECK` stay 002's backstops.
- [X] T162 [C5] Add to `TrackingController` in `src/tracking/tracking-controller.js` (research R7): `canSendNote(order, now)`, exported and pure, true when the status is Ready, or Collected and `todayIn(zone, statusTime) === todayIn(zone, now)`; `sendNote(token, text)` in the contract's order of checks: not a string → `bad_request`; trimmed text empty → `note_empty`, over 200 → `note_too_long` (`data-model.md` `ProblemNote.text`); the token shape check; then in one `OrderStore.transaction`: `findByToken` → `not_found`; a note already there → the answer for the same trimmed text, `note_exists` for other text; `canSendNote` false → `note_closed`; else `saveNote(number, trimmed, now)`; return the answer read again. In `getTracking`, set `noteOpen` to `canSendNote(order, now) && note === null`, and also send `contact` on a Collected order whose window has closed with no note (`data-model.md` "Derived, never stored" `noteOpen` and `contact`).
- [X] T163 [C5] Add `POST /api/track/{token}/note` to `src/server.js`: match `^/api/track/([^/]+)/note$` on the raw path, parse the JSON body with 001's body reader, pass only `text` to `sendNote`, answer `200`, `400`, `404` or `422` with the bodies in the contract, and log `/api/track/:token/note`. Makes T157 and T158 pass.
- [X] T164 [C5] In `public/js/tracking-page.js` and `public/track.html` (research R10): the note card with "Problem with your order?" and a native `<form>` with a `<label>`, `<textarea maxlength="200">`, the count linked with `aria-describedby` and Send, shown while `noteOpen`; check empty and too long before sending, with the field's error text in the alert region; on `200`, replace the form with the note, "Sent {sent.label}" and "Sent. The restaurant will look at it." (`tabindex="-1"`, focused), later "The restaurant has seen your note" when `seen`, each announced once; on `422 note_exists` or `note_closed`, draw `tracking` and keep the typed text visible; anything else shows "Not sent. Try again." and keeps the text in the field; with `contact` on a Collected order, "To report a problem, contact the restaurant: {contact}". Every note text with `textContent`.
- [X] T165 [P] [C5] Add the note card, the sent and seen note, and the closed-window line to `public/css/tracking.css` per `../005-design-system/contracts/layouts.md` "Tracking page `/track/{token}`", using only tokens. Makes T159 pass with T164.

**Checkpoint**: `npm test` passes `c5-note` and `sc-tracking-load`; the 5 C5 states pass `checkState`; quickstart section 3's note, second note and seen rows work with curl, and 002's problems badge counts the note.

---

## Phase 8: Polish and the done gate

**Purpose**: The constitution's done gate for this feature.

- [X] T166 Run `npm run test:browser` and check that `afterAll` finds all 16 tracking states checked at 1280 and 390 with the demo set; review every screenshot in `test/browser/screenshots/tracking/` against the 005 visual checklist and fix what fails.
- [X] T167 After Ian approves the Received, Ready and Cancelled screenshots, run `npx playwright test --update-snapshots` once to write their 1280 and 390 reference images in `test/browser/tracking-page.test.js-snapshots/`, commit them, and add the 6 "approved" rows and the 32 tracking review rows to `specs/005-design-system/screenshot-review.md` (columns in `../005-design-system/data-model.md` Review record). Run `npm run test:browser` again and see `toHaveScreenshot` pass.
- [ ] T168 [P] Do the keyboard-only pass in quickstart section 4 at 1280 and 390, and write the date and result, plus SC-003 "not measured" (research R12), in `specs/003-order-tracking/status.md`, one line per story C1 to C5.
- [ ] T169 [P] Run quickstart sections 1 to 5 by hand from a fresh clone (`npm test`, the curl tables, the browser with `/staff` beside it, `TEST_NOW` the next day) and fix any step in `specs/003-order-tracking/quickstart.md` that doesn't match.
- [X] T170 Run quickstart section 6 on Railway and write the results in `specs/003-order-tracking/status.md`: `Cache-Control: no-store` and `Referrer-Policy: no-referrer` on the live `/track/<token>`, the logs show `/api/track/:token` and never a token, and, optionally, `sc-tracking-load` against `BASE_URL`. Done 2026-12-02 on deployment `9a38a8e5` (`42ed05d`): both headers there, the app's log lines show `/api/track/:token` and no token; `sc-tracking-load` not run (it places orders). Railway's own HTTP log keeps full paths (status.md).
- [X] T171 Check every FR and SC ID in `spec.md` (FR-C1-01 to FR-C1-15, FR-C2-01 to FR-C2-10, FR-C3-01 to FR-C3-06, FR-C4-01 to FR-C4-06, FR-C5-01 to FR-C5-11, FR-AX-01 to FR-AX-03, SC-001, SC-002 and SC-004 to SC-008) appears in at least one test name in this feature's own test files (`test/c1-open.test.js`, `c2-follow`, `c3-status`, `c4-got-it`, `c5-note`, `sc-tracking-load` and `test/browser/tracking-page.test.js`), list any gap with `grep`, and add the missing test. Only these files count, because the FR-AX and SC IDs repeat across features and a match in another feature's test proves nothing for this one. SC-003 is covered by `usability-procedure.md`.

---

## Dependencies and execution order

### Phases

- **Setup (Phase 1)**: needs 002's Phase 8 done.
- **Foundational (Phase 2)**: after Setup; blocks every story. T126 first; T127 to T130 in parallel; T131 needs T127 and T128.
- **C1 (Phase 3)**: after Foundational. Every other story reads the order through C1's `findByToken`, `getTracking`, route and page.
- **C2 (Phase 4)**: after C1.
- **C3 (Phase 5)**: after C1. It needs nothing from C2, but edits the same controller, page and CSS files, so it runs before or after C2, not at the same time.
- **C4 (Phase 6)**: after C1 and C3 (the button sits in C3's Ready block). Its FR-C2-10 check needs C2's stale rule.
- **C5 (Phase 7)**: after C1 and C3 (the closed window uses C3's `contact`). Its FR-C2-10 check needs C2. It needs nothing from C4 but shares every source file with it, so it runs before or after C4, not at the same time.
- **Polish (Phase 8)**: after every story.

### Story order

```text
Setup → Foundational → C1 ─┬─ C2 ─┬─ C4 ─┬─ Polish
                           └─ C3 ─┘─ C5 ─┘
```

### Within each story

- The test tasks come first, are run, and fail before the code task that makes them pass.
- Store and time → controller → route → page module → page CSS.
- `test/browser/tracking-page.test.js`, `test/sc-tracking-load.test.js`, `public/js/tracking-page.js`, `public/track.html`, `public/css/tracking.css`, `src/tracking/tracking-controller.js`, `src/data/order-store.js` and `src/server.js` are shared by several stories, so tasks on the same one of them never run in parallel with each other.

## Parallel examples

### Foundational

```text
T127 test/browser/states.js   T128 test/browser/data-sets.js   T129 public/css/parts.css
T130 specs/003-order-tracking/usability-procedure.md
```

### C1

```text
T132 test/c1-open.test.js   T133 test/sc-tracking-load.test.js   T134 test/browser/tracking-page.test.js
T135 src/data/order-store.js (findByToken)
T139 public/css/tracking.css (beside T136 to T138)
```

### C2

```text
T140 test/c2-follow.test.js   T141 test/browser/tracking-page.test.js
T142 src/time.js (secondsLabel)
T145 public/css/tracking.css (beside T143 and T144)
```

### C3

```text
T146 test/c3-status.test.js   T147 test/browser/tracking-page.test.js
T150 public/css/tracking.css (beside T148 and T149)
```

### C4

```text
T151 test/c4-got-it.test.js   T152 test/browser/tracking-page.test.js
T153 src/data/order-store.js (saveConfirmation)
```

### C5

```text
T157 test/c5-note.test.js   T158 test/sc-tracking-load.test.js   T159 test/browser/tracking-page.test.js   T160 test/browser/data-sets.js
T161 src/data/order-store.js (saveNote)
T165 public/css/tracking.css (beside T162 to T164)
```

## Implementation strategy

### MVP first (C1)

1. Phase 1 and Phase 2. Stop and check: 001's and 002's suites still pass, and the tracking loop fails only on unreached states.
2. C1. Stop and check: the link opens the order with no sign-in, every wrong token and order number gets the same 404, no staff detail is sent, and the headers and logs are right. This is the MVP: Helen can see her order, and only hers.

### Then the rest of the P1 stories

3. C2 (follow the status), checked with `c2-follow`, the cut-and-restore rounds and Can't load and Stale.
4. C3 (Ready or Cancelled), checked with `c3-status` and the four status states. With C1 to C3 one-pager C is complete.

### Then P2

5. C4 ("I got it"), checked with `c4-got-it`, the 100 concurrent pairs and its 2 states.
6. C5 (problem note), checked with `c5-note`, the midnight window and its 5 states.
7. Polish and the done gate.

## Notes

- No migration, no new table and no new dependency (data-model "No migration step", plan Complexity Tracking). If `sc-tracking-load` slows as `StatusChange` grows, research R4's index is migration step 4 (004 uses step 3); it is not added before that.
- C1 sends every key in the contract from the start, so FR-C1-10's key test holds throughout; `pickupInstructions`, `contact`, `canConfirm` and `noteOpen` start at `null` or `false`, and C3, C4 and C5 each fill theirs after their own test fails on it. The same goes for `checked`, which C1 labels to the minute and C2 to the second.
- `SC-001` is written in C1 (T133), because it checks the read path C1 builds and must fail before that code exists; the page half of the 5 s promise is C2's browser test.
- Before C5, C1's key test writes its `ProblemNote` row through `openDb`, as 002 did; from C5 on, the demo note goes through the note route (T160).
- The long-text set (005 FR-D6) needs 004's `POST /api/staff/menu`, so in this feature the tracking states run with the demo set only, as 001's and 002's do; 004 or 005 adds `longTextSet` and the second loop pass.
- Commit after each task or each red-green pair.
