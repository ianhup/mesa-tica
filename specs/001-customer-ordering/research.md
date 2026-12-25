# Research: Customer Ordering

All of the tech stack was already chosen (plan input). This file settles the points the spec, the
brief and the diagrams leave open. The probes were run locally on Node v24.5.0.

## R1. Clock and open or closed

- **Decision**: The controller takes a `now()` function. `src/server.js` builds it: when `TEST_NOW` is set, the clock is `TEST_NOW` plus the time since the server started; otherwise it is `Date.now()`. `openStatus(now)` gets the Costa Rica weekday and `HH:MM` from `Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })`. It is open when `opens <= HH:MM < closes`, comparing the `HH:MM` strings.
- **Rationale**: Intl reads the time zone from the restaurant row, so it never depends on the server's zone (Railway runs in UTC) and needs no fixed −6 offset. The probe gave `2026-11-30T16:00:00Z` → `Monday 10:00`. String comparison is exact at the inclusive and exclusive edges (FR-A1-08).
- **Alternatives considered**: a fixed `UTC−6` offset, which breaks if the zone ever changes; the browser clock, which FR-A1-07 forbids; a frozen fake clock, which would stop `submittedAt` from moving between two demo orders. 005 can still freeze the browser clock for screenshots with Playwright's `page.clock`.

## R2. Weekly hours and the next opening

- **Decision**: `weeklyHours` is JSON with 7 entries, `[{ "day": "Monday", "opens": "10:00", "closes": "21:00" }, …]`. A day with no entry is closed. To find the next opening, check today (if it isn't open yet), then up to 7 days ahead, and return `{ day: "today" | "tomorrow" | "<Weekday>", time: "HH:MM", at: "<ISO UTC>" }`.
- **Rationale**: Each day has one opening interval, which is all the baseline asks for. Holidays are out of scope. The server builds the day words, so the page never does time-zone math.
- **Alternatives considered**: split shifts or holiday tables (YAGNI); cron-style strings (harder to read and test).

## R3. Seasonal end date

- **Decision**: `endDate` is `TEXT 'YYYY-MM-DD'` or `NULL`. A dish is in season when `endDate IS NULL OR endDate >= today`, where `today` is the Costa Rica date from `Intl.DateTimeFormat('en-CA', { timeZone })` (the probe gave `2026-12-01T05:59Z` → `2026-11-30`). `getMenu()` returns only in-season dishes, so search can't find ended ones (FR-A5-07). `validate` treats an ended dish, or one not on the menu, as `ended`.
- **Rationale**: Comparing date strings has no off-by-one at midnight UTC.
- **Alternatives considered**: storing an end timestamp (it needs a zone conversion at write time); filtering ended dishes in the browser (the dish would still be sent).

## R4. One transaction per accepted order

- **Decision**: `OrderStore.transaction(work)` runs `db.exec('BEGIN IMMEDIATE')`, then `work()`, then `COMMIT`, and `ROLLBACK` before rethrowing on any error. It throws if `work()` returns a thenable. Inside it, in order: `findBySubmission`, then `validate(items, now())`, then `createOrder`. Stock is lowered with `UPDATE Dish SET stock = stock - ? WHERE code = ? AND stock >= ?`, and if any `changes` is 0 the work throws. `"Order".submissionId` is `UNIQUE` as a backstop.
- **Rationale**: `DatabaseSync` is synchronous and there is one process, so no two requests can interleave inside a transaction. `BEGIN IMMEDIATE` still takes the write lock first, so validation reads the same stock and prices the write uses (FR-A5-05). `node:sqlite` has no transaction helper, and the probe showed `db.isTransaction` is not available on this version, so the helper is written by hand.
- **Alternatives considered**: validating outside the transaction (a race on stock and prices); `BEGIN DEFERRED` (an upgrade from reader to writer can fail with `SQLITE_BUSY`); an in-memory lock per `submissionId` (it doesn't survive a restart, and the DB constraint already does the job).

## R5. node:sqlite details

- **Decision**: Open with `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000`. Lists (`ingredients`, `tags`) are `TEXT` JSON arrays parsed in `RestaurantStore.readMenu()`. Rows come back as null-prototype objects, so stores map them to plain objects before tests compare them with `deepStrictEqual`. The `ExperimentalWarning` is ignored.
- **Rationale**: The lists are small, always read as a whole, and never queried with SQL (the filter runs in the browser), so join tables would add nothing.
- **Alternatives considered**: `DishTag` and `DishIngredient` tables (more joins for no query that needs them).

## R6. Schema migrations

- **Decision**: `src/db.js` keeps an array of SQL steps and applies the steps above `PRAGMA user_version`, each one in its own transaction. This feature adds step 1 (`Restaurant`, `Dish`, `"Order"`, `OrderLine`). `npm run setup` runs the migrations and then seeds.
- **Rationale**: The SQLite file lives on a persistent Railway disk, so `CREATE TABLE IF NOT EXISTS` can't add the columns that 002 to 004 will need (for example the `Dish` version in 004). The class diagram already fixes every `Order` field, so `Order` is created in full now.
- **Alternatives considered**: deleting and recreating the file (loses orders); a migration library (a runtime dependency).

## R7. Tracking token and submission id

- **Decision**: The server makes the token with `randomBytes(16).toString('base64url')`: 128 bits, 22 characters, safe in a URL. The browser makes the `submissionId` from `crypto.getRandomValues(new Uint8Array(16))` as hex. The server accepts a `submissionId` that matches `^[A-Za-z0-9_-]{16,64}$`.
- **Rationale**: `crypto.randomUUID()` in the browser needs a secure context, so it would fail when the demo is opened over plain `http://<LAN-IP>`. `getRandomValues` works everywhere.
- **Alternatives considered**: `randomUUID` (secure contexts only); a 32-byte token (also fine, but longer links for no gain over the 128-bit rule).

## R8. Serving pages and headers

- **Decision**: At startup, `server.js` reads `public/` into a map from URL path to file and type, and serves only files in that map (`/` → `index.html`). Every response gets `Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. Every `/api/*` response also gets `Cache-Control: no-store`. The server never logs request URLs or bodies, only `method route-pattern status`. A body over 32 KB gets 413.
- **Rationale**: A whitelist can't be tricked by path traversal. CSP makes "nothing from other sites" (constitution III, 005 FR-D1-08) something the browser enforces. `no-referrer` everywhere protects the tracking link the menu page shows after a confirmation.
- **Alternatives considered**: resolving paths on each request with a `startsWith` guard (easy to get wrong); setting the headers per route (easy to forget on a new route).

## R9. Quantity field

- **Decision**: Use `<input type="text" inputmode="numeric" autocomplete="off">` with a visible label. `Cart.setQuantity` gets the raw text and accepts it only if `/^\d+$/` matches the trimmed text and the number is from 1 to 99 and no more than the stock.
- **Rationale**: `type="number"` turns `abc` into `""` and allows `1.5` and `1e1`, so the whole typed text can't be checked (FR-A2-02, A2 Not drawn).
- **Alternatives considered**: `type="number"` with `step=1` (the browser hides what was typed).

## R10. Phone cart

- **Decision**: Below the desktop breakpoint, View cart opens the cart in a native `<dialog>` with `showModal()`. Focus moves to the cart heading, and closing returns focus to the bar. The dialog has its own polite live region, and each announcement goes to it and to `#announce`, because while the cart is open the page's region outside it is hidden from screen readers too (screen-reader check 2026-12-03, T339, T340).
- **Rationale**: A modal `<dialog>` makes the rest of the page inert for keyboard, taps and screen readers (005 FR-D3-20) and handles Escape, so no focus-trap code is needed.
- **Alternatives considered**: a `div` with a hand-written focus trap and `inert` toggling (more code and more ways to get stuck).

## R11. Search and tag matching

- **Decision**: `normalize(s) = s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()` (the probe gave `piña` → `pina`). A dish matches when the normalized query is empty or is a substring of its normalized name or of any ingredient, and it has every picked tag. The page announces "{n} dishes shown" in the polite live region.
- **Rationale**: This covers case, accents, trimming and partial words ("chick"). It runs in the browser with no round trip, because the whole in-season menu is already loaded.
- **Alternatives considered**: searching on the server (an extra route, which the brief forbids); fuzzy matching (the spec rules out spelling correction).

## R12. Shared design values

- **Decision**: This feature creates `public/css/tokens.css` with the starting values from the 005 spec Assumptions: colors by role, at most 6 text sizes (body 16 px, none below 14 px), at most 8 spacing steps, radii, borders and a 3 px focus ring. Every page links `tokens.css` then `parts.css` then its own page CSS. `test/d1-tokens.test.js` (005) fails if any CSS, HTML or SVG file other than `tokens.css` has a raw color, a length with a unit, or a font, outside `var(--…)`. The one allowed exception is the breakpoint `60em` in `@media (width < 60em)`. The 005 plan owns these files afterward ([../005-design-system/contracts/tokens-and-parts.md](../005-design-system/contracts/tokens-and-parts.md)) and may change values as long as contrast still passes.
- **Rationale**: The menu page is the first page, so it can't wait for the 005 plan, and it can't make up its own values either (FR-D1-02).
- **Alternatives considered**: a JS theme object (needs JS to style); one CSS file per page with copied values (they drift apart).

## R13. Tests

- **Decision**: Everything except the browser tests runs under `node --test`. API tests use `test/helpers.js`, which makes a temporary `DATA_DIR`, runs the migrations and seed, starts the server on port 0 with a fixed clock, and returns `baseUrl`. Pure browser modules are imported straight from `public/js/`. Browser tests use the `@playwright/test` runner (Chromium) and inject `axe-core` from `node_modules`; they start the server with the same `test/helpers.js` in `beforeAll`. `playwright.config.js` sets `testDir: 'test/browser'`, `expect.toHaveScreenshot.maxDiffPixelRatio` (the FR-D6-08 tolerance, starting at `0.01`) and `updateSnapshots: 'none'`, so a reference image is only written by `npx playwright test --update-snapshots` after Ian approves it (FR-D6-09). The reference images live in `test/browser/menu-page.test.js-snapshots/` and are committed; the review screenshots for FR-D6-07 go to `test/browser/screenshots/` and are not. Scripts: `"test": "node --test test/*.test.js"` (offline, no browser) and `"test:browser": "playwright test"`. Chromium is installed once with `npx playwright install chromium`, never by a test.
- **Rationale**: `toHaveScreenshot` already does the reference comparison with a tolerance, disables animations and waits for a stable picture, so we don't write an image diff. `npm test` stays fast and needs no download. A test can't silently download a browser, which an earlier run did. The two runners never overlap: `node --test` reads `test/*.test.js` and `playwright test` reads only `test/browser/`.
- **Alternatives considered**: the plain `playwright` library under `node --test` (one runner, but we would write and test our own PNG diff and tolerance); mocking `fetch` in place of a real server (FR-A3-05 has to hit the real transaction).

## R14. Usability target SC-002

- **Decision**: Before the page code, write `specs/001-customer-ordering/usability-procedure.md`: the task (order 1 Chicken casado, 1 Cheese empanada and 2 Iced tea), the pass mark (9 of 10 in 3 minutes without help), what counts as help, and how to time it. SC-002 is marked "not measured" in the story status until test users exist.
- **Rationale**: The constitution asks for a written procedure written before the code. The 005 spec says there are no test users yet, so the run itself waits.
- **Open item for Ian**: run it later with 10 people, or record SC-002 as not measured at hand-in.

## R15. Speed target SC-001

- **Decision**: `test/sc-load.test.js` fires 100 concurrent loads of `/`, its CSS and JS, and `/api/menu`, and checks that p95 is under 2 s. It runs locally by default, and against Railway when `BASE_URL` is set.
- **Rationale**: Locally it proves the server isn't the bottleneck. The Railway run is the real evidence. The script doesn't simulate the 10 Mbps connection, which is recorded as a limit.
- **Alternatives considered**: k6 or autocannon (dependencies).

## R16. `Dish.containsNuts`

- **Decision**: Add the `Dish.containsNuts` boolean column, and a DB `CHECK` that a dish with `containsNuts = 1` has no `nut free` tag (FR-A4-09). JSON key: `containsNuts`.
- **Rationale**: The spec requires a "Contains nuts" warning that isn't a filter tag (FR-A4-08 and -09). Keeping it inside `tags` would make it filterable and break FR-A4-03.
- **Diagram**: `+Boolean containsNuts` was added to `Dish` in `docs/project2/diagrams/03-class.mmd` on 2026-11-29, together with `Cart.isLocked()` and `Cart.unlock()` (R18).

## R17. Railway

- **Decision**: `railway.json` holds `{ "deploy": { "startCommand": "npm run setup && npm start" } }`. The volume is mounted at `/data` with `DATA_DIR=/data`. `TEST_NOW` is never set there. The server listens on `0.0.0.0:$PORT`.
- **Rationale**: The deploy can be rebuilt from the repo. The app imports no package, so it runs the same whether or not Railway installs devDependencies.

## R18. Cart lock and retry answers

- **Decision**: `getSubmission()` creates the id if it is missing, sets `locked = true`, saves, and returns `{ submissionId, items }`. While the cart is locked, `add`, `setQuantity` and `remove` return `{ ok: false, error: 'locked' }`. A 200 makes the page save the last confirmation and call `clear()`. A 422 `menu_changed` calls `updatePrices(menu)`, which rewrites the lines and unlocks. Any other 422 calls `unlock()`. A network error or no answer within 10 s (`AbortSignal.timeout(10000)`) keeps the cart locked and shows "Not confirmed yet". After a reload, a locked cart shows the same state. A retry returns the order's current status, which can be past Received if staff already moved it. After any answer but a confirmation, focus goes back to Place order, or to the cart heading when Place order is off, because Place order is off while it waits and the browser drops focus from it to the page (screen-reader check 2026-12-03, T345, T346).
- **Rationale**: This follows the clarification of 2026-11-28 and FR-A3-20, -21 and -24. `isLocked()` and `unlock()` are separate methods (now in `03-class.mmd`) because unlocking only in `updatePrices(menu)` would refresh prices on a `closed` refusal without listing the changes, which breaks FR-A3-11.

## R19. Seed data

- **Decision**: Use the brief's 9 dishes with their prices and order unchanged, plus 3 more: M4 Cordon bleu (chicken is an ingredient, but not in its name), T1 Tres leches (for the A3 scenario 8 checks), and D3 Piña natural, which is seasonal and tests accent search. There is a low-stock dish (S1 stock 3) and a nuts dish (D1 Horchata with almonds), so every menu state can be shown with the demo data. The full table is in [data-model.md](data-model.md).
- **Rationale**: The check values (₡7,900, ₡8,900 and ₡6,500) still hold, and every state in the Screen States table appears in the demo data (005 FR-D6-11).

## Iteration 2 (2026-12-01)

R20 and R21 are for dish photos on the menu (FR-A1-11 to -14). R22 to R24 are for the order limit
(FR-A3-28 to -34), which came from the peer review of 2026-11-30. R25 is the diagram changes.

## R20. The photo or the placeholder on a dish card

- **Decision**: `dishCard` starts every card with one frame, `<div class="dish-photo">`, above the dish name. When `photo` is a string it holds `<img src="{photo}" alt="{name}" width="1200" height="900" loading="lazy" decoding="async">`; when `photo` is `null` it holds the placeholder, `<span class="dish-photo-placeholder" aria-hidden="true"></span>`. The frame has `aspect-ratio: 4 / 3`, the card's width, a token radius and `--color-page` as its background; the `img` fills it with `object-fit: cover`. The placeholder is the frame's background plus one new icon shape, `public/img/icons/dish.svg` (a plate with a fork and knife), drawn in `--color-muted` by `mask-image` on `::before`, the way 005 draws every icon (tokens-and-parts.md). The `img` gets a one-time `error` listener that replaces it with the placeholder (FR-A1-12), so a photo replaced after the menu loaded (004 R16 "Known limit": the old address is `404`) or a dropped connection never shows a broken image.
- **Rationale**: One frame for both cases means every card in a row has the same layout, the photo can't push the name down when it arrives, and the placeholder is "designed" with the same tokens and icon method as the rest of the product, with no raster file. `alt` is the dish name, as the constitution's photo addition says, even though the heading repeats it. The placeholder says nothing the heading doesn't, so it is hidden from screen readers (spec Assumptions); axe treats an `aria-hidden` element with no focusable content as fine.
- **Conflict with 004**: 004's FR-M6-10, M6 scenario 10, its "Dish with photo" state text, R19 (a placeholder is listed as rejected) and R20 ("a card with no photo is drawn as before", "the 8 reference images stay"), and tasks T291 and T294 say "no photo and no empty space". FR-A1-12 asks for the placeholder, so 001 wins for the customer card. T298 brings those 004 texts in line before any code, keeping 004's task IDs.
- **Alternatives considered**: no frame for a dish with no photo (what 004 had; it is what FR-A1-12 replaces); a placeholder PNG or JPEG (a raster file for one icon, and it can't follow forced colors); `alt=""` on the photo (the constitution asks for the dish name); a placeholder with "No photo" read aloud (noise on every card for screen reader users).

## R21. Lazy loading and SC-001

- **Decision**: Lazy loading is the native `loading="lazy"`, with `width` and `height` on the `img` and the 4:3 frame, so the browser reserves the space and nothing shifts (FR-A1-13). No script watches the scroll. "A menu load" in SC-001 is the page, its CSS and JS, and `/api/menu`: that is everything the name, price and Add need. `test/sc-load.test.js` puts a 1,048,576-byte photo (a JPEG signature then filler, as 004's tests make them, since the server never decodes it) on every seed dish through `openDb`, then each of the 100 customers fetches the menu load and every photo at once, and only the menu load is timed (FR-A1-14). Against `BASE_URL` it fetches whatever `photo` addresses `/api/menu` names.
- **Rationale**: At 10 Mbps one 1 MB photo takes about 0.8 s, so 12 photos can never fit in 2 s, and SC-001 was always about the menu being usable. Loading the photos at the same moment is the worst case for the server, so a pass with them is a pass without them. Chromium loads lazy images within about 1250 px of the screen, so on a 1280 px desktop all 12 seed photos may load at once; the browser test proves laziness at 390, where the 12 cards stand in one column far below the screen.
- **Screenshots**: every menu state that shows dish cards now shows placeholders, because the demo set has no photos. That changes the menu Open reference images, which are approved. The approved rows in `specs/005-design-system/screenshot-review.md` are never changed: the reviewer appends one new `approved` row with the new hash for each new Open image (005 data-model "Review record" allows one row per approved image change), and only then is `--update-snapshots` run for the menu Open images. The tracking, board and menu admin reference images don't show dish cards and stay as they are. The re-reviewed menu screenshots update their review rows' dates (Result `pass`), as 004's T294 does for the Edit form.
- **Alternatives considered**: an `IntersectionObserver` that sets `src` (script for what the browser does natively); a timed run that includes all photos (fails at 10 Mbps by arithmetic, and the spec says the photos load lazily after the menu); a demo set with photos (still changes the Open image, and every other state would carry 12 MB of photos).

## R22. The order limit

- **Decision**: `src/ordering/order-limit.js` exports `OrderLimit`, made once in `server.js` with `max` 5 and `windowMs` 15 × 60 × 1000, and passed to `OrderingController`. It keeps a `Map` from address to an array of acceptance times in ms. `allows(address, now)` drops that address's times older than `now - windowMs` (a time counts while `now - t < windowMs`), deletes the key when none are left, and returns `times.length < max`. `record(address, now)` pushes `now`. `forget(address, now)` takes that time back out. Once per window, `allows` also sweeps every key whose newest time is out of the window. `placeOrder(submissionId, items, address)` runs, in one `OrderStore.transaction`: `findBySubmission` (found: `200`, never counted), `allows` (false: `{ reason: 'too_many_orders' }`), `validate`, `createOrder`, `record`; the router answers `too_many_orders` with `429`. The page shows "Too many orders from this connection. Try again in a few minutes." and treats it like any other refusal: `cart.unlock()`, lines and `submissionId` kept.
- **Rationale**: A sliding window is what "5 orders in 15 minutes" says; a fixed bucket would let 5 at 14:59 and 5 more at 15:01 through (002 R3 rejected it for the same reason). Checking after `findBySubmission` is what makes a retry free (FR-A3-29); checking before `validate` means a customer at the limit isn't asked to review menu changes first (spec edge case). Counting only on acceptance makes FR-A3-30 hold. The whole of `placeOrder` is synchronous in one process, so `allows` and `record` can't interleave with another request. `429` is the HTTP status for exactly this, and it falls outside the page's "any other answer" branch, which would otherwise say "Something went wrong". The sweep keeps the `Map` to the addresses of the last 15 minutes.
- **Tests and the limit**: the existing tests place far more than 5 orders from `127.0.0.1` on one server. `src/server.js` reads `TEST_ORDER_LIMIT` as the limit only when `TEST_NOW` is also set, which Railway never has (R17), so the variable alone can't turn the limit off in production. `test/helpers.js` `startServer` sets `TEST_ORDER_LIMIT=100000` unless the test passes `orderLimit: null`; the order limit tests pass `null` and so test the real 5. The 15 minutes are tested with the server's `clock.advance` (002 research R14), not by waiting.
- **Known limit**: the count lives in one process. Railway runs one; a second instance would need a shared store. `ponytail:` comment in `order-limit.js`.
- **Alternatives considered**: the `RefusedSignIn` table approach from 002 R3 (the spec says memory only and no stored address); a `Retry-After` header (the message already says "a few minutes", and the page doesn't read it); counting refused submissions too (a stale cart would eat the limit); a hash of the address as the key (the address never leaves memory anyway, so a hash adds code and protects nothing).

## R23. The address is never stored or logged

- **Decision**: The address goes from `clientAddress(req)` to `placeOrder` to `OrderLimit`, and nowhere else. `OrderStore.createOrder` doesn't take it, so no column, order or line can hold it. The log line stays `method route-pattern status`, and the `500` handler still logs nothing about the request (R8). `test/a3-order-limit.test.js` sends orders from `203.0.113.7` and `198.51.100.9` (documentation addresses) behind a simulated Railway, then searches the bytes of `mesa.sqlite`, `mesa.sqlite-wal` and the server's whole output for both strings, and checks the `"Order"` and `OrderLine` columns are still the ones in data-model.md.
- **Rationale**: FR-A3-33 is checked against the bytes, not against the code, so a later change that writes the address anywhere fails the test. A restart empties the `Map` by itself (FR-A3-34).

## R24. Which network address

- **Decision**: `postOrder` in `src/server.js` passes `clientAddress(req)`, the one helper both limits use (002 research R3). On Railway (`RAILWAY_ENVIRONMENT_NAME` is set) the address is the `X-Real-IP` header, trimmed. Without Railway, or when that header is missing or empty, it is the connection's address, `req.socket.remoteAddress`. `X-Forwarded-For` isn't read at all. `orderAddress(req)` is deleted.
- **What Railway says** (read on 2026-12-02):
  - Railway's docs, [Specs and limits](https://docs.railway.com/networking/public-networking/specs-and-limits), under Request Headers: "X-Real-IP for identifying client's remote IP." The page doesn't mention `X-Forwarded-For`, and doesn't say whether a value the client sends is replaced.
  - Railway's docs, [Edge networking](https://docs.railway.com/networking/edge-networking): "The edge proxy (tcp-proxy) terminates TLS, adds headers, and looks up routing information", then "Traffic is forwarded over Railway's internal network to your deployment." So there are more hops after the edge.
  - Railway's forum, not the docs, [a question from 2026-09-14](https://station.railway.com/questions/supported-way-to-obtain-a-trusted-client-e09bae3b): a user's test found a sent `X-Real-IP` replaced with the real client address, a sent `X-Forwarded-For` replaced with two entries (the client and another proxy hop), and the connection's own address changing within `100.64.0.0/10`. A moderator there says `X-Real-IP` is overwritten at the edge.
- **Why the last entry failed**: the live check of 2026-12-02 (`status.md`, T315; 002 `status.md`, T123). From one computer, 8 orders in a row were accepted, the 8th with a fake `X-Forwarded-For`, and the 11th wrong sign-in got `401`, not `429`. Railway's HTTP log had the same source address for every request. So the last `X-Forwarded-For` entry isn't one Railway adds for the customer: it changes from one request to the next, and no count ever reaches the limit.
- **Rationale**: `X-Real-IP` is the only header Railway's docs name for the client's address, and the forum test found it replaced at the edge whatever the client sent. The connection's address is right when there is no proxy, so local runs and the tests need nothing extra. One helper for both limits means one rule to check on Railway.
- **Not promised by the docs**: Railway's docs don't say a client can't fake `X-Real-IP`; only the forum does. So the live check after the deploy is the proof: every order and every wrong sign-in sends a different fake `X-Real-IP` and a different fake `X-Forwarded-For`, and the 6th order and the 11th wrong sign-in still get `429`. Anything else means this decision doesn't hold on Railway.
- **Conflict with the spec**: FR-A3-31 names the last `X-Forwarded-For` entry. The live check shows that entry isn't the customer's address, so FR-A3-31 has to be brought in line with this decision before code.
- **Unchanged**: the count stays in memory only, for 15 minutes, and the address is never stored or logged (R22, R23, constitution 1.6.0 Principle III).
- **Alternatives considered**: the last `X-Forwarded-For` entry (the decision from 2026-12-01 until the live check of 2026-12-02; it was taken to be the address Railway's edge adds, but the forum test shows Railway replaces the header with the client and another proxy hop, and on Railway the last entry changed on every request, so 8 orders from one computer were accepted); the connection's address on Railway (there it is an internal address after the edge, which the forum test found changing within `100.64.0.0/10`, so it isn't the customer); the first `X-Forwarded-For` entry (the decision until 2026-12-01; analyze iteration 2 H1 showed a customer's fake first entry gets around the limit).

## R25. Diagram changes

No new diagram file. `docs/project2/diagrams/03-class.mmd` gets `OrderLimit` (`+allows(address, now)`, `+record(address, now)`, `+forget(address, now)`) with `OrderingController --> OrderLimit`, and `placeOrder(submissionId, items, address)`. `A3-place-order` gets the `429 too_many_orders` answer in its alternatives next to the other refusals, or, if that makes the diagram too tall, a **Not drawn** line in `diagrams/README.md`. The menu card's photo or placeholder is a **Not drawn** line under `A1-browse-menu`. Rendered with `npx @mermaid-js/mermaid-cli@12.2.0` and checked for crossing lines with the segment-pair script from 004 research R15.

Rendered on 2026-12-02, with 004's R21 changes: `03-class` has no crossing lines and no line through a box or a label (004 R21 has the numbers and the one style rule it needed). `A3-place-order` keeps the `429` as the **Not drawn** line, so the picture stays the same size; only the `address` is new in `placeOrder`, and its text sits on a white band over the `Cart` line, like the other messages. `A1-browse-menu` is unchanged; the photo line is under **Not drawn**.
