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

- **Decision**: Below the desktop breakpoint, View cart opens the cart in a native `<dialog>` with `showModal()`. Focus moves to the cart heading, and closing returns focus to the bar.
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

- **Decision**: `getSubmission()` creates the id if it is missing, sets `locked = true`, saves, and returns `{ submissionId, items }`. While the cart is locked, `add`, `setQuantity` and `remove` return `{ ok: false, error: 'locked' }`. A 200 makes the page save the last confirmation and call `clear()`. A 422 `menu_changed` calls `updatePrices(menu)`, which rewrites the lines and unlocks. Any other 422 calls `unlock()`. A network error or no answer within 10 s (`AbortSignal.timeout(10000)`) keeps the cart locked and shows "Not confirmed yet". After a reload, a locked cart shows the same state. A retry returns the order's current status, which can be past Received if staff already moved it.
- **Rationale**: This follows the clarification of 2026-11-28 and FR-A3-20, -21 and -24. `isLocked()` and `unlock()` are separate methods (now in `03-class.mmd`) because unlocking only in `updatePrices(menu)` would refresh prices on a `closed` refusal without listing the changes, which breaks FR-A3-11.

## R19. Seed data

- **Decision**: Use the brief's 9 dishes with their prices and order unchanged, plus 3 more: M4 Cordon bleu (chicken is an ingredient, but not in its name), T1 Tres leches (for the A3 scenario 8 checks), and D3 Piña natural, which is seasonal and tests accent search. There is a low-stock dish (S1 stock 3) and a nuts dish (D1 Horchata with almonds), so every menu state can be shown with the demo data. The full table is in [data-model.md](data-model.md).
- **Rationale**: The check values (₡7,900, ₡8,900 and ₡6,500) still hold, and every state in the Screen States table appears in the demo data (005 FR-D6-11).
