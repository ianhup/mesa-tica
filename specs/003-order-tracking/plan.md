# Implementation Plan: Order Tracking

**Branch**: `03-plan-tracking` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-order-tracking/spec.md`

## Summary

Helen opens `/track/{token}` from her confirmation, with no sign-in. The page is the same file for
every path, and it asks `GET /api/track/{token}`. `TrackingController.getTracking(token)` finds the
order only with `OrderStore.findByToken(token)`, which matches the whole 128-bit token and reads
only the columns the page may see. Every token that matches nothing gets the same 404, so no
answer says which orders exist, and no staff name is ever read. The page checks every 2 seconds,
gives up on a check after 5 seconds, and says "Updates unavailable" when a check fails or is late, or, when the page comes back into view,
when the last good one is more than 5 seconds old (research R5), as in `C2-follow-status.mmd`. Ready shows the pickup
instructions and "Pay at pickup", Cancelled the reason and the contact (`C3-ready-or-cancelled.mmd`).
"I got it" sets `Order.customerConfirmedAt` once, and a problem note adds one `ProblemNote` row,
each in one `OrderStore.transaction` (`C4-confirm-pickup.mmd`, `C5-send-note.mmd`). This feature builds on 001 and 002: the same server, SQLite
file, migrations, headers, `src/time.js`, design values and test harness, with no new table and
no migration step. It adds one controller, two store methods and one page.

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node 24, as in 001.

**Primary Dependencies**: None at runtime. Built-ins only, as in 001 and 002. No new development tool. The browser tests use 001's `@playwright/test` and `axe-core`.

**Storage**: The same `$DATA_DIR/mesa.sqlite`. No migration step: "I got it" writes `"Order".customerConfirmedAt` (001, step 1) and a note writes a `ProblemNote` row (002, step 2) ([data-model.md](data-model.md)).

**Testing**: `node --test` for everything except the browser, and `playwright test` for `test/browser/`, as in 001 R13. Orders are placed through `POST /api/orders` and moved through the staff routes with 002's sign-in helper and test clock (research R11).

**Target Platform**: The same Railway service, behind HTTPS. Customers use current browsers on phones, tablets and computers.

**Project Type**: The same web service. One more page (`/track/{token}`) and 3 API routes.

**Performance Goals**: SC-001: 95% of staff changes show on 100 open tracking pages within 5 s. SC-008: "seen" within 5 s in 95% of tests.

**Constraints**: 001's and 002's constraints, plus: the token is the only key, and every miss gets the same 404; the answer holds only the FR-C1-10 fields and never a staff name; `Cache-Control: no-store` and `Referrer-Policy: no-referrer` on the page and the API; tokens never logged; a check every 2 s, 5 s timeout, stale after 5 s without a good check.

**Scale/Scope**: about 100 tracking pages at once (about 50 small requests a second), 1 page, 3 routes, no commands.

No item is NEEDS CLARIFICATION. The choices left open are settled in [research.md](research.md).

## Constitution Check

*GATE: must pass before Phase 0 research, and is checked again after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| I. Tests first | Every FR and SC has a test named with its ID, written first and seen failing. Freshness, access and concurrency are checked by scripts. SC-003 gets a written procedure with a pass mark before the page code. | Pass | Pass. Every ID is mapped in Test Plan below. SC-004 tries every kind of wrong token, SC-007 sends 100 concurrent pairs, SC-001 and SC-008 are a load script, and SC-003's procedure is planned (research R12). |
| II. Everyone can use it | WCAG 2.2 AA, keyboard only, screen reader, live regions for every change without a page load, status in words, a keyboard pass for `/track/{token}`. | Pass | Pass. Native button and form, focus moved to the message that replaces a control, one polite region and one alert region covering every FR-AX-02 event (R10), axe on every tracking state at 1280 and 390, and the keyboard pass in quickstart step 4. |
| III. Customer privacy | The token is the only key, an order number opens nothing, a wrong token shows nothing, `no-referrer` and `no-store`, nothing from other sites, tokens never logged, no staff names, nothing beyond C1 to C3. | Pass | Pass. A shape check and a whole-token match with one 404 for every miss (R1), the headers and the route-pattern log (R2), a column list that never reads staff fields plus a key test on the answer (R3), and no personal field on the note (contract). |
| IV. Simple stack | Node 24 built-ins, zero runtime dependencies, no new dev tools, no outside services, polling every 2 s. | Pass | Pass. Only `node:` imports, no new devDependencies, no new table, polling every 2 s with a 5 s timeout (R5), no WebSockets, SSE or push. |
| V. A good look, desktop first | Shared tokens and parts, 1280 then 390, every Screen State designed, screenshots at both widths. | Pass | Pass. `tracking.css` uses only `tokens.css` values and the shared parts (status label, card, button, field, message, freshness line), one column at both widths (005 FR-D3-13). All 16 Screen States are captured at both widths, and tracking Received, Ready and Cancelled are reference images (005 FR-D6-08). |

There are no violations, and nothing goes in Complexity Tracking.

## Class to module map

These are the names from `docs/project2/diagrams/03-class.mmd`, which has this feature's additions
since 2026-11-29 ([research R13](research.md#r13-class-diagram-additions)).

| Class | Kind | Module | Methods built here |
|---|---|---|---|
| `TrackingPage` | page | `public/track.html` + `public/js/tracking-page.js` | The DOM wiring for every tracking action: read the token from the path, check every 2 s, the stale rule, render each status, "I got it", the note form and its count, "Not sent. Try again.", the live regions. It is the only tracking module that touches `document` and `fetch`. |
| `TrackingController` | controller | `src/tracking/tracking-controller.js` | `getTracking(token)`, `confirmPickup(token)`, `sendNote(token, text)`, `canSendNote(order, now)` (pure, exported). Built with `{ orderStore, restaurantStore, now }`. |
| `OrderStore` | handler | `src/data/order-store.js` (from 001) | adds `findByToken(token)`, `saveConfirmation(number, at)`, `saveNote(number, text, at)` |
| `RestaurantStore` | handler | `src/data/restaurant-store.js` (from 001) | uses `readRestaurant()` for the zone, the pickup instructions and the contact (C3) |
| `Order`, `OrderLine`, `StatusChange`, `ProblemNote` | entity | tables from 001 and 002 | only the columns in [data-model.md](data-model.md) |

One small helper that isn't a class: `src/time.js` (from 002) gains `secondsLabel(zone, at)` for
"Last checked 11:20:04". `timeLabel` and `todayIn` are reused as they are.

**The token is the only key.** `getTracking` refuses a token of the wrong shape before the DB, and
`findByToken` runs `WHERE trackingToken = ?` on the whole value. Both misses, and the router's own
404 for `/api/track/`, return the same `404 {"reason":"not_found"}` (research R1). No tracking
route takes an order number.

**A tap or a note is one transaction.** `confirmPickup` calls `OrderStore.transaction(() => {
findByToken → Ready? → saveConfirmation })`, and `sendNote` calls `OrderStore.transaction(() => {
findByToken → note already there? → canSendNote → saveNote })`, the order drawn in C4 and C5. The status
and `version` never change, so a tap never makes a staff move stale (research R6, R7).

## Project Structure

### Documentation (this feature)

```text
specs/003-order-tracking/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R13
├── data-model.md        # Phase 1: what tracking reads and writes, the status table
├── quickstart.md        # Phase 1: run and check end to end
├── contracts/
│   └── tracking-api.md  # /track, the 3 /api/track routes, the token rule, the answer's keys, reason codes
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

Only the files this feature adds or changes. Everything else is 001's and 002's layout.

```text
src/
├── server.js             # + /track page (no-store), /api/track/* routes
├── time.js               # + secondsLabel
├── data/
│   └── order-store.js    # + findByToken, saveConfirmation, saveNote
└── tracking/
    └── tracking-controller.js  # new: TrackingController (C)
public/
├── track.html            # new: TrackingPage markup
├── css/tracking.css      # new: one column, status at the top, steps, 1280 then 390
└── js/tracking-page.js   # new: TrackingPage, DOM
specs/003-order-tracking/
└── usability-procedure.md  # SC-003, written before the page code (research R12)
test/
├── c1-open.test.js
├── c2-follow.test.js
├── c3-status.test.js
├── c4-got-it.test.js
├── c5-note.test.js
├── sc-tracking-load.test.js
└── browser/
    ├── tracking-page.test.js
    └── tracking-page.test.js-snapshots/  # reference images: Received, Ready, Cancelled at 1280 and 390
```

**Structure Decision**: The same single project as 001. Module C goes in `src/tracking/`, next to
`src/ordering/` and `src/staff/`, as the 001 plan expects. The new store methods join `OrderStore`
in `src/data/`, because the tap and the note belong to `Order`. The page reuses `format.js`
(`formatColones`), `tokens.css` and `parts.css` from 001.

## Test Plan (requirement → test file)

Each test name starts with its ID, for example
`FR-C1-08 every token that matches nothing gets the same answer`.

| File | Covers |
|---|---|
| `c1-open.test.js` | FR-C1-01, -02 (two orders, each link shows only its own), -03, -04 (a dish renamed and repriced after the order), -05 (`timeLabel` today, yesterday and older), -06, -07 (the order number, a prefix, one character changed), -08 (identical status, body and headers for every miss), -09 and -10 (the answer's keys at every depth equal the contract list; no staff name or username anywhere in the body, after Luis and Elena both changed the order and handled its note), -11 (`no-store` and `no-referrer` on `/track/{token}` and `/api/track/{token}`), -12 (CSP header; no `http(s)://` in `track.html`, `tracking.css`, `tracking-page.js`), -13 (the token never appears in server output for any tracking route), -14 (Collected and Cancelled 3 days later), -15 (Received has `statusTime: null`). SC-004, SC-005 (1,000 tokens: 22 characters, all different, from `randomBytes(16)`) |
| `c2-follow.test.js` | FR-C2-02 (a staff change shows in the next `getTracking`), -03 (`checked` to the second in restaurant time) |
| `c3-status.test.js` | FR-C3-02, -03 (`pickupInstructions` only when Ready), -04 (reason and `contact` when Cancelled), -05 (a reason and a note with `<b>`, a URL and line breaks come back exactly as saved), -06 (the instructions and contact equal the `Restaurant` row) |
| `c4-got-it.test.js` | FR-C4-01 (`canConfirm` in each status), -02 (a second tap keeps the first time), -03 (status and `version` unchanged, and a staff move on the version seen before the tap still saves), -05 (each non-Ready status, and Cancelled after the page saw Ready: `422 not_ready`, nothing saved). SC-007 (100 concurrent pairs of taps: one time saved each) |
| `c5-note.test.js` | FR-C5-01 (`noteOpen` in each status), -02 (empty, spaces only, 200 and 201 characters, not a string), -03 (each closed status; Collected at 21:40, then the clock moved to 23:59 and to 00:00), -04 (the same text resent, and 100 concurrent pairs: one row), -05 (a different second note: `422 note_exists`), -06, -07 (`seen` after 002's mark handled), -08 (no `handledBy` or handled time in the answer), -10 (the route reads only `text`), -11 (`contact` on a Collected order from an earlier day with no note). The edge cases for a note on a Ready order that is then Collected or Cancelled. SC-007 for notes |
| `sc-tracking-load.test.js` | SC-001 and SC-008 locally (100 pollers every 2 s while staff change orders and mark notes), and against Railway with `BASE_URL` |
| `browser/tracking-page.test.js` | FR-C1-01, -03, -06 (the page text), FR-C2-01, -04 (a check that hangs past 5 s), -05, -06, -07, -08, -09 (`page.clock` and `visibilitychange`), -10, FR-C3-01, -05 (no element or link made from a reason or note), FR-C4-04, -06, FR-C5-02 (the count), -06, -09, FR-AX-01 to -03, SC-002, SC-006. Every Screen State from `test/browser/states.js` at 1280 and 390 px, with the demo set and the long-text set, goes through 005's `checkState`: axe finds 0 violations, no sideways scroll at 320 to 1920 px, no cut-off or overlapping text, 44 × 44 targets at 390, focus never covered, text at 200%, no request to another site; with the demo set a screenshot is saved for review (005 FR-D6-07, contracts/browser-checks.md). Received, Ready and Cancelled are also compared with their reference images (005 FR-D6-08). |

SC-003 (9 of 10 users within 15 s) gets a written procedure with a pass mark before the page code.
It is marked "not measured" until test users exist (research R12).

## Complexity Tracking

Nothing to justify. This feature adds no dependencies, no development tools and no tables. It uses
001's `@playwright/test` and `axe-core`, which are already approved.
