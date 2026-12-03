# Research: Order Tracking

The stack, layout, database, migrations and test harness come from
[001-customer-ordering](../001-customer-ordering/plan.md), and the staff tables, `src/time.js` and
the test clock come from [002-staff-orders](../002-staff-orders/plan.md). They are not chosen again
here. "001 R8" means decision R8 in [001 research](../001-customer-ordering/research.md), and
"002 R10" means R10 in [002 research](../002-staff-orders/research.md). This file settles only what
tracking adds.

## R1. The routes and the token check

- **Decision**: `GET /track` and `GET /track/{anything}` serve the same `public/track.html`, with no order data in it, whatever the path holds. The page reads the token from `location.pathname` and asks `GET /api/track/{token}`. The router matches `^/api/track/([^/]+)$` on the raw path, with no decoding. `TrackingController.getTracking(token)` first checks the token against `^[A-Za-z0-9_-]{22}$` (the shape 001 R7 makes), then calls `OrderStore.findByToken(token)`. A token of the wrong shape, an unknown token, and `/api/track/` with no token all get the same `404 {"reason":"not_found"}`, the same body and headers as any unknown path (001 R8). `findByToken` matches the whole column (`WHERE trackingToken = ?`), so an order number, a prefix or a token with one character changed matches nothing (FR-C1-06, -07, -08).
- **Rationale**: The page is the same file for every path, so the HTML reveals nothing. Every miss gets one answer, so no answer says "this order exists". The shape check runs before the DB and refuses only what can't be a token. The token has 128 random bits, so guessing it or timing the index lookup is not a real attack.
- **Alternatives considered**: putting the order in the HTML on the server (it would need templating, and a 404 page would differ from a 200 page); a different 404 for a malformed token (it tells an attacker nothing they don't know, but one answer is simpler to test); `timingSafeEqual` over all tokens (it scans every order on every poll for no gain).

## R2. The headers on tracking responses

- **Decision**: 001 R8 already sends `Referrer-Policy: no-referrer`, the CSP `default-src 'self'` and `nosniff` on every response, and `Cache-Control: no-store` on every `/api/*` response. The router adds `Cache-Control: no-store` to the `/track` page response too. The log line stays `method route-pattern status`, so a tracking request is logged as `GET /api/track/:token 200`, never with the token (FR-C1-11, -12, -13).
- **Rationale**: Constitution III asks for exactly these headers on `/track/{token}`. One line in the router covers the page, and the API was covered by 001. The page and its CSS and JS load only from `'self'`, and the CSP makes the browser refuse anything else.
- **Alternatives considered**: `no-store` on every page (the menu's CSS and JS can be cached; only the tracking page needs it).

## R3. One answer with only what the page may see

- **Decision**: `findByToken(token)` selects only the columns the page needs: from `"Order"` `number`, `status`, `submittedAt`, `total`, `cancellationReason` and `customerConfirmedAt`; from `OrderLine` `dishName` and `quantity`, by `id`; from the latest `StatusChange` (by `id DESC LIMIT 1`) only `changedAt`; and from `ProblemNote` only `text`, `sentAt` and `handled`. It never reads `employeeId`, `handledBy`, `handledAt`, `trackingToken`, `submissionId`, `version` or line prices. The controller then builds the answer field by field (the list in [contracts/tracking-api.md](contracts/tracking-api.md)), never by spreading a row. A test compares the answer's keys, at every depth, with that list and checks that no staff `displayName` or username appears in the body (FR-C1-09, -10, SC-005).
- **Rationale**: A field that is never read can't leak, even if a later change spreads a row by mistake. A key test fails the moment someone adds a field. This is the line 002 R10 left for 003: a note's state is `handled` alone.
- **Alternatives considered**: reusing 002's `OrderStore.getOrder(number)` and deleting fields (it reads staff names and history, so one missed `delete` leaks them).

## R4. Times on the page

- **Decision**: Every time is sent as 002's `Time`: `{ "at": "<ISO UTC>", "label": "11:02" }`, with the label from `src/time.js` `timeLabel` (`HH:MM` today, `Yesterday HH:MM`, `27 Nov 20:55`, restaurant time, FR-C1-05). The status time is the `changedAt` of the latest `StatusChange`, and it is `null` for Received (FR-C1-15). Each answer also carries `checked`, the server's time when it answered, labelled to the second (`11:20:04`) by one new helper in `src/time.js`, `secondsLabel(zone, at)` (FR-C2-03). The zone, pickup instructions and contact come from `RestaurantStore.readRestaurant()` on each call, as C3 draws it (FR-C3-06).
- **Rationale**: The server clock (the fake one in tests) decides "today" and "Yesterday", as in 002 R8, so the page does no time-zone math. The latest `StatusChange` is the time the order reached its current status, because each status change adds exactly one row (002 R5). Reading the one restaurant row per call is a single-row lookup.
- **Known limit**: `StatusChange` has no index on `orderNumber`, so the latest-change lookup scans the table. That is fine for months of orders. If `sc-tracking-load.test.js` slows down as the table grows, add `CREATE INDEX` on `StatusChange(orderNumber)` as migration step 4 (004 uses step 3 for `Dish.version` and `DishChange`).
- **Alternatives considered**: formatting in the browser (it needs the server's `now` and the fake clock); a `statusChangedAt` column on `"Order"` (a migration and a second copy of the same fact).

## R5. Checking every 2 seconds, and "Updates unavailable"

- **Decision**: `TrackingPage` sends one `GET /api/track/{token}` at a time. When it ends, the next one starts 2 s later (`setTimeout`), and each one gives up after 5 s (`AbortSignal.timeout(5000)`), as in 002 R9. The page keeps `lastOkAt` (`Date.now()` when a `200` arrived), `failed` (the last check failed) and `sentAt` (`Date.now()` when the check in flight started). Two rules decide stale. While the page stays in view, a 1-second tick shows the warning only for a failed check (`failed` is true) or a late one (a check in flight for more than 5 s, `Date.now() - sentAt > 5000`); the time since the last good check alone never shows it, because a slow but working answer plus the 2 s wait can pass 5 s (FR-C2-04). When the page comes back into view (`visibilitychange` to visible), it is stale when `failed` is true or `Date.now() - lastOkAt > 5000` (FR-C2-09). Stale shows "Updates unavailable. Last checked {checked.label}" above the status and "May be out of date" on it (005 FR-D4-08), and keeps the last order on screen. Only a `200` sets `failed = false` and `lastOkAt`, and it renders the new order before it clears the warning (FR-C2-05 to -07). Coming back from the background shows the warning at once if the last check is too old, and starts a check right away (FR-C2-09). Before the first `200`, a failed check shows "Can't load your order right now. Trying again." (FR-C2-08). A `404` shows "This link is not valid" and stops checking, because an order is never deleted. Any other answer, a network error or a timeout is a failed check. The page keeps checking after Collected and Cancelled, because a note can still be marked seen.
- **Rationale**: The rule is the user's own: a check failed, or the last good one is more than 5 seconds old. The tick catches a check that hangs, and the return to view catches a phone that paused timers while locked, with one extra time kept. Waiting for each check keeps checks from piling up on a slow connection. The worst case for a staff change is about 2 s of wait plus one answer, inside the 5 s of FR-C2-02 and SC-001.
- **Alternatives considered**: `setInterval(2000)` (checks pile up when the server is slow); stopping at Collected or Cancelled (the note's seen state would stop updating); server-sent events (the constitution fixes polling every 2 s).

## R6. "I got it"

- **Decision**: `POST /api/track/{token}/got-it` calls `TrackingController.confirmPickup(token)`. In one `OrderStore.transaction` (001 R4): `findByToken(token)`; no order gives `404`; status not Ready gives `422 {"reason":"not_ready","tracking":{…}}` with the current answer and nothing saved (FR-C4-05); otherwise, if `customerConfirmedAt` is empty, `OrderStore.saveConfirmation(number, at)` runs `UPDATE "Order" SET customerConfirmedAt = ? WHERE number = ? AND status = 'Ready' AND customerConfirmedAt IS NULL`. The answer is `200` with the current tracking answer, whose `gotIt` is the first tap's time. A second tap, a second phone or a resend after a lost answer gets the same `200` and the same time (FR-C4-02, SC-007). The status and `version` never change (FR-C4-03).
- **Rationale**: The read and the write happen under one write lock, so two taps can't both save, and the `WHERE` is a backstop if the code ever moves outside the transaction. Not touching `version` means a tap never turns a staff member's next move into a 409. 002 already shows `customerConfirmed` from this column, only while Ready or Collected.
- **Alternatives considered**: `409` for a second tap (the customer did nothing wrong, and a lost answer would look like an error); a separate `PickupConfirmation` table (the column exists since 001).

## R7. The problem note

- **Decision**: `POST /api/track/{token}/note` with `{ "text": "…" }` calls `TrackingController.sendNote(token, text)`. `text` must be a string, or `400 {"reason":"bad_request"}`. The trimmed text must be 1 to 200 characters (JavaScript `length`), or `422 note_empty` or `note_too_long`, and nothing is saved (FR-C5-02). Then, in one `OrderStore.transaction`: `findByToken`; `404` for no order; if a note already exists, the same trimmed text gets `200` with the current answer (a resend, FR-C5-04) and different text gets `422 {"reason":"note_exists","tracking":{…}}` (FR-C5-05); `canSendNote(order, now)` refusing gives `422 {"reason":"note_closed","tracking":{…}}` (FR-C5-03); otherwise `OrderStore.saveNote(number, text, at)` inserts the `ProblemNote` row. `canSendNote(order, now)` is a pure exported method: true when the status is Ready, or the status is Collected and `todayIn(zone, statusTime) === todayIn(zone, now)` (002's `todayIn`). `getTracking` uses the same method for `noteOpen`, so the field and the check can't disagree (FR-C5-01). The table, its one-note-per-order `UNIQUE` and its length `CHECK` are 002's (002 R10); this feature only inserts rows.
- **Rationale**: One note per order makes the order itself the key for a resend, so no submission id is needed. A resend after a lost answer carries the same text, so it gets the saved note back, and Send pressed twice saves once. The trimmed text is saved, as 002 R6 does with the cancel reason; inside the text nothing changes, and the page shows it as plain text (FR-C3-05). Checking the window inside the transaction means a note typed at 23:59 and arriving at 00:00 is refused (spec edge case).
- **Alternatives considered**: a client `noteId` for retries (more state for what the order already gives); `409` for a second note (the brief keeps 409 for a stale version); the window in the browser (the phone's clock and zone can't decide it).

## R8. What each status shows

- **Decision**: The server decides what data the page gets, and the page decides the words. `pickupInstructions` is sent only when Ready, and `contact` only when Cancelled, or when Collected with the window closed and no note (FR-C3-02 to -04, FR-C5-11). `canConfirm` is `status === 'Ready' && gotIt === null`, and `noteOpen` is `canSendNote(order, now) && note === null`. The page holds the status words and explanations from FR-C3-01 in one object, shows Ready's number in large text and "Pay at pickup: {formatColones(total)}" (001's `format.js`), and builds the steps Received, Preparing, Ready, Collected from the status (005 FR-D4). Every server text (reason, note, instructions, contact, dish names) goes in with `textContent`, never `innerHTML` (FR-C3-05).
- **Rationale**: Data the page must not show is never sent, so a page bug can't show it. The page then needs no clock and no rules beyond "show what came".
- **Alternatives considered**: sending every field and hiding some in the page (FR-C3-03 would rest on CSS); the server sending the explanation sentences (the words belong with the layout, and they never change).

## R9. No Origin check and no rate limit on tracking routes

- **Decision**: The tracking `POST` routes get neither 002's `Origin` check (002 R4) nor a sign-in limit.
- **Rationale**: Another site can only send a tap or a note if it already has the token, and anyone with the token can send them directly, as the spec allows (Assumptions). There is no cookie to ride on. Guessing a 128-bit token is not possible by rate, so a limit protects nothing.
- **Alternatives considered**: extending the `Origin` check to `/api/track/` (one more condition that stops nothing).

## R10. The tracking page

- **Decision**: `/track/{token}` is one column of readable width at 1280 and 390 px (005 FR-D3-13), with the stale warning above the status when it shows (005 FR-D4-08), then the status label in the largest text (005 FR-D4-01), the Ready or Cancelled block, the order, "I got it", and the note. It links `tokens.css`, `parts.css` and `tracking.css`, and uses the shared status label, card, button, field, message and freshness line. One polite live region announces a status change (only when the status differs from the last one), the warning and its clearing, a saved tap, a sent note and "The restaurant has seen your note". A `role="alert"` region carries "Not sent. Try again." and the note's fix text (FR-AX-02). When "I got it" or the note form disappears after a success, focus moves to the message that replaced it (`tabindex="-1"`), so it is never lost. The note is a native `<form>` with a `<label>`, a `<textarea maxlength="200">` and a count linked with `aria-describedby`. "Not sent. Try again." keeps the button or the typed text (FR-C4-06, FR-C5-09).
- **Rationale**: Native elements give keyboard use and focus with no custom code (FR-AX-01). Announcing only real changes keeps the screen reader quiet between checks, which happen every 2 s.

## R11. Tests

- **Decision**: The same runners and `test/helpers.js` as 001 R13 and 002 R14. API tests place orders through `POST /api/orders`, move them with the staff routes (signed in with 002's helper) and read them through `/api/track/{token}`. The note-window tests move 002's test clock to 23:59 and 00:00 Costa Rica time. The concurrency tests send 100 pairs of taps and 100 pairs of notes with `Promise.all` and check one saved row each time. The access test (SC-004) tries a missing token, 100 random 22-character tokens, every one-character change of a real token, every cut-short prefix and the order number, and checks that each gets the identical `404` body. The browser test fails checks with `page.route('**/api/track/**', r => r.abort())`, makes a check hang past 5 s with a route that never answers, and simulates a locked phone with `page.clock`: it pauses the clock, sets the system time 11 minutes later and fires `visibilitychange`, then checks the warning shows at once. `test/sc-tracking-load.test.js` runs 100 pollers every 2 s while staff change orders, and checks that 95% of changes show within 5 s (SC-001, SC-008), locally and against Railway with `BASE_URL`.
- **Rationale**: Everything runs offline with no new tool, and every timing rule is checked with a clock the test controls.

## R12. Usability target SC-003

- **Decision**: Before the page code, write `specs/003-order-tracking/usability-procedure.md`: the task (open the link for an order in each status and say what it is and whether to go pick it up), the pass mark (9 of 10 within 15 seconds, without help), what counts as help and how to time it. SC-003 is marked "not measured" until test users exist, as with 001 R14.
- **Rationale**: The constitution asks for a written procedure before the code, and there are no test users yet.

## R13. Class diagram additions

The spec needs these, and `docs/project2/diagrams/03-class.mmd` didn't have them. They were added in this run, with no new class and no new line, so the diagram still has no crossing lines. Two new sequence diagrams draw the new flows with the same names: `C4-confirm-pickup.mmd` ("I got it") and `C5-send-note.mmd` (the problem note). `C3-ready-or-cancelled.mmd` stays as it was.

- `TrackingController`: `+confirmPickup(token)` (C4), `+sendNote(token, text)` and `+canSendNote(order, now)` (C5). `canSendNote` is pure, like `StaffController.canChange`.
- `OrderStore`: `+saveConfirmation(number, at)` (C4) and `+saveNote(number, text, at)` (C5). The tap and the note belong to `Order`, so they go in `OrderStore`, and they take the time as `at` from the controller's clock, as in 002 R15.
- No new entity or field: `Order.customerConfirmedAt` and `ProblemNote` are already there.
