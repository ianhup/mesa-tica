# Implementation Plan: Staff Order Management

**Branch**: `03-plan-staff` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-staff-orders/spec.md`

## Summary

Luis signs in at `/staff` with an account that setup made. The password is checked against a
`node:crypto` scrypt hash, and the server answers with an 8-hour session in a cookie that is
`HttpOnly`, `SameSite=Strict`, and `Secure` on Railway. The page polls the board every 2 seconds,
so new orders, other staff's changes and the problems badge show within 5 seconds. When it can't
reach the server, it keeps the last board and says updates stopped. Opening an order shows its
saved lines, its history and the moves still allowed. A move sends the version Luis saw, and in
one `OrderStore.transaction` the server checks that version, checks the move with `canChange`,
and writes the status and its `StatusChange` together, as in `B3-update-status.mmd`. A stale
version gets one 409 with the current order, and nothing is resent. Staff mark problem notes
handled, and a command takes an employee off the staff. This feature builds on 001: the same
server, SQLite file, migrations, setup script, headers, design values and test harness, plus one
migration step, two stores' worth of methods, one controller and one page.

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node 24, as in 001.

**Primary Dependencies**: None at runtime. Built-ins only: `node:http`, `node:sqlite`, `node:crypto` (`scrypt`, `timingSafeEqual`, `randomBytes`), `node:util`. No new development tool. The browser tests use 001's `@playwright/test` and `axe-core`.

**Storage**: The same `$DATA_DIR/mesa.sqlite`. Migration step 2 adds `Employee`, `Session`, `RefusedSignIn`, `StatusChange` and `ProblemNote` ([data-model.md](data-model.md)).

**Testing**: `node --test` for everything except the browser, and `playwright test` for `test/browser/`, as in 001 R13. `test/helpers.js` gains a clock the test can move forward, staff passwords for setup, and a sign-in helper (research R14).

**Target Platform**: The same Railway service, behind HTTPS. Staff use the counter computer, tablets and phones.

**Project Type**: The same web service. One more page (`/staff`) and 7 API routes.

**Performance Goals**: SC-001: 95% of board loads within 2 s with 10 staff and 200 active orders. SC-002: 95% of changes on every open board within 5 s.

**Constraints**: 001's constraints, plus: a status change checks the version the employee saw and writes the status and its history in one transaction; sessions end 8 hours after sign-in; non-GET staff requests from another origin are refused (FR-B1-21); a refused sign-in takes the same time whatever the reason; 10 refusals per address in 15 minutes.

**Scale/Scope**: 2 staff accounts, about 10 staff at once, 200 active orders, 1 page, 7 routes, 2 commands.

No item is NEEDS CLARIFICATION. The choices left open are settled in [research.md](research.md).

## Constitution Check

*GATE: must pass before Phase 0 research, and is checked again after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| I. Tests first | Every FR and SC has a test named with its ID, written first and seen failing. Speed, freshness, concurrency and access are checked by scripts. | Pass | Pass. Every ID is mapped in Test Plan below. SC-001 and SC-002 are a load script, SC-004 sends 100 concurrent pairs, SC-003 and SC-009 are access scripts, and SC-007 is a timing script. |
| II. Everyone can use it | WCAG 2.2 AA, keyboard only, screen reader, live regions for every change without a page load, status as text, a keyboard pass for `/staff`. | Pass | Pass. Native buttons and `<dialog>` (R13), one polite region and one alert region covering every FR-AX-02 event, axe on every staff state at 1280 and 390, and the keyboard pass in quickstart step 3. |
| III. Customer privacy | Staff passwords only as salted scrypt hashes, sessions in HttpOnly cookies, no staff names on the tracking page. | Pass | Pass. `scrypt:<salt>:<key>` (R2), `HttpOnly; SameSite=Strict`, plus `Secure` on Railway (R1). Passwords come from variables and are never printed (R11). A note's `handledBy` is sent only on `/api/staff/*`, and 003 reads only `handled` (R10). No customer fields are added. |
| IV. Simple stack | Node 24 built-ins, zero runtime dependencies, no new dev tools, no outside services, polling every 2 s. | Pass | Pass. Only `node:` imports, no new devDependencies, polling every 2 s with a 5 s timeout (R9), and no WebSockets or SSE. |
| V. A good look, desktop first | Shared tokens and parts, 1280 then 390, every Screen State designed, screenshots at both widths. | Pass | Pass. `staff.css` uses only `tokens.css` values and the shared parts (badge, status label, card, message). All 21 Screen States are captured at both widths, and staff Board, Ready and Cancelled are reference images (005 FR-D6-08). |

There are no violations, and nothing goes in Complexity Tracking.

## Class to module map

These are the names from `docs/project2/diagrams/03-class.mmd`, which has this feature's
additions since 2026-11-29 ([research R15](research.md#r15-class-diagram-additions)).

| Class | Kind | Module | Methods built here |
|---|---|---|---|
| `StaffPage` | page | `public/staff.html` + `public/js/staff-page.js` | The DOM wiring for every staff action: sign in, sign out, filters, polling, open order, moves, the collect confirm, the cancel form, the problems list, mark handled. It is the only staff module that touches `document` and `fetch`. |
| `StaffController` | controller | `src/staff/staff-controller.js` | `signIn(username, password, address)`, `signOut(sessionId)`, `listOrders(statusFilter)`, `getOrder(number)`, `changeStatus(number, version, to, reason, employee)`, `canChange(from, to, reason)` (pure, exported), `listProblems()`, `markHandled(noteId, employee)`. Built with `{ orderStore, staffStore, now, timeZone }`. |
| `StaffStore` | handler | `src/data/staff-store.js` | `findEmployee(username)`, `createSession(employeeId, at)`, `findSession(sessionId)`, `endSession(sessionId)`, `removeEmployee(username)`, `recentRefusals(address)`, `recordRefusal(address, at)` |
| `OrderStore` | handler | `src/data/order-store.js` (from 001) | adds `listOrders(statusFilter)`, `getOrder(number)`, `saveStatus(number, to, reason, employee, at)`, `listProblems()`, `markHandled(noteId, employee, at)` |
| `StatusChange`, `ProblemNote` | entity | tables | every diagram field |
| `Employee`, `Session`, `RefusedSignIn` | entity | tables | [data-model.md](data-model.md) |

Two small helpers that aren't classes: `src/staff/password.js` (`hashPassword`, `checkPassword`,
used by the controller and by setup) and `src/time.js` (`todayIn`, `midnightIn`, `timeLabel`,
which 003 can reuse).

**A status change is one transaction.** `changeStatus` calls `OrderStore.transaction(() => {
getOrder → same version? → canChange → saveStatus })`, the order drawn in B3. `saveStatus`
updates `"Order"` (status, `version + 1`, cancel reason) `WHERE number = ? AND version = ?` and
inserts the `StatusChange` row, so both writes commit or neither does. A different version returns
409 with the current order before any write. A refused move returns 422 before any write.
`DatabaseSync` is synchronous and `transaction` refuses Promises (001 R4), so two requests can't
interleave inside it (research R5).

**Every staff request is checked in the router.** `src/server.js` checks `Origin` on every
non-GET `/api/staff/*` request (R4), then `findSession` on every route except sign-in and
sign-out (R1), and passes the session's employee to the controller. 004's menu routes under
`/api/staff/` get both checks with no extra code.

## Project Structure

### Documentation (this feature)

```text
specs/002-staff-orders/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R15
├── data-model.md        # Phase 1: migration step 2, lifecycle, seed accounts
├── quickstart.md        # Phase 1: run and check end to end
├── contracts/
│   ├── staff-api.md     # /staff, the 7 /api/staff routes, the access rules, reason codes
│   └── staff-commands.md  # setup accounts, remove-staff
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

Only the files this feature adds or changes. Everything else is 001's layout.

```text
package.json              # + "remove-staff": "node scripts/remove-staff.js"
src/
├── server.js             # + /staff page, /api/staff/* routes, Origin and session checks, cookie
├── db.js                 # + migration step 2
├── time.js               # new: todayIn, midnightIn, timeLabel (restaurant zone)
├── data/
│   ├── order-store.js    # + listOrders, getOrder, saveStatus, listProblems, markHandled
│   └── staff-store.js    # new: StaffStore
└── staff/
    ├── staff-controller.js  # new: StaffController (B)
    └── password.js       # new: scrypt hash and check
scripts/
├── setup.js              # + luis and elena from LUIS_PASSWORD and ELENA_PASSWORD, only if missing
└── remove-staff.js       # new: takes an employee off the staff
public/
├── staff.html            # new: StaffPage markup
├── css/staff.css         # new: board columns, order dialog, problems list, 1280 then 390
└── js/staff-page.js      # new: StaffPage, DOM
test/
├── helpers.js            # + a clock you can move, staff passwords, signIn(baseUrl, user)
├── b1-sign-in.test.js
├── b1-board.test.js
├── b2-inspect.test.js
├── b3-status.test.js
├── b4-problems.test.js
├── b5-remove-staff.test.js
├── sc-staff-load.test.js
└── browser/
    ├── staff-page.test.js
    └── staff-page.test.js-snapshots/  # reference images: Board, Ready, Cancelled at 1280 and 390
```

**Structure Decision**: The same single project as 001. Module B goes in `src/staff/`, next to
`src/ordering/`, as the 001 plan expects. `StaffStore` joins the shared stores in `src/data/`
because the router's session check and 004 both use it. The page reuses `format.js`
(`formatColones`), `tokens.css` and `parts.css` from 001.

## Test Plan (requirement → test file)

Each test name starts with its ID, for example
`FR-B3-08 two changes on the same version save exactly one`.

| File | Covers |
|---|---|
| `b1-sign-in.test.js` | FR-B1-01, -02 (no route makes or edits an account), -03 (both accounts reach every route), -04, -05, -06 (the clock moved to 7:59 and 8:00 after sign-in), -07 (every staff route without a session, with an ended one, and with a deleted one), -17, -19, -20, -21 (missing `Origin` and a foreign `Origin` on every non-GET route, nothing saved). Cookie flags, with and without `RAILWAY_ENVIRONMENT_NAME`. The DB holds no plaintext password. SC-003, SC-007 (timing), SC-009. |
| `b1-board.test.js` | FR-B1-08 (`active` is the default), -09, -10, -11, -12, -14, -18, the edge cases for ties and for an order leaving a filter, FR-B2-06, -07 (`timeLabel` today, yesterday and older; midnight in Costa Rica) |
| `b2-inspect.test.js` | FR-B2-01, -02 (a dish renamed and repriced after the order), -03, -04 |
| `b3-status.test.js` | FR-B3-01, -02 (every pair of the 5 statuses through `canChange` and through the route), -04 (empty, spaces, 200 and 201 characters), -05, -06, -07, -08, -09, -10 (the conflict answer has the current order and history; nothing changes after it), -11, 001 FR-A5-09 (a cancel gives back no stock). SC-004 (100 concurrent pairs), SC-005, SC-006 |
| `b4-problems.test.js` | FR-B4-01, -02, -03, -04, -05, -06, -07 (two concurrent marks), -09 (the stored state; no `handledBy` or `handledAt` on any non-staff route. 003's tests check the tracking page text under the same ID), the edge case for a note on a cancelled order. SC-006 for handled notes |
| `b5-remove-staff.test.js` | FR-B5-01, -02, -03 (a live session gets 401 on its next poll and its next change, with nothing saved), -04, -05 (unknown and already removed: exit 1, nothing changed). Setup's account rules from [staff-commands.md](contracts/staff-commands.md). |
| `sc-staff-load.test.js` | SC-001 and SC-002 locally (10 pollers, 200 active orders), and against Railway with `BASE_URL` |
| `browser/staff-page.test.js` | FR-B1-08 (columns), -13, -15, -16, -17, FR-B2-05, FR-B3-03, -12, -13 (Go back sends nothing), -14 (a move, a cancel with a typed reason and a sign-in, each with its request aborted, held past 5 s and answered `500`: nothing on screen changes, what was typed stays, "Not saved. Check the connection." in the alert region), FR-B4-08, FR-AX-01 to -03, SC-008. Every Screen State from `test/browser/states.js` at 1280 and 390 px, with the demo set and the long-text set, goes through 005's `checkState`: axe finds 0 violations, no sideways scroll at 320 to 1920 px, no cut-off or overlapping text, 44 × 44 targets at 390, focus never covered, text at 200%, no request to another site; with the demo set a screenshot is saved for review (005 FR-D6-07, contracts/browser-checks.md). Board, Ready and Cancelled are also compared with their reference images by `toHaveScreenshot` (005 FR-D6-08, SC-009). |

## Complexity Tracking

Nothing to justify. This feature adds no dependencies and no development tools. It uses 001's
`@playwright/test` and `axe-core`, which are already approved.
