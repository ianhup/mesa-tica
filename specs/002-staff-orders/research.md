# Research: Staff Order Management

The stack, layout, database, migrations and test harness come from
[001-customer-ordering](../001-customer-ordering/plan.md) and are not chosen again here. "001 R4"
means decision R4 in [001 research](../001-customer-ordering/research.md). This file settles only
what the staff feature adds.

## R1. Sessions and the cookie

- **Decision**: `signIn` makes a session id with `randomBytes(32).toString('base64url')` and saves a `Session` row with `startedAt` and `endsAt = startedAt + 8 h` from the server clock. The answer sets `Set-Cookie: mesa_staff=<id>; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=28800`, plus `; Secure` when `RAILWAY_ENVIRONMENT_NAME` is set (Railway sets it on every deploy, and only there). Every staff route except sign-in and sign-out first runs `findSession(sessionId)`. It returns the session only when its employee has `onStaff = 1`, and the controller then checks `endsAt > now()`. Otherwise the answer is `401 {"reason":"signed_out"}` with no data. Sign out deletes the row and sends the same cookie with `Max-Age=0`. `createSession` also deletes rows whose `endsAt` has passed.
- **Rationale**: The server row decides, not the cookie, so 8 hours from sign-in holds whatever the employee does (FR-B1-06), Sign out works at once (FR-B1-17), and taking someone off the staff ends every session they have through the `onStaff` join, with no extra step (FR-B5-03). `Path=/api/staff` keeps the cookie off `/` and `/track/*`. Plain `http://localhost` can't carry a `Secure` cookie, so it is only added on Railway, which is always HTTPS.
- **Alternatives considered**: a signed cookie with no table (sign-out and removal can't end it before it expires); `NODE_ENV=production` for `Secure` (one more variable someone has to remember to set); the `__Host-` prefix (needs `Secure`, so it breaks local runs); sliding expiry (the spec says 8 hours from sign-in).

## R2. Passwords and equal-time refusals

- **Decision**: `passwordHash` is `scrypt:<salt>:<key>` with a 16-byte random salt, a 64-byte key, the `node:crypto` defaults (N = 16384, r = 8, p = 1), both parts base64url. The check uses the async `crypto.scrypt` and `timingSafeEqual`. `findEmployee(username)` returns only employees on the staff. When it returns nothing (unknown or removed), `signIn` still runs scrypt against a dummy hash made once at startup, then refuses. Every refusal is `401 {"reason":"wrong_sign_in"}`.
- **Rationale**: Constitution III asks for salted scrypt hashes. Running the same scrypt work on every path makes the three refusals take the same time (FR-B1-04, -05, SC-007). The async version keeps other staff polls answering while a hash runs. Sign-in writes no order data, so the async call doesn't break "no `await` inside a transaction" (001 R4).
- **Alternatives considered**: `scryptSync` (blocks every other request for the hash time); bcrypt or argon2 (npm packages); a separate salt column (one string is enough and is never queried).

## R3. Wrong sign-in limit by network address

- **Decision**: Each refused sign-in adds a `RefusedSignIn(address, at)` row. Before checking a password, `signIn` reads that address's 10 most recent refusals. The address is blocked when there are 10, they all fall within 15 minutes, and `now` is less than 15 minutes after the newest one. A blocked attempt gets `429 {"reason":"too_many_tries"}`, isn't checked, and isn't recorded, so the block lasts exactly 15 minutes from the 10th refusal. A successful sign-in records nothing. Rows older than 30 minutes are deleted on each refusal. The address is `req.socket.remoteAddress`, or on Railway the last entry of `X-Forwarded-For`, the one Railway's edge adds.
- **Rationale**: This is FR-B1-19 and -20 exactly, with no username in the table, so no stranger can lock out `luis`. Not recording blocked attempts keeps the block at 15 minutes instead of growing while someone keeps trying. A table (not a `Map`) survives a redeploy, and the spec lists refused sign-ins as stored data. The client can write the first entries of `X-Forwarded-For` but not the last one, so a fake header can't dodge the limit. Quickstart step 6 checks this on Railway.
- **Alternatives considered**: an in-memory counter (lost on every deploy); a fixed 15-minute bucket (10 tries at 14:59 and 10 more at 15:01 would both pass); the first `X-Forwarded-For` entry (the client controls it).

## R4. Refusing staff changes from other websites (FR-B1-21)

- **Decision**: `src/server.js` checks every non-GET request under `/api/staff/` before it reaches a controller: the `Origin` header must be there and its host must equal the request's `Host`. If not, the answer is `403 {"reason":"cross_site"}` and nothing runs. This covers sign-in and sign-out too. `SameSite=Strict` (R1) is the second layer.
- **Rationale**: Browsers send `Origin` on every POST, same-origin ones included, so the page's own requests always pass and another site's never do. `SameSite` alone treats every subdomain of a shared domain as the same site, and the Origin check closes that gap in one line. Putting it in the router means 004's menu routes under `/api/staff/` get it too (FR-M1-10), with nothing to forget.
- **Alternatives considered**: CSRF tokens (more state and a hidden field on every form, for what Origin already proves); `Sec-Fetch-Site` only (older Safari doesn't send it); trusting `SameSite` alone (the subdomain gap above).

## R5. One transaction per status change

- **Decision**: `StaffController.changeStatus(number, version, to, reason, employee)` runs inside `OrderStore.transaction` (001 R4, `BEGIN IMMEDIATE`), in the order drawn in B3: `getOrder(number)`, then a missing order gives 404, a different `version` gives `409` with the current order, `canChange(from, to, reason)` refusing gives `422`, and otherwise `saveStatus(number, to, reason, employee, at)`. `saveStatus` runs `UPDATE "Order" SET status = ?, version = version + 1, cancellationReason = ? WHERE number = ? AND version = ?`, throws if `changes` isn't 1, then inserts the `StatusChange` row. The answer is the order read again after the commit.
- **Rationale**: The read, the version check and both writes happen under one write lock, so two changes on the same version can't both save (FR-B3-07, -08, SC-004). The `WHERE version = ?` is a backstop if the code ever moves outside the transaction. The 409 carries the full order, history included, so the page can say "Elena changed this order to Preparing at 11:10" from the last history entry with no extra request (FR-B3-09). The page never resends on its own (FR-B3-10).
- **Alternatives considered**: checking the version only in the `UPDATE` with no read first (it can't tell "changed by someone else" from "not found", and can't return the history); a row lock (SQLite has none; the write lock is the lock).

## R6. Allowed moves and the cancel reason

- **Decision**: `canChange(from, to, reason)` is a pure function that returns `null` or a reason code. The next move is Received → Preparing, Preparing → Ready, Ready → Collected. Cancelled is allowed from the three active statuses. From Collected or Cancelled it returns `final`. For any other `to` it returns `not_allowed` with `next`, the one forward move allowed, so the page can say "Move it to Preparing first". A cancel needs `reason.trim()` of 1 to 200 characters (`reason_required` or `reason_too_long`). The trimmed reason is saved. The same table gives `moves` in each order answer, so the page offers only what is allowed (FR-B3-03).
- **Rationale**: One table drives both the check and the buttons, so they can't disagree. JavaScript `length` counts the same way as the field's `maxlength="200"`.
- **Alternatives considered**: the rules copied into the page (two copies drift apart).

## R7. Filters, order and "today"

- **Decision**: The page asks for `active`, `collected`, `cancelled` or `all`. The controller turns that into the `statusFilter` that `OrderStore.listOrders(statusFilter)` takes: `{ statuses, placedSince, newestFirst }`. `active` is the three active statuses with no day limit, oldest first. `collected` and `cancelled` are one status each, placed since today's midnight, newest first. `all` is "placed since midnight OR active", newest first. Oldest first sorts by `submittedAt, number`, and newest first by `submittedAt DESC, number DESC`. Midnight in restaurant time is `new Date(`${today}T00:00:00${offset}`)`, where `today` comes from `Intl` `en-CA` (001 R3) and `offset` from `Intl` `timeZoneName: 'longOffset'` (`GMT-06:00` → `-06:00`). Lines come from a second query for the listed numbers and are grouped in JS.
- **Rationale**: This covers FR-B1-09, -10, -11 and -18 and the tie edge case, with the clock kept in the controller. The offset comes from Intl, not from a fixed −6 (001 R1).
- **Alternatives considered**: filtering by day in JS after reading every order (reads every past order on each 2-second poll); one join that returns repeated order fields per line (more code to fold back together).

## R8. Times shown to staff

- **Decision**: Every time the staff page shows is sent as `{ "at": "<ISO UTC>", "label": "11:02" }`. `src/time.js` builds the label from `now()` and the restaurant zone: `HH:MM` for today, `Yesterday HH:MM`, or `27 Nov 20:55` for older days, from `Intl.DateTimeFormat('en-GB', …)` (FR-B2-06, -07). The same label is used for cards, history, notes, "I got it" and "Last update". `src/time.js` also holds `todayIn(zone, now)` and `midnightIn(zone, now)` from R7. The zone is read once at startup with `RestaurantStore.readRestaurant()` and passed to `StaffController`.
- **Rationale**: The server clock (the fake one in tests) decides "Yesterday", as 001 R2 decided "today" and "tomorrow". The page never does time-zone math. 003 can reuse `src/time.js`.
- **Alternatives considered**: formatting in the browser (it would need the server's `now`, and the fake clock would have to reach the browser too).

## R9. Updates within 5 seconds

- **Decision**: The staff page polls `GET /api/staff/orders?filter=…` every 2 seconds (constitution IV). Each poll waits for the last one to finish and gives up after 5 s (`AbortSignal.timeout(5000)`). That answer carries the board for the picked filter and `openProblems` (the badge count). While an order is open, `GET /api/staff/orders/{number}` is polled the same way, and while the problems list is open, `GET /api/staff/problems`. A failed or late poll keeps the last data and shows "Updates stopped. Last update {label}". The next answer that works replaces everything and clears it (FR-B1-15, -16). A `401` on any poll stops polling and shows "Your sign-in ended. Sign in again."
- **Rationale**: The worst case is about 2 s of wait plus one answer, inside the 5 s of FR-B1-13, FR-B2-05 and FR-B4-08. The badge rides on the board poll, so it doesn't need its own request. Ten staff send about 5 to 15 small requests a second in total, which a single process handles easily (SC-001, SC-002).
- **Alternatives considered**: server-sent events or WebSockets (the constitution fixes polling every 2 s, and long connections add reconnect logic); `setInterval` (polls pile up when the server is slow).

## R10. Problem notes

- **Decision**: This feature's migration creates the `ProblemNote` table in full, with the rules 003 needs (one note per order, 1 to 200 characters), because 002 is built first and reads it. 003 only inserts rows. `OrderStore.listProblems()` returns unhandled notes oldest first by `sentAt, id`. `OrderStore.markHandled(noteId, employee, at)` runs `UPDATE ProblemNote SET handled = 1, handledBy = ?, handledAt = ? WHERE id = ? AND handled = 0`. If `changes` is 0, the note is read back and the answer is `409 {"reason":"already_handled", ...}` with who and when (FR-B4-07). A tracking answer can say a note was seen from `handled` alone, so no staff name reaches it (FR-B4-09).
- **Rationale**: This is the same pattern as 001 creating `Order` in full: no column migration later. The conditional `UPDATE` makes "handled once" hold even without the transaction. `handledAt` isn't in the class diagram, but the spec needs it ("{Name} already handled this at {time}").
- **Alternatives considered**: leaving the table to 003 (002 can't be tested without it).

## R11. Staff accounts at setup

- **Decision**: `scripts/setup.js` adds `luis` (Luis) and `elena` (Elena) after the menu, each only if missing. The passwords come from `LUIS_PASSWORD` and `ELENA_PASSWORD`. If an account is missing and its variable is empty, setup prints "luis not created: set LUIS_PASSWORD" and goes on, so `npm run setup` still works for 001 with no variables. An existing account is never changed, the same rule as the seed. Passwords are never printed or logged.
- **Rationale**: Railway runs `npm run setup` on every deploy (001 R17). Variables keep passwords out of the repo and out of the deploy logs, and the "only if missing" rule means a redeploy never resets a password.
- **Alternatives considered**: setup makes random passwords and prints them (they would stay in Railway's logs); passwords as command arguments (they stay in the shell history).

## R12. Taking an employee off the staff

- **Decision**: `npm run remove-staff -- <username>` runs `scripts/remove-staff.js`. It opens the same DB (migrating first) and calls `StaffStore.removeEmployee(username)`, which sets `onStaff = 0` only where `onStaff = 1`. With 1 row changed it prints "elena is off the staff." and exits 0. Otherwise it prints "No staff member elena." or "elena was already off the staff." and exits 1, with nothing changed (FR-B5-05). The row is kept, so history still joins to the name (FR-B5-04). On Railway it is run from `railway ssh` in the service, where the volume is mounted.
- **Rationale**: The `onStaff` join in `findSession` (R1) ends live sessions, and `findEmployee` (R2) refuses sign-in with the usual message, so the command is one `UPDATE`.
- **Alternatives considered**: deleting the employee (breaks the history foreign keys and the names); a staff screen (the spec says a server command).

## R13. The staff page

- **Decision**: `/staff` is one page with three states: sign in, board, and the open order. The board has a column per active status, or one list for the other filters, made of native buttons and headings. The open order and the problems list each open in a modal `<dialog>` (001 R10), so focus is handled and Escape closes it. "Mark collected" opens 005's shared confirm dialog on top of the order dialog (005 research R6): "Mark #{number} collected?" as its heading, Go back first, then Confirm. Escape is Go back and sends nothing, and focus returns to Mark collected. "Cancel" swaps the order dialog's controls for the reason field, Confirm cancel and Keep order, with no second dialog, because it is a form and not a question. The typed reason stays in the field after a 409 until the dialog is closed (FR-B3-12). One polite live region announces new orders (order numbers not in the last answer), the badge count, "Updates stopped", its clearing and saved changes. A `role="alert"` region carries refusals and conflicts (FR-AX-02). Statuses show as text labels from the shared `parts.css` (FR-AX-03).
- **Rationale**: Native elements give keyboard use and focus with no custom trap (FR-AX-01, constitution II). It reuses the tokens and parts that 001 created.

## R14. Tests

- **Decision**: Same runners as 001 R13. `test/helpers.js` gains three things: setup runs with `LUIS_PASSWORD` and `ELENA_PASSWORD` set to test values; the server can start with a clock object the test moves forward (`clock.advance(ms)`) for the 8-hour and 15-minute checks; and `signIn(baseUrl, user)` returns a cookie for the next requests. Every staff POST in a test sends `Origin: <baseUrl>`. The concurrency test (SC-004) sends two `changeStatus` requests on the same version with `Promise.all`, 100 times, and checks one 200 and one 409 each time. The timing test (SC-007) calls `StaffController.signIn` directly 100 times per case, with a new address each try so the limit doesn't interfere. It passes when the gap between the medians is smaller than the p10 to p90 spread of each case. `test/sc-staff-load.test.js` seeds 200 active orders, runs 10 signed-in pollers every 2 s, and checks p95 board load < 2 s (SC-001) and p95 time from commit to showing in every poller < 5 s (SC-002). It runs against Railway with `BASE_URL` and staff variables, like 001 R15.
- **Rationale**: Everything runs offline with no new tool. A fake clock you can move is the only way to test 8 hours and 15 minutes in seconds.

## R15. Class diagram additions

The spec needs these, and `docs/project2/diagrams/03-class.mmd` didn't have them. Ian approved them on 2026-11-29, and they were added to the diagram in their own commit, as with 001 R16. `StaffStore` got a dotted "saves" line to each new entity, and the diagram still has no crossing lines. `B1-view-queue.mmd` and `B3-update-status.mmd` call `createSession(employeeId, at)` and `saveStatus(number, to, reason, employee, at)` to match it. B1 to B3 also show a `Server` box, the router in `src/server.js`, which calls `findSession` before the controller (research R1, R4). So `signIn` takes `address`, and `changeStatus` and `markHandled` take `employee`.

- `StaffController`: `+signOut(sessionId)`, `+listProblems()`, `+markHandled(noteId)` (FR-B1-17, B4).
- `StaffStore`: `+endSession(sessionId)`, `+removeEmployee(username)`, `+recentRefusals(address)`, `+recordRefusal(address, at)` (FR-B1-17, -19, B5).
- `OrderStore`: `+listProblems()`, `+markHandled(noteId, employee, at)` (B4). The notes belong to `Order` in the diagram, so they go in `OrderStore`.
- `SavedData`: `Employee` (`username`, `displayName`, `passwordHash`, `onStaff`), `Session` (`id`, `employeeId`, `startedAt`, `endsAt`), `RefusedSignIn` (`address`, `at`); `ProblemNote` `+DateTime handledAt`.
- Store methods that write a time take it as a last argument (`at`) from the controller's clock, so the fake clock reaches every row: `createSession(employeeId, at)`, `saveStatus(number, to, reason, employee, at)`.
