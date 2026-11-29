# Implementation Plan: Menu Admin

**Branch**: `03-plan-menu-admin` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-menu-admin/spec.md`

## Summary

Luis is signed in on the board and opens Menu, which is `/staff/menu`. The page uses the board's
sign-in, so the router's `Origin` check and session check from 002 cover its four routes under
`/api/staff/menu` with no new code. On `401` it sends him to the board's sign-in screen, which
brings him back. The list shows every dish in name order and is checked every 2 seconds with the
board's loop, so other staff's changes and stock taken by orders show within 5 seconds, and
"Updates stopped" shows when a check fails. Every change to a dish (sold out, back in stock, a
stock count, an end date, the edit form) is one `POST` with the version the employee saw, the stock
they saw, and only the fields they changed. In one `OrderStore.transaction`,
`MenuAdminController.saveDish` checks the version, checks the fields with `checkDish`, refuses a
typed stock count when orders took some since, and `RestaurantStore.updateDish` writes the changed
columns, `version + 1` and one `DishChange` row per field. A stale version gets one `409` that says
who changed what and when, and the typed values stay in the form. Nothing here writes an order, and
the customer menu reads the `Dish` table on every load, so placed orders never change and customers
see a change on their next load. This feature builds on 001 to 003: the same server, SQLite file,
migrations, headers, `src/time.js`, design values and test harness, plus migration step 3, one
controller, three store methods and one page.

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node 24, as in 001.

**Primary Dependencies**: None at runtime. Built-ins only, as in 001 to 003. No new development tool. The browser tests use 001's `@playwright/test` and `axe-core`.

**Storage**: The same `$DATA_DIR/mesa.sqlite`. Migration step 3 adds `Dish.version` and the `DishChange` table ([data-model.md](data-model.md)).

**Testing**: `node --test` for everything except the browser, and `playwright test` for `test/browser/`, as in 001 R13. Staff requests use 002's sign-in helper and movable clock, and orders are placed through `POST /api/orders` (research R14).

**Target Platform**: The same Railway service, behind HTTPS. Staff use the counter computer, tablets and phones.

**Project Type**: The same web service. One more page (`/staff/menu`) and 4 API routes.

**Performance Goals**: SC-001: 95% of menu admin page loads within 2 s with 10 staff and 100 dishes. FR-M1-08: changes show on every open list within 5 s.

**Constraints**: 001's and 002's constraints, plus: a save checks the version the employee saw and writes only the changed columns, `version + 1` and one history row per field in one transaction; a typed stock count is refused when the stock differs from the one the employee saw; nothing writes `"Order"` or `OrderLine`; dish names are unique when case, accents and outer spaces are ignored; polling every 2 s with a 5 s timeout.

**Scale/Scope**: about 10 staff at once, up to 100 dishes, 1 page, 4 routes, no commands.

No item is NEEDS CLARIFICATION. The choices left open are settled in [research.md](research.md).

## Constitution Check

*GATE: must pass before Phase 0 research, and is checked again after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| I. Tests first | Every FR and SC has a test named with its ID, written first and seen failing. Speed, freshness, concurrency and access are checked by scripts. | Pass | Pass. Every ID is mapped in Test Plan below. SC-003 and FR-M5-11 send 100 concurrent pairs, SC-009 runs orders against typed counts 100 times, SC-002 is an access script, SC-001 and FR-M1-08 are a load script. The spec has no usability target, so no written procedure is needed. |
| II. Everyone can use it | WCAG 2.2 AA, keyboard only, screen reader, live regions for every change without a page load, sold out and tags in text, a keyboard pass for `/staff/menu`. | Pass | Pass. Native buttons, forms, radios, checkboxes, a date input and `<dialog>` (R13), focus moved to the first refused field, one polite region and one alert region covering every FR-AX-03 event, axe on every menu admin state at 1280 and 390, and the keyboard pass in quickstart step 3. |
| III. Customer privacy | No customer data, staff sessions in HttpOnly cookies, no staff names on the tracking page. | Pass | Pass. The feature reads and writes only `Dish` and `DishChange`, and staff names appear only on `/api/staff/*`. No customer field is added. |
| IV. Simple stack | Node 24 built-ins, zero runtime dependencies, no new dev tools, no outside services, polling every 2 s. | Pass | Pass. Only `node:` imports and relative paths (the server reuses `normalize` from `public/js/menu-filter.js`), no new devDependencies, polling every 2 s with a 5 s timeout through one shared loop (R11). |
| V. A good look, desktop first | Shared tokens and parts, 1280 then 390, every Screen State designed, screenshots at both widths. | Pass | Pass. `menu-admin.css` uses only `tokens.css` values and the shared parts (dish label, tag, nuts warning, button, field, message, freshness line). Rows at 1280 and cards at 390 (005 FR-D3-17), panels at 1280 and full screen at 390 (FR-D3-18). All 23 Screen States are captured at both widths, and List is a reference image (005 FR-D6-08). |

There are no violations, and nothing goes in Complexity Tracking.

## Class to module map

These are the names from `docs/project2/diagrams/03-class.mmd`, which has this feature's additions
since 2026-11-29 ([research R15](research.md#r15-class-diagram-additions)). The menu admin flows are
described under **Not drawn** in `docs/project2/diagrams/README.md`, with no new diagram file.

| Class | Kind | Module | Methods built here |
|---|---|---|---|
| `MenuAdminPage` | page | `public/staff-menu.html` + `public/js/menu-admin-page.js` | The DOM wiring for every menu admin action: the list and its polling, Mark sold out, Back in stock and its count, the stock field, end dates, the edit and add forms, the vegan and nuts confirmations, the history panel, conflicts, the live regions, and the `401` redirect. It is the only menu admin module that touches `document` and `fetch`. |
| `MenuAdminController` | controller | `src/menu-admin/menu-admin-controller.js` | `listDishes()`, `getHistory(code)`, `addDish(fields, employee)`, `saveDish(code, version, stockSeen, changes, employee)`, `checkDish(dish, changes, today)` (pure, exported). Built with `{ restaurantStore, orderStore, now, timeZone }`; `orderStore` is used only for `transaction(work)`. |
| `RestaurantStore` | handler | `src/data/restaurant-store.js` (from 001) | adds `addDish(values, employee, at)`, `updateDish(code, version, values, employee, at)`, `readChanges(code)`. `readMenu()` now also returns `version`. |
| `OrderStore` | handler | `src/data/order-store.js` (from 001) | uses `transaction(work)` as it is |
| `Dish` | entity | table `Dish` (from 001) | `+ version` |
| `DishChange` | entity | table `DishChange` | every diagram field |

Helpers that aren't classes: `public/js/poll.js` (new) holds the 2-second loop that `StaffPage`
had (002 R9), and both pages use it. `src/time.js` (`todayIn`, `timeLabel`) and
`public/js/menu-filter.js` (`normalize`) are reused as they are.

**A save is one transaction.** `saveDish` calls `OrderStore.transaction(() => { readMenu → found? →
same version? → checkDish and the name rule → stock still stockSeen? → updateDish })`.
`updateDish` runs `UPDATE Dish SET <changed columns>, version = version + 1 WHERE code = ? AND
version = ?`, throws unless 1 row changed, and inserts one `DishChange` per changed field with the
same employee, time and new version. Every refusal returns before the first write (research R4).
`addDish` does the same with `readMenu → checkDish(null, …) and the name rule →
RestaurantStore.addDish` (R8).

**The router checks every request.** `src/server.js` serves `/staff/menu` like `/staff`, and its
002 checks run on `/api/staff/menu*` before `MenuAdminController` (002 R1, R4). The session's
employee is passed to `addDish` and `saveDish`, so the history never takes a name from the body.

## Project Structure

### Documentation (this feature)

```text
specs/004-menu-admin/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R15
├── data-model.md        # Phase 1: migration step 3, what each save writes, derived values
├── quickstart.md        # Phase 1: run and check end to end
├── contracts/
│   └── menu-admin-api.md  # /staff/menu, the 4 /api/staff/menu routes, the dish object, error codes
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

Only the files this feature adds or changes. Everything else is 001's to 003's layout.

```text
src/
├── server.js             # + /staff/menu page, /api/staff/menu routes (002's checks already cover them)
├── db.js                 # + migration step 3
├── data/
│   └── restaurant-store.js  # + addDish, updateDish, readChanges; readMenu returns version
└── menu-admin/
    └── menu-admin-controller.js  # new: MenuAdminController (M)
public/
├── staff.html            # + Menu link
├── staff-menu.html       # new: MenuAdminPage markup
├── css/menu-admin.css    # new: rows at 1280, cards at 390, panels, forms
└── js/
    ├── poll.js           # new: the 2 s loop moved out of staff-page.js
    ├── staff-page.js     # uses poll.js; after sign-in goes back to /staff/menu for #menu
    └── menu-admin-page.js  # new: MenuAdminPage, DOM
test/
├── m1-list.test.js
├── m2-stock.test.js
├── m3-end-date.test.js
├── m4-edit-add.test.js
├── m5-history-conflict.test.js
├── sc-menu-admin-load.test.js
└── browser/
    ├── menu-admin-page.test.js
    └── menu-admin-page.test.js-snapshots/  # reference images: List at 1280 and 390
```

**Structure Decision**: The same single project as 001. Module M goes in `src/menu-admin/`, next
to `src/ordering/`, `src/staff/` and `src/tracking/`. The dish writes join `RestaurantStore` in
`src/data/`, which already reads the dishes. The page reuses `format.js` (`formatColones`),
`tokens.css` and `parts.css` from 001, and `poll.js` with the board.

## Test Plan (requirement → test file)

Each test name starts with its ID, for example
`FR-M5-08 two saves on the same version save exactly one`.

| File | Covers |
|---|---|
| `m1-list.test.js` | FR-M1-01 (a cookie from `/api/staff/sign-in` works on every menu route), -02 (no session, the clock at 8:00 after sign-in, a removed employee: `401`, no `dishes` key, and both POSTs save nothing), -03 (luis and elena reach every route), -05 (sold-out and ended dishes listed; name order with "Chícken" and lower case), -06 (every field and `soldOutWhy` for each seed state), -07 (`ended` for 27 Nov on 29 Nov, not for 29 Nov), -10 (no `Origin` and a foreign `Origin` on both POSTs: `403`, nothing saved). SC-002 |
| `m2-stock.test.js` | FR-M2-01 (stock unchanged), -02, -03 (`stock_required` at 0, then saved with a count), -04, -05 (`-1`, `1.5`, `abc`, `1000`, empty), -06 (stock 0 makes `soldOut` on the next `/api/menu`), -07 (stock saved, `available` stays false), -08 (an order between load and save; another employee's stock change is a `conflict`), -09 (`ordered` and `left`, then saved with the new `stockSeen`). SC-007, SC-009 (100 sequential and 100 concurrent order-and-count runs) |
| `m3-end-date.test.js` | FR-M3-01 (today allowed), -02 (yesterday refused; a price change on a dish whose date passed is saved), -03 (change and remove after the date passed), -04 (the clock at 30 Nov 23:59 and 1 Dec 00:00 Costa Rica time; the dish isn't in `/api/menu`, so search can't find it), -05 |
| `m4-edit-add.test.js` | FR-M4-01, -02, -03, -04 (spaces only, 60 and 61, 300 and 301 characters, trimmed), -05 ("chicken casado ", "Chícken Casado", on add and rename; renaming a dish to its own name in other case is allowed), -06 (empty pieces, 40 and 41 characters, and ingredient search finds a new ingredient), -07 ("₡4,800", "4,800", "4800", "0", "-1", "4.5", "48,00", "abc", 999,999 and 1,000,000), -08, -09, -10, -12 (`<b>Hot</b>` stored and returned as typed), -13 (no delete route: `405`), -14, -16 and -17 end to end with `POST /api/orders` (each change that refuses and each that doesn't), -18. SC-004, SC-010 (`nuts_required`), SC-011 |
| `m5-history-conflict.test.js` | FR-M5-01 (every field once, old and new values), -02, -03 (newest first, labels in restaurant time), -04 (history after remove-staff), -05 (an order's names, prices, quantities, total and status before and after every kind of change, through the staff and tracking routes), -06, -07, -08, -09 (`lastChange` for one field and for a two-field save), -11 (100 concurrent pairs of adds: one dish, one `name_taken`), -12 (a description change on a dish whose end date passed and whose stock orders lowered is saved, with neither checked), -13 (one version for a two-field save), -14 (sent values equal to stored ones: no version, no history). SC-003 (100 concurrent pairs: one `200`, one `409`, one history entry), SC-005, SC-006 |
| `sc-menu-admin-load.test.js` | SC-001 (10 pollers, 100 dishes, p95 page and list load < 2 s) and FR-M1-08 (a save and an order show in every poller within 5 s), locally and against Railway with `BASE_URL` |
| `browser/menu-admin-page.test.js` | FR-M1-02 and the "Sign-in ended" state (the redirect to `/staff#menu` and back), -04, -08, -09 (`page.route` aborts and a hanging poll), FR-M2-03 (the count step), -07 (the note), FR-M4-11 (every problem by its field, typed values kept), -12 (no element made from a description), -15 (Keep warning sends nothing), -19, FR-M5-10 (typed values kept after a conflict, nothing resent), -14 (Save with no change sends no request), FR-AX-01 to -04, SC-008, SC-010. Every Screen State from `test/browser/states.js` at 1280 and 390 px, with the demo set and the long-text set, goes through 005's `checkState`: axe finds 0 violations, no sideways scroll at 320 to 1920 px, no cut-off or overlapping text, 44 × 44 targets at 390, focus never covered, text at 200%, no request to another site; with the demo set a screenshot is saved for review (005 FR-D6-07, contracts/browser-checks.md). List is also compared with its reference image (005 FR-D6-08). |

## Complexity Tracking

Nothing to justify. This feature adds no dependencies and no development tools. It uses 001's
`@playwright/test` and `axe-core`, which are already approved.
