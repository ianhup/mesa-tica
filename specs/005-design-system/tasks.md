---

description: "Task list for 005 Design, built last, after 004 Menu Admin"
---

# Tasks: Design

**Input**: Design documents from `specs/005-design-system/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/tokens-and-parts.md](contracts/tokens-and-parts.md), [contracts/layouts.md](contracts/layouts.md), [contracts/browser-checks.md](contracts/browser-checks.md), [quickstart.md](quickstart.md). 001 to 004 are done ([../001-customer-ordering/tasks.md](../001-customer-ordering/tasks.md) T001 to T064, [../002-staff-orders/tasks.md](../002-staff-orders/tasks.md) T065 to T124, [../003-order-tracking/tasks.md](../003-order-tracking/tasks.md) T125 to T171, [../004-menu-admin/tasks.md](../004-menu-admin/tasks.md) T172 to T228). What they left for this feature:

- `public/css/tokens.css` with every token in the contract (001 T015).
- `public/css/parts.css` with every shared part except the icons, the step icons and the oxcart band (001 T016, 002 T076, 003 T129, 004 T219).
- The four pages and their page CSS, built from the parts (001 to 004).
- `test/d1-tokens.test.js` with the FR-D1-02 raw-value rule only (001 T010).
- `test/browser/checks.js` with `checkState`'s 12 checks and the request guard (001 T019).
- `test/browser/states.js` with all 78 states.
- `test/browser/data-sets.js` with `demoSet` and `longTextSet` (004 T221).
- The four page tests: each runs the demo set, and menu admin also runs the long set.
- The 16 reference images and 172 rows in `screenshot-review.md` (156 review rows and 16 approved rows).

**Tests**: Required. Constitution I says the test for a requirement comes before its code. Each test name starts with its ID, for example `FR-D3-02 no sideways scroll on Menu changed at 320 px with the long-text set` (plan, Test Plan). Write the test, run it, **see it fail**, then write the code until it passes. 001 to 004 already built much of what these tests check. When a new test passes on its first run, take out the one rule or line it checks, see it fail, then put the rule back, as 001's T010 did. A test that never failed gets rewritten. A test task always comes before the code task for the same requirement.

**Organization**: The task IDs go on from 004's last task (T228), so this list starts at T229. Phase 1 checks the starting point. Phase 2 adds what several stories need: the 11 icon files, `clock.set`, and the `design.test.js` file. Then there is one phase per story, in the spec's priority order: D1 to D4 (P1), then D5 and D6 (P2). Every story's browser checks are in `test/browser/design.test.js` and named with their IDs, so one story can be run on its own with `npx playwright test design.test.js -g "FR-D1-"`. D3 adds the long-text pass to the menu, tracking and staff tests.

## Format: `- [ ] [ID] [P?] [Story?] Description`

- **[P]**: can run in parallel (a different file, and no dependency on a task that isn't done)
- **[D1]…[D6]**: the story from spec.md (User Story 1 to 6 = Story D1 to D6). Setup, Foundational and Polish tasks have no story label.
- Paths are from the repository root: `public/`, `test/`, `specs/` (plan, Project Structure).

---

## Phase 1: Setup (the starting point)

**Purpose**: Make sure 001 to 004 are really finished before the design is finished on top of them.

- [ ] T229 Check the starting point. On this branch, `npm run setup`, `npm test` and `npm run test:browser` must pass with 001's to 004's suites. Also check:
  - `STATES` in `test/browser/states.js` has 78 entries (menu 18, tracking 16, staff 21, menu admin 23; 85 since iteration 2, with menu 21 and menu admin 27) and 8 with `key: true` (`data-model.md` `States registry.page`, `States registry.key`).
  - `longTextSet` returns the same role names as `demoSet` (`dishes`, `orders`, `tracking`, `cart`, `staff`).
  - The four `*-page.test.js-snapshots/` folders hold the 16 reference images.
  - `specs/005-design-system/screenshot-review.md` has the 156 review rows and the 16 approved rows.

  If anything fails, fix it under 001 to 004 first.

  Run 2026-12-02: `npm test` passed (284 tests). `npm run test:browser` failed 14 tests, all on check 12 in `test/browser/checks.js` (FR-D6-08, matches the reference image), because the reference images only came in `ae51988`. Not passed as written.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The icon files that D2, D4, D5 and D6 paint, the clock the closed menu needs, and the browser test file every story adds to.

**⚠️ CRITICAL**: No story work starts until this phase is done.

- [X] T230 [P] Add to `test/d1-tokens.test.js`: `FR-D1-02 icon files have shapes only`. The 11 files in `../005-design-system/contracts/tokens-and-parts.md` "Icons" exist in `public/img/icons/`: `received`, `preparing`, `ready`, `collected`, `cancelled`, `check`, `current`, `todo`, `info`, `warning` and `error`, each `.svg`. Each file has at least one shape element. No file has a `fill`, `stroke`, `style` or `class` attribute or a `<style>` element. The only attributes on `<svg>` are `xmlns` and `viewBox`. See it fail (no files yet).
- [X] T231 [P] Add `clock.set(iso)` to `test/helpers.js`, next to 002's `clock.advance(ms)`. It moves the server's test clock to the given moment the same way `advance` does (research R8). `design.test.js` uses it for the closed menu.
- [X] T232 Create `test/browser/design.test.js` per `contracts/browser-checks.md` "design.test.js", with no tests yet:
  - `beforeAll` starts one server at `MOMENT` that runs `demoSet` and one at `MOMENT` that runs `longTextSet`.
  - `beforeEach` runs `page.clock.setFixedTime(new Date(MOMENT))`.
  - An `open(page, name, { width, set })` helper goes to `/`, to the tracking link of a role, to `/staff` or to `/staff/menu`, signing in as `roles.staff` for the two staff pages.
  - A `look(locator)` helper returns the computed `color`, `background-color`, `border-*`, `border-radius`, `font-size`, `font-weight` and `padding`, plus the `::before` `mask-image` and `background-color`. Later stories use it to compare one part across pages.

  Needs T231.
- [X] T233 [P] Draw the 11 icons in `public/img/icons/` per `contracts/tokens-and-parts.md` "Icons" and research R4. Each file is one simple shape with no color:
  - The five statuses, each a different shape: tray, pot, bell, bag and crossed circle.
  - `check`, `current` (a filled dot in a ring) and `todo` (an empty ring).
  - `info`, `warning` (a triangle) and `error` (an octagon).

  Makes T230 pass.

**Checkpoint**: `npm test` passes the icon check and every 001 to 004 suite. `design.test.js` runs with both servers and has no tests.

---

## Phase 3: Story D1 - One warm look on every page (Priority: P1) 🎯 MVP

**Goal**: All four pages share the cream page, deep green primary buttons, terracotta highlights, system fonts and the Mesa Tica header with the painted oxcart band. Every color, text size and spacing value comes from `tokens.css`.

**Independent Test**: `npm test` passes `d1-tokens`. `npx playwright test design.test.js -g "FR-D1-"` passes. Put screenshots of the four pages side by side and check that the background, header, band, buttons and highlights match (quickstart section 2, first bullet).

### Tests for D1 (write first, see them fail)

- [X] T234 [P] [D1] Add the D1 file checks to `test/d1-tokens.test.js` (plan Test Plan):
  - `FR-D1-01`: `tokens.css` has exactly one `:root` block and nothing else. Each of `public/index.html`, `track.html`, `staff.html` and `staff-menu.html` links `/css/tokens.css`, then `/css/parts.css`, then its own page CSS, in that order.
  - `FR-D1-07`: no `@font-face` in any CSS, and no `.woff`, `.woff2`, `.ttf`, `.otf` or `.eot` file in `public/`.
  - `FR-D1-08`: no `http:`, `https:` or `//` URL in an `href`, `src` or `action` attribute, a CSS `url()`, a JS `import` or a `fetch` string anywhere in `public/`. The one exception is `xmlns="http://www.w3.org/2000/svg"` in SVG files. JS comments are not URLs.
  - `FR-D1-09` (`data-model.md` `Design values.Text sizes`): exactly 6 `--text-*` tokens, `html` and body text at `var(--text-md)` = `1rem`, none under `0.875rem`, and every `font-size` outside `tokens.css` is a `--text-*` token.
  - `FR-D1-10` (`data-model.md` `Design values.Spacing steps`): exactly 8 `--space-*` tokens. Every `margin*`, `padding*`, `gap`, `row-gap`, `column-gap` and `inset*`/`top`/`right`/`bottom`/`left` value outside `tokens.css` is a `--space-*` token, `0` or `auto`. One task-specific allowance: `--band-height` (the header's bottom padding) and `--bar-height` (the free space at the end of the phone menu), as layouts.md places them, alone or added to a step in `calc()`.
  - `FR-D1-13`: `public/img/oxcart-band.svg` has shapes whose boxes lie in the top half of its `viewBox` and shapes in the bottom half, and no `fill`, `stroke`, `style` or `class`.
  - `SC-001`: one test that runs the FR-D1-02, -09 and -10 rules over every file and reports 100%.

  See them fail (the band file is missing; for the rest, break one link order or put in a raw `margin`, then undo it).
- [X] T235 [P] [D1] Add the D1 browser checks to `test/browser/design.test.js`, on all four pages at 1280 and 390 with the demo set:
  - `FR-D1-03`: `html` background is `--color-page`.
  - `FR-D1-04`: Add, Place order, Sign in, Save, Start preparing and I got it are `.btn-primary`, deep green with light text.
  - `FR-D1-05`: the brand, `.price`, the cart count and problems `.badge`, a pressed `.filter` and the current step use `--color-highlight`.
  - `FR-D1-06`: no `.msg[data-kind="error"]`, `.field-error`, `.block[data-kind="error"]` or `[aria-invalid="true"]` border uses `--color-highlight`.
  - `FR-D1-11`: the header and `.brand` have the same box and `look()` on all four pages.
  - `FR-D1-12`: Board, Menu, Problems with its badge, and Sign out are in the same place on `/staff` and `/staff/menu`.
  - `FR-D1-13` and `FR-D1-14`:
    - The header's `::before` and `::after` mask `url(/img/oxcart-band.svg)`, green and terracotta.
    - The band is as wide as the window at 320, 390, 768, 1280 and 1920.
    - No text or control box in the header overlaps the band's strip.
    - `page.accessibility.snapshot()` has no node for the band.
    - `getAnimations()` on the header is empty, and its pseudo-elements have no `transition`.

  See them fail.

### Implementation for D1

- [X] T236 [P] [D1] Draw `public/img/oxcart-band.svg` per research R4: one tile that repeats sideways, with simple Sarchí-style shapes (diamonds, dots, petals). The green row goes wholly in the top half of the `viewBox` and the terracotta row wholly in the bottom half. Shapes only, with `xmlns` and `viewBox` as the only attributes on `<svg>`. Makes the band part of T234 pass.
- [X] T237 [D1] In `public/css/parts.css`, finish "Header and band" in `contracts/tokens-and-parts.md`, using only tokens:
  - `.site-header` is `position: relative`, with a bottom padding of `--band-height` plus a step (`data-model.md` `Design values.Layout`).
  - `::before` and `::after` hold the band: `content: ""`, absolutely placed along the bottom edge, full width, `--band-height` tall, `mask: url(/img/oxcart-band.svg) 0 0 / auto 200% repeat-x`. `::before` is `--color-primary`. `::after` is `--color-highlight` with `mask-position: 0 100%`. No transition and no animation.
  - `.brand` is `--text-2xl`, bold and terracotta.
  - `.staff-nav` sits in the same place on both staff pages.
  - The highlight color goes on `.price`, `.badge`, `.filter[aria-pressed="true"]` and `li[data-step="current"]`, and never on an error part.

  Makes T235's FR-D1-05, -06, -11 to -14 pass.
- [X] T238 [D1] Make the rest of T234 and T235 pass in the files they name:
  - In the four HTML files, the link order is tokens, then parts, then the page CSS.
  - In `public/css/menu.css`, `tracking.css`, `staff.css` and `menu-admin.css`, every `font-size` and spacing value uses a token (T234's rules).
  - The main action of each screen area is `btn-primary` in `public/js/menu-page.js`, `tracking-page.js`, `staff-page.js` and `menu-admin-page.js`.

  Change nothing a page does or says.

**Checkpoint**: `npm test` passes `d1-tokens`. `design.test.js -g "FR-D1-"` passes. Every 001 to 004 suite is still green except the 16 reference images' `toHaveScreenshot`, which T274 replaces after Ian approves them (the band changes them). This is the MVP: every page plainly belongs to the same soda, and no value or file comes from outside the shared set.

---

## Phase 4: Story D2 - The same parts everywhere (Priority: P1)

**Goal**: Each shared part looks and behaves the same on every page it shows on: buttons, fields, messages, status labels with their icons, dish labels, tags, the "Contains nuts" warning, the confirm dialog, prices, the badge and the freshness line.

**Independent Test**: `npx playwright test design.test.js -g "FR-D2-|SC-008"` passes. Look at the grayscale image of the five status labels and tell each one apart by its word and icon.

### Tests for D2 (write first, see them fail)

- [X] T239 [D2] Add the cross-page part checks to `test/browser/design.test.js`, comparing `look()` across every page a part shows on, at 1280 and 390:
  - `FR-D2-01` and `SC-008`: every part in FR-D2-01's list looks the same wherever it shows.
  - `FR-D2-09`: the four `.msg` kinds each have a different `::before` icon (`info`, `check`, `warning`, `error`), border color and background.
  - `FR-D2-10`:
    - Warning: "Updates stopped" (board and menu admin), "Updates unavailable" (tracking) and every conflict.
    - Error: every refusal.
    - Success: "Saved", "Link copied" and "Sent. The restaurant will look at it."
    - Info: "Closed. Opens {day} at {time}".
  - `FR-D2-11`: the five `.status[data-status]` labels each have their own color and icon, and the same label looks the same on the board card, the opened order, the menu confirmation and the tracking page.
  - `FR-D2-12`:
    - The five status icon files differ byte for byte, and the five words differ.
    - A grayscale screenshot of the five labels is saved to `test/browser/screenshots/design/status-labels-grayscale.png` for Ian's review.
    - That one test uses `test.use({ bypassCSP: true })` and `page.addStyleTag` with `html { filter: grayscale(1) }`, since the page's CSP blocks inline styles.
  - `FR-D2-13`: "Sold out", "Only 3 left", "On sale · 40 left", "Sold out · marked by staff" and "Ended {date} · hidden from customers" are `.dish-label`, the same on `/` and `/staff/menu`.
  - `FR-D2-14`: `vegan` is the same `.tag` on a menu card, a menu admin row and the menu admin form.
  - `FR-D2-15`: a picked `.filter` has `aria-pressed="true"`, the `check` icon and the terracotta fill.
  - `FR-D2-16`: `.nuts` is the same on the menu card, the menu admin row and the form. It has the `warning` icon, is not a pill, is not a `button`, and its `look()` differs from `.tag` and `.filter`.
  - `FR-D2-19`: every price matches `/^₡\d{1,3}(,\d{3})*$/` in `.price`, and `.price-total` is a larger size and bolder than a line price.
  - `FR-D2-21`: the cart count and the problems badge are `.badge`, with the number as their text.
  - `FR-D2-22`: `.fresh` is in the same place and has the same `look()` on the board, menu admin and tracking.

  See them fail.
- [X] T240 [D2] Add the control checks to `test/browser/design.test.js`:
  - `FR-D2-02`: Cancel order, Remove, Remove both and Confirm cancel are `.btn-danger`.
  - `FR-D2-04`: a primary, a secondary and a danger button each differ in `look()` when focused, hovered, pressed (mouse held down), off (`disabled`) and busy. A busy Place order and Save, with the request held by `page.route`, show "Placing your order…" and "Saving…" and keep their width and height to the pixel.
  - `FR-D2-07`: a refused quantity, stock count, cancel reason, note and password each show `.field-error` under the field, with the `error` icon and the thick error border, with the same `look()` on all four pages.
  - `FR-D2-08`: dish name, description, cancel reason and note each have `.count` under the field.
  - `FR-D2-17`: "Mark #3 collected?", "Remove Contains nuts from {dish}?" and "Remove vegan as well?" are each `dialog.confirm`, with the question as the `<h2>` and the safe choice (Go back, Keep warning, Keep both) first.
  - `FR-D2-18`: when each dialog opens, focus is inside it. Tab and Shift+Tab stay inside. Escape closes it with no request sent (counted with `page.on('request')`). Focus returns to the button that opened it.
  - `FR-D2-20`: on every page, every focused control has the same `outline`, `--focus-width` (3 px, at least 2 px) in `--color-focus` (`data-model.md` `Design values.Borders and focus`).

  See them fail.

### Implementation for D2

- [X] T241 [D2] In `public/css/parts.css`, wire the icons and finish the part looks per `contracts/tokens-and-parts.md` "Parts" and research R4, R5, using only tokens:
  - Every icon is a `::before` with `content: ""`, `inline-block`, `--icon-size` square, `mask: url(/img/icons/<name>.svg) center / contain no-repeat`, and a token or `currentColor` as its `background-color`. The icons go on:
    - `.status` per `data-status`;
    - `.msg` per `data-kind`;
    - `.field-error`;
    - `.block[data-kind="error"]`;
    - `.nuts` (warning);
    - `.filter[aria-pressed="true"]` (check).
  - Each button kind has its hover, pressed (`scale(0.98)`), off and busy looks. The busy button is an `inline-grid` with `.idle` and `.busy` in one cell.
  - `[aria-invalid="true"]` has the thick error border.
  - `.price-total` is `--text-xl` and bold.

  Makes T239's look checks and T240's FR-D2-04, -07 and -20 pass.
- [X] T242 [P] [D2] In `public/js/menu-page.js`, make what T239 and T240 find on `/` match the parts contract:
  - The confirmation has the `.status` "Received" label.
  - "Link copied" is a success message and "Closed. Opens…" an info message.
  - Not confirmed yet and Menu changed are warning messages, and Refused: closed is an error message.
  - Prices use `.price` and the total `.price-total`. The cart count is a `.badge`.
  - Place order holds both its idle and busy texts.
- [X] T243 [P] [D2] In `public/js/tracking-page.js`, make what T239 and T240 find on the tracking page match the parts contract:
  - The status is `.status.status-lg`.
  - "Updates unavailable" is a warning message, "Sent. The restaurant will look at it." a success message, and Not sent an error message.
  - The note field has `.count` and `.field-error`.
  - The freshness line is `.fresh`.
- [X] T244 [P] [D2] In `public/js/staff-page.js` and `public/staff.html`, make what T239 and T240 find on the board match the parts contract:
  - Status labels are `.status`, and the problems count is a `.badge`.
  - Mark collected opens `dialog.confirm` with Go back first. It acts only when `returnValue === 'confirm'` and then returns focus (research R6).
  - Cancel and Confirm cancel are `.btn-danger`.
  - "Updates stopped" and conflicts are warning messages, and refusals are error messages.
  - The password and cancel reason fields have `.field-error`, and the cancel reason has `.count`.
- [X] T245 [P] [D2] In `public/js/menu-admin-page.js` and `public/staff-menu.html`, make what T239 and T240 find on `/staff/menu` match the parts contract:
  - "Remove Contains nuts from {dish}?" (Keep warning first, Remove as `.btn-danger`) and "Remove vegan as well?" (Keep both first, Remove both as `.btn-danger`) are `dialog.confirm`. Each returns focus when it closes.
  - "Saved" is a success message, and "Stock changed by orders" and conflicts are warning messages.
  - Save holds both "Save" and "Saving…".
  - Tags are `.tag`, the nuts warning is `.nuts`, and dish labels are `.dish-label`, the same elements as on `/`.
  - Name and description have `.count`, and every refused field has `.field-error`.

**Checkpoint**: `design.test.js -g "FR-D2-|SC-008"` passes. The grayscale image shows five different icons with their words. Every 001 to 004 suite is still green except the 16 reference images' `toHaveScreenshot`, which T274 replaces after Ian approves them.

---

## Phase 5: Story D3 - Desktop first, then phone (Priority: P1)

**Goal**: Every page is laid out for 1280 px first and then for 390 px. Nothing scrolls sideways from 320 to 1920 px, no text is cut off even with the longest text, controls are 44 × 44 on a phone, and the phone cart opens full screen and gives focus back. This story adds the long-text set to the menu, tracking and staff tests, now that 004's add route can make those dishes.

**Independent Test**: `npm run test:browser` runs every state of the four pages with both data sets (312 runs) and they pass. `design.test.js -g "FR-D3-"` passes. Open and close the phone cart with the keyboard (quickstart section 2, second bullet).

### Tests for D3 (write first, see them fail)

- [X] T246 [P] [D3] Add the `long` pass to `test/browser/menu-page.test.js` per `contracts/browser-checks.md` "How a page test uses them":
  - The loop runs for `['demo', 'long']`.
  - The long set gets its own pair of servers, at `MOMENT` and `CLOSED_MOMENT`, each running `longTextSet` (`data-model.md` "Long-text set": Dishes and Cart).
  - Each `reach` entry uses the roles it is given, so Sold out dish, Low stock and Contains nuts show the long dishes, and the cart is 99 × `plain` at ₡98,999,901.
  - `afterAll` fails unless all 18 menu states were checked at 1280 and 390 with both sets.

  The `checkState` failures name `FR-D3-02`, `-03`, `-04`, `-05`, `-11`, `FR-D6-10` and `FR-D6-12` with the set. See them fail on the long set (or, if they pass, take out one `overflow-wrap` in `menu.css`, see a failure, and put it back).
- [X] T247 [P] [D3] Add the `long` pass to `test/browser/tracking-page.test.js` the same way:
  - It uses a server that runs `longTextSet` and the tokens in its `roles.tracking`: #99995 to #99999, with the 200-character note and the 200-character cancel reason that has a 60-character word (`data-model.md` "Long-text set": Orders).
  - `afterAll` checks all 16 tracking states with both sets.

  See them fail.
- [X] T248 [P] [D3] Add the `long` pass to `test/browser/staff-page.test.js` the same way:
  - Board shows 50 Received orders in one column.
  - Ready is #99999 with 99 × `plain`, and Cancelled has the 200-character reason.
  - The cancel form is filled with 200 characters.
  - `afterAll` checks all 21 staff states with both sets.

  See them fail.
- [X] T249 [P] [D3] Add the layout checks to `test/browser/design.test.js` (`contracts/layouts.md`).
  - Menu page:
    - `FR-D3-01`: each page CSS file has exactly one `@media (width < 60em)` block, after its base rules, and each page's layout differs between 1280 and 390.
    - `FR-D3-06`: at 1920 the content is 1280 px wide and centred.
    - `FR-D3-07`: at 1280 the dish grid has at least 2 columns, the cart column is to its right, and the cart stays in the window while the page scrolls to the end.
    - `FR-D3-08`: with a 20-line cart (built in the test), the lines scroll inside the cart, and the total and Place order stay in the window.
    - `FR-D3-09`: at 390 the bar is fixed to the bottom, with "2 items · ₡6,500" and View cart for a cart of 1 × M2 and 1 × S3 built in the test, or "Your cart is empty". The count is in units, so 001's ₡6,500 cart (1 × M1, 2 × D2) would show "3 items · ₡6,500".
    - `FR-D3-10` and `FR-D3-20`:
      - View cart opens the cart to the window's full size.
      - Its heading and Close are at the top, and the total and Place order at the bottom.
      - Focus is on the cart heading.
      - Tab never reaches the menu, and a tap on the menu's place hits the cart.
      - `page.accessibility.snapshot()` has only the cart.
      - Close returns focus to the bar.
    - `FR-D3-12`: the open message, and after `clock.set(CLOSED_MOMENT)` and a reload the closed message, is the first thing in the content at both widths.
  - Other pages:
    - `FR-D3-13`: the tracking column is at most `--read-max` wide at both widths.
    - `FR-D3-14`: at 1280 the board columns Received, Preparing and Ready are side by side, each headed by its `.status` and count, with the filters and `.fresh` above them.
    - `FR-D3-15`: at 390 the columns are stacked in that order. On the long set, the 50-order column makes the page longer and nothing scrolls sideways.
    - `FR-D3-16`: an opened order is a `dialog.panel` at the right at 1280 and full screen at 390, with Back to board, and the filter is kept after Back to board.
    - `FR-D3-17`: menu admin has no `<table>`. It shows rows at 1280 and one card per dish at 390.
    - `FR-D3-18`: the edit form, add form and history are a panel at 1280 and full screen at 390.
    - `FR-D3-19`: the sign-in card is centred and at most `--signin-width` wide at both widths.

  See them fail.

### Implementation for D3

- [X] T250 [P] [D3] In `public/css/menu.css`, fix what T246 and T249 find, per `contracts/layouts.md` "Menu page `/`", using only tokens:
  - Dish names and descriptions wrap (`overflow-wrap: anywhere`) and the tags and labels wrap.
  - The grid is `repeat(auto-fill, minmax(var(--card-min), 1fr))`.
  - The cart is sticky, and its lines scroll between the heading and the total.
  - Under `60em`, the bar is fixed at `--bar-height`, with `--bar-height` free at the page's end and `scroll-padding-bottom`, and the cart `<dialog>` is full screen with its fixed top and bottom.
- [X] T251 [P] [D3] In `public/js/menu-page.js`, for the phone cart `<dialog>` (001 R10, opened with `showModal()`, so the menu behind is inert): move focus to the cart heading (`tabindex="-1"`) when it opens, and back to View cart when it closes. Makes T249's FR-D3-10 and -20 pass with T250.
- [X] T252 [P] [D3] In `public/css/tracking.css`, fix what T247 and T249 find, per `contracts/layouts.md` "Tracking page `/track/{token}`": the one `--read-max` column at both widths, and the long reason, the note and the order lines wrapping without being cut off. Use only tokens.
- [X] T253 [P] [D3] In `public/css/staff.css`, fix what T248 and T249 find, per `contracts/layouts.md` "Staff board `/staff`", using only tokens:
  - The nav wraps under the brand below `60em`.
  - The three columns are side by side at 1280 and stacked below `60em`.
  - Order cards wrap the long lines.
  - The panel is `--panel-width` at 1280 and full screen below `60em`.
  - The sign-in card is centred.

  If the filter is not kept after Back to board, fix that in `public/js/staff-page.js`.
- [X] T254 [P] [D3] In `public/css/menu-admin.css`, fix what T249 and the long pass in `menu-admin-page.test.js` find, per `contracts/layouts.md` "Menu admin `/staff/menu`": the rows of labelled values at 1280, one card per dish below `60em` with the actions in a wrapping row, and the panels full screen below `60em`. Use only tokens.

**Checkpoint**: `npm run test:browser` passes all 78 states at 1280 and 390 with the demo and long-text sets, except the 16 reference images' `toHaveScreenshot`, which T274 replaces after Ian approves them, and `design.test.js -g "FR-D3-"` passes. Nothing scrolls sideways from 320 to 1920 px, and the phone cart works by keyboard.

---

## Phase 6: Story D4 - The order status at a glance (Priority: P1)

**Goal**: The tracking page puts the status at the top in the largest text, with its explanation, its time and the four steps under it. The Ready and Cancelled looks put what Helen needs right under the status, and on a 390 × 700 phone screen all of it shows without scrolling.

**Independent Test**: `design.test.js -g "FR-D4-"` passes at 390 × 700 for every status. A screen reader reads "Step 2 of 4: Preparing, current step" on a Preparing order.

### Tests for D4 (write first, see them fail)

- [X] T255 [D4] Add the tracking checks to `test/browser/design.test.js`, at 390 × 700 for each of the `received`, `preparing`, `ready`, `collected` and `cancelled` tracking roles, with the demo set (and the long set for `-05`):
  - `FR-D4-01`: the `.status.status-lg` has the largest `font-size` on the page and sits above the order details, with the explanation and "{Status} since {time}" under it.
  - `FR-D4-02`: the four `li` of `ol.steps` hold the words Received, Preparing, Ready and Collected. Done steps have the `check` icon, the current step the `current` icon, and steps to come the `todo` icon. The steps differ in icon and text, not only in color.
  - `FR-D4-03`: each step's `.vh` text has the form "Step {n} of 4: {name}, {state}", Preparing reads "Step 2 of 4: Preparing, current step", and only the current `li` has `aria-current="step"`.
  - Collected (scenario 5): all four steps are done and the label says Collected.
  - `FR-D4-04`: Cancelled has no `ol.steps`, and the `.status` Cancelled, the `blockquote.reason` and the contact are at the top.
  - `FR-D4-05`: at 390 and 320 the steps wrap onto more lines, and no step's name is cut off.
  - `FR-D4-06`:
    - The Ready status area has the success background and the thick green border.
    - The order number is `--text-3xl`.
    - The pickup instructions, "Pay at pickup: ₡2,800" (the `ready` order #3 is 2 × S2) and I got it (or its thanks message after the tap) are inside the area.
  - `FR-D4-07`: the label, the explanation and, for Ready, the order number are fully inside the 700 px window with no scrolling.
  - `FR-D4-08`: when stale (`page.route` aborts the checks), the warning message is above the status area, "May be out of date" shows on the status, and the status text keeps its color and has no `opacity` below 1.
  - `FR-D4-09`: under the status area come the order details, then the note card, then `.fresh`, in that order.

  See them fail.

### Implementation for D4

- [X] T256 [D4] In `public/css/parts.css`, give `ol.steps` its icons per `contracts/tokens-and-parts.md` "Steps", using only tokens:
  - `li[data-step="done"]::before` is `check` in `--color-primary`.
  - `current` is the `current` icon with the word bold in `--color-highlight` and the thick underline.
  - `todo` is the `todo` icon in `--color-muted`.

  The row wraps. `.status-lg` is `--text-3xl`. Makes T255's FR-D4-02 and -05 pass.
- [X] T257 [P] [D4] In `public/css/tracking.css`, make the top of the page fit 390 × 700 per `contracts/layouts.md` "Tracking page" (header on one line, the status area first with no message above it unless stale), with the Ready look, the Cancelled look and the order of the cards below. Makes T255's FR-D4-01, -04, -06, -07 and -09 pass.
- [X] T258 [P] [D4] In `public/js/tracking-page.js`, make the parts of T255 that live in the markup pass:
  - Each step has its `.vh` text and an `aria-hidden` word, and `aria-current="step"` is on the current one.
  - A Cancelled order has no steps.
  - The stale warning goes above the status area, and "May be out of date" is on the status.

  Keep 003's words.

**Checkpoint**: `design.test.js -g "FR-D4-"` passes, and 003's tracking tests are still green except the 6 tracking reference images' `toHaveScreenshot`, which T274 replaces after Ian approves them. Helen can read the status, and for Ready her number, on a phone without scrolling.

---

## Phase 7: Story D5 - Every screen state designed (Priority: P2)

**Goal**: All 78 states are built from the shared parts. Loading, empty and error blocks look the same everywhere, closed, stale and conflict states use the right message in the right place, and no page is ever blank.

**Independent Test**: `npm test` passes `d6-screenshots`' registry check. `design.test.js -g "FR-D5-"` passes. Every state's screenshot at 1280 and 390 matches the Screen States table (spec).

### Tests for D5 (write first, see them fail)

- [X] T259 [P] [D5] Create `test/d6-screenshots.test.js` with `FR-D5-01 the states registry matches the spec`. It reads the four tables under "### Screen States (all four pages)" in `specs/005-design-system/spec.md` and maps the page headings `/`, `/track/{token}`, `/staff` and `/staff/menu` to `menu`, `tracking`, `staff` and `menu-admin`. It checks that `STATES` from `test/browser/states.js` has the same 78 rows, with the same `data-model.md` `States registry.page` and `States registry.state`, in the same order, and that `States registry.key` is true for exactly the 8 key states in FR-D6-08. See it fail by renaming one row in `states.js`, then put it back.
- [X] T260 [P] [D5] Add the state checks to `test/browser/design.test.js` at 1280 and 390, and check 13 to `checkState` in `test/browser/checks.js`:
  - `FR-D5-02`: check 13 in `contracts/browser-checks.md`. `main` is visible and not empty, and every visible `.msg` and `.block` has its kind, its text and its shared look (no browser-default border or background). It runs in every page test's states, so all 78 states at both widths and with both sets are checked. See it fail by emptying `main` in one `reach` entry and by putting in a `.msg` with no `data-kind`, then undo it.
  - `FR-D5-03`: the menu, tracking, board and menu admin loading states are each `.block[data-kind="loading"]` with `role="status"`, the same `look()`, text in the place of the content, and no `getAnimations()`.
  - `FR-D5-04`:
    - "Your cart is empty", "No dishes available right now" (001's No dishes, with every dish set out of season or sold out in the test), "No dishes match" (with Clear search and tags), "No orders Received", "No {filter} orders" (002's Empty filter, for example "No cancelled orders" with no cancelled order), "No open problems" and "No dishes yet" (with Add dish) are each `.block[data-kind="empty"]`.
    - Each has the same `look()`.
  - `FR-D5-05`: "The menu could not load" (with Try again), "Can't load your order right now. Trying again." and "This link is not valid" (with its hint) are each `.block[data-kind="error"]` with the same `look()`.
  - `FR-D5-06`: after `clock.set(CLOSED_MOMENT)`, the info message is first in the content, and Place order's `aria-describedby` text is the same "Closed. Opens {day} at {time}".
  - `FR-D5-07`: stale on the board, menu admin and tracking is the same warning `.msg` at the top of the content, above `.fresh`, and the kept data's `color` and `opacity` are the same as before the stale state.
  - `FR-D5-08`: the order changed (in the panel, above the moves), dish changed (top of the form), menu changed in the cart, stock changed by orders (under the stock field) and note already handled (next to the note) conflicts are each a warning `.msg` next to what changed, with one `li` per change.
  - `FR-D5-09`: the Ready and Cancelled `.status` labels have the same `look()` on the board card, the opened order and the tracking page, and `blockquote.reason` has the same `look()` in the opened order and on the tracking page.
  - `FR-D5-10`: for Saved, Link copied, Sent and a refusal, an element below the action's area moves down by no more than the new message's own height.

  See them fail.

### Implementation for D5

- [X] T261 [D5] In `public/css/parts.css`, finish the blocks and the quoted reason per `contracts/tokens-and-parts.md` "Parts", using only tokens:
  - Loading block: a card with a dashed border and centred muted text. No spinner and no animation.
  - Empty block: a dashed card with centred text and its action under it.
  - Error block: a thick error border, the `error` icon, the text and its action.
  - `blockquote.reason`: a thick muted left border.

  Makes T260's look checks pass.
- [X] T262 [P] [D5] In `public/css/menu.css` and `public/js/menu-page.js`, put the menu states where `contracts/layouts.md` "Menu page" and "Every page" say:
  - The closed info message goes at the top of the content, with the same text as the off reason.
  - Menu changed goes in the cart, above the lines, with one `li` per change.
  - The empty and error blocks go in the place of the dishes or the cart lines.
- [X] T263 [P] [D5] In `public/css/tracking.css` and `public/js/tracking-page.js`, put the tracking states where `contracts/layouts.md` "Tracking page" says:
  - Loading, Can't load and Link not valid (with its hint) are blocks in the place of the status area, under the header.
  - The Cancelled reason is a `blockquote.reason`.
- [X] T264 [P] [D5] In `public/css/staff.css` and `public/js/staff-page.js`, put the board states where `contracts/layouts.md` "Staff board" says:
  - The empty block goes inside an empty column, and in the place of the list for an empty filter and No open problems.
  - Stale goes at the top of the content.
  - Change refused and Conflict go in the panel above the moves, with the typed reason kept.
  - Note already handled goes next to the note.
  - The Cancelled reason in the opened order is a `blockquote.reason`.
- [X] T265 [P] [D5] In `public/css/menu-admin.css` and `public/js/menu-admin-page.js`, put the menu admin states where `contracts/layouts.md` "Menu admin" says:
  - "No dishes yet" with Add dish, and "The menu could not load" with Try again, go in the place of the list.
  - Stale goes at the top of the content.
  - Stock changed by orders and Still marked sold out go right under the stock field.
  - Saved goes at the top of the row or form.
  - Conflict goes at the top of the form, with one `li` per change.

**Checkpoint**: `npm test` passes the registry check. `design.test.js -g "FR-D5-"` passes. No state is blank in any screenshot in `test/browser/screenshots/`.

---

## Phase 8: Story D6 - Calm motion, readable contrast, checked in screenshots (Priority: P2)

**Goal**: Motion is small, once and at most 200 ms, and there is none under reduced motion, even when the setting is turned on with the page open. Every color pair passes its contrast minimum, the parts stay visible in forced colors, and the done gate's review record is checked by a test.

**Independent Test**: `npm test` passes `d1-tokens` (motion and contrast) and `d6-screenshots`. `design.test.js -g "FR-D6-|SC-005"` passes. The key states' `toHaveScreenshot` and the long passes are already in every page test (`FR-D6-08`, `-10`, `-11`, `-12`, `SC-009`).

### Tests for D6 (write first, see them fail)

- [X] T266 [P] [D6] Add the motion and contrast file checks to `test/d1-tokens.test.js`:
  - `FR-D6-02` (`data-model.md` `Design values.Motion`): every duration token is at most 200 ms. No CSS file in `public/` has `infinite`, `alternate` or an `animation-iteration-count` other than 1.
  - `FR-D6-04` and `FR-D6-05`: every row of `data-model.md` "Contrast pairs" is checked at its minimum. The hex values are read from `tokens.css`, `var()` references resolved (for example `--color-success` → `--color-primary`, `--status-*` → their role tokens) and the WCAG formula applied, with each failing pair named.

  See them fail by putting a too-light `--color-muted` and a `--motion-duration` of 300 ms in a copy of the tokens the test reads, then use the real file.
- [X] T267 [P] [D6] Add the review record checks to `test/d6-screenshots.test.js`. Needs T259.
  - `FR-D6-07` and `SC-007`: `specs/005-design-system/screenshot-review.md` has exactly one review row per state in `STATES` and per width (156 rows). Each row has `data-model.md` `Review record.Page`, `Review record.State` (as in the registry), `Review record.Width` (`1280` or `390`), `Review record.Date` (`YYYY-MM-DD`), `Review record.Reviewer` (`Ian`), `Review record.Scroll`, `Review record.Text`, `Review record.Parts` and `Review record.Contrast` all `pass`, and `Review record.Result` `pass`.
  - `FR-D6-09`: `playwright.config.js` has `updateSnapshots: 'none'`, and every reference image in the four `*-page.test.js-snapshots/` folders has a row with `Review record.Result` `approved` for its page, state and width whose `Review record.Image` is the SHA-256 of that image file (`node:crypto` `createHash('sha256')`), so an image replaced without a new approval fails.

  See them fail by deleting one row, then put it back.
- [X] T268 [P] [D6] Add the motion and forced-colors checks to `test/browser/design.test.js`:
  - `FR-D6-01`: after load and with nothing pressed, and after a hover, `document.getAnimations()` is empty. Animations run only when the phone cart, an order panel or a menu admin panel opens or closes, when a message appears, when a status label changes on the board or tracking page, and when a button is held down.
  - `FR-D6-02`: each of those animations has `effect.getTiming().duration` ≤ 200 and `iterations` 1.
  - `FR-D6-01`, status fade: on the board and the tracking page, a 2-second check that returns the same status starts no animation on `.status`, and only a real status change (a move with `moveOrder`) starts one fade.
  - `FR-D6-03` and `SC-005`: the same actions after `page.emulateMedia({ reducedMotion: 'reduce' })` before load, and again when it is set with the page open, start no animation, and every computed `transition-duration` and `animation-duration` is `0s`.
  - `FR-D6-05`: the focus ring, the field borders and the icons use the tokens checked in T266.
  - `FR-D6-06`: with `page.emulateMedia({ forcedColors: 'active' })`, `.status`, `.tag`, `.nuts`, `.msg`, `.dish-label` and `.badge` keep a visible border. Their `::before` icons have `forced-color-adjust: none` and `CanvasText`, the pressed filter has a `Highlight` border, and the focus ring shows.

  See them fail.

### Implementation for D6

- [X] T269 [P] [D6] In `public/css/tokens.css`, change any color that T266 finds below its minimum, and write the new value in `contracts/tokens-and-parts.md` "Color" and in the "Computed" column of `data-model.md` "Contrast pairs" (`data-model.md` `Design values.Colors by role`). Change nothing that passes.
- [X] T270 [D6] In `public/css/parts.css`, write the motion and forced colors per research R7 and `contracts/tokens-and-parts.md` "Forced colors and reduced motion", with `--motion-duration` and `--motion-ease` only:
  - `dialog.panel` opens and closes with a fade and a short slide, through `@starting-style` and a `transition` on `[open]`. `dialog.confirm` gets no motion, since FR-D6-01 doesn't list it.
  - `.msg` fades in once when put in. `.status` fades in once only when the status really changes (research R7): in `public/js/staff-page.js` and `public/js/tracking-page.js`, a check that returns the status already on screen keeps the label element as it is, and only a new status puts in a new label with the fade.
  - `.btn:active` scales to 0.98.
  - The `@media (forced-colors: active)` block covers the icons, borders, `Highlight` and the focus ring.
  - The reduced-motion rule stays the last rule in the file.

  Makes T268 pass with T271.
- [X] T271 [P] [D6] In `public/css/menu.css`, give the phone cart `<dialog>` the same open and close motion as the panel (`@starting-style`, `--motion-duration`), under `60em` only.

**Checkpoint**: `npm test` passes `d1-tokens` and `d6-screenshots`. `design.test.js -g "FR-D6-|SC-005"` passes. With reduced motion on, nothing moves on any page.

---

## Phase 9: Polish and the done gate

**Purpose**: The band and the icons changed every picture, so the whole screenshot set is reviewed again and the 16 reference images are approved again. Then the constitution's done gate for this feature, and for 001 to 004 with it.

- [X] T272 Run `npm test` and `npm run test:browser`. Every suite passes, and every page test's `afterAll` finds all its states checked at 1280 and 390 with both sets (312 runs). The only expected failures are the 16 key states' `toHaveScreenshot`, since the band and the icons changed them; T274 handles those.
- [X] T273 Review the 156 new screenshots in `test/browser/screenshots/<page>/` and `status-labels-grayscale.png` against the visual checklist. The checklist items are no sideways scrolling, no cut-off or overlapping text, shared parts used and contrast passed, plus the five labels told apart in grayscale. Fix what fails. Then update each of the 156 rows in `specs/005-design-system/screenshot-review.md` with `data-model.md` `Review record.Date`, `Review record.Reviewer`, the four items and `Review record.Result`.
- [X] T274 After Ian approves the 16 key screenshots, do these in order:
  1. Run `npx playwright test --update-snapshots` once.
  2. Add their 16 `approved` rows to `screenshot-review.md` (`data-model.md` `Review record.Result`), each with the SHA-256 of its new image in `Review record.Image`.
  3. Commit the images together with the rows.
  4. Run `npm run test:browser` again and see `toHaveScreenshot` pass, and `npm test` pass `d6-screenshots`.
- [ ] T275 [P] Do the keyboard-only pass in quickstart section 5 on all four pages at 1280 and 390. Write the date and result in `specs/005-design-system/status.md`, one line per story D1 to D6.
- [ ] T275a [P] Do the screen reader pass with VoiceOver on macOS that constitution II asks for once per page before the hand-in, on `/`, `/track/{token}`, `/staff` and `/staff/menu` with the demo set: every control has its name and role, every status and message is read, the polite and alert regions announce their changes, and the band is skipped. Write the date and result in each page's feature `status.md` (`specs/001-customer-ordering/status.md`, `002-staff-orders`, `003-order-tracking` and `004-menu-admin`), one line per page.
- [ ] T276 [P] Run quickstart sections 1 to 4 by hand from a fresh clone. This includes the raw-value demo in section 1, a screen reader skipping the band, and turning on reduced motion with a page open. Fix any step in `specs/005-design-system/quickstart.md` that doesn't match.
- [X] T277 Check that every ID in `spec.md` appears in at least one test name in this feature's own test files (`test/d1-tokens.test.js`, `test/d6-screenshots.test.js`, `test/browser/design.test.js`, and the `checkState` checks and long passes 005 adds to the four page tests), not anywhere under `test/`, because the SC IDs repeat across features and a match in another feature's test proves nothing for this one: FR-D1-01 to FR-D1-14, FR-D2-01 to FR-D2-22, FR-D3-01 to FR-D3-20, FR-D4-01 to FR-D4-09, FR-D5-01 to FR-D5-10, FR-D6-01 to FR-D6-12, and SC-001 to SC-009. The `checkState` IDs count through the page tests' names. List any gap with `grep` and add the missing test.

---

## Phase 10: Iteration 2 - a warmer look (2026-12-01)

**Purpose**: The spec's iteration 2: the green header with a bigger band, the photo frame on top of every dish card, bigger and bolder dish names and prices, the terracotta fill on picked filters in the spec's words, and more space between cards and sections (FR-D1-05, -13, -15 to -17, FR-D2-15, -20, -23, -24, FR-D3-21, -22, FR-D6-06, SC-010; research R14). Token values change and no token is added or renamed. The task IDs go on from the highest ID in any `specs/*/tasks.md` (001's T315), so this phase starts at T316. Every existing task ID above is kept.

The registry and the counts were brought in line with the spec when it changed, on 2026-12-01: the 7 new states are in `test/browser/states.js` in the order of the spec's tables, and `test/d6-screenshots.test.js` expects 85 states and 170 screenshots. That is the registry part of 004 T282 and 001 T299. Since then `FR-D5-01` passes, `FR-D6-07` fails on the 14 review rows not written yet, and the menu and menu admin browser loops fail on the 7 states until 001 T300, T304 and 004 T283, T284 give them their `reach` entries.

**Independent Test**: `npm test` passes `d1-tokens`. `npx playwright test design.test.js -g "FR-D1-1[3-7]|FR-D1-05|FR-D2-(15|20|23|24)|FR-D3-2[12]|FR-D6-06|SC-010"` passes. At 1280 and 390, the four pages side by side show the green header with the band on the cream under it, and the menu cards in a row have their photos or placeholders in frames of one size.

### Before any code

- [X] T316 Check the starting point: 001 T306 (the photo or placeholder in `dishCard`) and T309, and 004 T289 to T291 (the photo field) are done, and `npm test` fails only on `FR-D6-07`'s missing review rows. This phase restyles what those tasks build, so it starts after them.

### Tests for iteration 2 (write first, see them fail)

- [X] T317 [P] [D1] In `test/d1-tokens.test.js`: `FR-D1-13` `--band-height` is at least `1.5rem`; `FR-D6-04` and `FR-D6-05` add to `PAIRS` the new `data-model.md` "Contrast pairs" row, `--color-on-primary` on `--color-primary` at 4.5 (text) and at 3 (the focus ring on the header). See the band check fail (`0.75rem` today).
- [X] T318 [D1] In `test/browser/design.test.js`, add a third server to `beforeAll`: at `MOMENT` with `demoSet`, then a JPEG made with `page.evaluate` on a `<canvas>` saved on M1 through `POST /api/staff/menu/M1` with luis's cookie (`staffFetch`), as 004 T284 does. No other server gets a photo, so the other design checks and every screenshot stay as they were (`contracts/browser-checks.md` "design.test.js").
- [X] T319 [D1] Add the D1 checks to `test/browser/design.test.js`, on all four pages at 1280 and 390 with the demo set (`contracts/tokens-and-parts.md` "Header and band", `contracts/layouts.md` "Every page"):
  - `FR-D1-05`: change the existing check. `.brand` is not `--color-highlight`, and a pressed `.filter` has the `--color-highlight` background and `--color-on-highlight` text.
  - `FR-D1-13`: the band's `::before` and `::after` are 24 px tall at 320, 390, 768, 1280 and 1920.
  - `FR-D1-15`: `.site-header`'s computed `background-image` is a gradient in `--color-primary` and its `background-size` leaves the bottom `--band-height` uncovered, so the band sits on the cream.
  - `FR-D1-16`: `.brand` is 32 px, `font-weight` 700 or more, `--color-on-primary`; on `/staff` and `/staff/menu`, `.staff-nav a` is `--color-on-primary`.
  - `FR-D1-17`: from the boxes, at both widths: two `.dish` cards next to each other (across or down) are at least 24 px apart, and so are two board order cards, two menu admin rows or cards, and two cards on the tracking page; at least 32 px lie between the open message and the tools, the tools and the dish grid, the grid and the cart column (1280), the board's filter row and its columns, the menu admin heading row and the list.

  See them fail.
- [X] T320 [D2] Add the part checks to `test/browser/design.test.js` at 1280 and 390:
  - `FR-D2-15`: the pressed filter's fill, text and `check` icon are as in T319, and the `look()` of an unpressed filter differs in background.
  - `FR-D2-20`: a focused `.brand`, staff link and Sign out have `outline-color` `--color-on-primary`; a focused Add and a field have `--color-focus`; the `outline-width`, `outline-style` and `outline-offset` are the same on all of them.
  - `FR-D2-23` (third server): M1's menu card `.dish-photo` and the M1 edit form's `.dish-photo` have the same `aspect-ratio` (4 / 3), background, `border-radius` and `img` `object-fit: cover`; D2's placeholder frame on `/` is the same width and height as M1's.
  - `FR-D2-24`: `.dish-name` is 24 px and 700; `.price-dish` is 20 px, 700 and `--color-highlight`; a cart line `.price` stays 16 px and 400, and `.price-total` is still larger and bolder than it.

  See them fail.
- [X] T321 [D3] Add the card layout checks to `test/browser/design.test.js`, on the third server and on the long-text server, at 1280 and 390:
  - `FR-D3-21` and `SC-010`: every `.dish` has `.dish-photo` as its first child; the frame's top and sides meet the card's inner border edge (within 1 px); every frame on the page has the same width and height, 4:3 within 1 px; the `h2` tops of the cards in one row are equal; the same with `/photos/*` answered `404` by `page.route` (the placeholder takes M1's photo's place).
  - `FR-D3-07`: at 1280 the grid has exactly three columns beside the cart.
  - `FR-D3-22`: no text or control box intersects a `.dish-photo` box.

  See them fail.
- [X] T322 [D6] Add to the forced-colors and motion checks in `test/browser/design.test.js`:
  - `FR-D6-06`: with `forcedColors: 'active'`, `.site-header`'s `background-image` is `none`, and the focused staff link's outline still shows.
  - `FR-D6-01` (third server): with `/photos/*` held by `page.route`, releasing M1's photo starts no animation (`document.getAnimations()` stays empty).

  See the first fail.

### Implementation for iteration 2

- [X] T323 [D1] In `public/css/tokens.css`, change the values only (`contracts/tokens-and-parts.md` "Tokens", research R14): `--text-lg` `1.25rem`, `--text-xl` `1.5rem`, `--text-2xl` `2rem`, `--band-height` `1.5rem`, `--card-min` `16rem`. Add, rename and remove nothing. Makes T317 and T319's FR-D1-13 pass.
- [X] T324 [D1] In `public/css/parts.css`, per `contracts/tokens-and-parts.md` "Header and band" and "Forced colors and reduced motion", using only tokens:
  - `.site-header` gets the one-gradient green fill that leaves the bottom `--band-height` to the cream, and the padding `--space-5` on top and `--band-height` plus `--space-4` at the bottom. The band's `::before` and `::after` stay as they are.
  - `.brand` is `--color-on-primary` (still `--text-2xl` and bold), and `.staff-nav a:not(.btn)` is `--color-on-primary`.
  - `.site-header :focus-visible` sets `outline-color: var(--color-on-primary)` and nothing else.
  - In `@media (forced-colors: active)`, `.site-header` has `background-image: none`.

  Makes T319's FR-D1-15 and -16, T320's FR-D2-20 and T322's FR-D6-06 pass.
- [X] T325 [D2] In `public/css/parts.css`, add the "Dish photo frame" part and `.price-dish` per `contracts/tokens-and-parts.md` "Parts": move the `.dish-photo`, its `img` and `.dish-photo-placeholder` rules from `public/css/menu.css` (001 T306) and the frame rules of the photo field from `public/css/menu-admin.css` (004 T290) into the one part, so both pages use the same rules. If 004 T289's photo in the edit form is not inside a `<div class="dish-photo">`, wrap it in one in `public/js/menu-admin-page.js`. Add `.price-dish { font-size: var(--text-lg); font-weight: 700; }`. Makes T320's FR-D2-23 pass.
- [X] T326 [D3] In `public/js/menu-page.js` and `public/css/menu.css`, per `contracts/layouts.md` "Menu page `/`", using only tokens: in `dishCard`, put everything after the `.dish-photo` frame in `<div class="dish-body">` and give the price `class="price price-dish"`; `article.card.dish` has no padding, `.dish-body` has `--space-4` and the flex column (so Add stays at the bottom), and the frame has only its top corners rounded; `.dish-name` is `--text-xl`; the grid's gap is `--space-5`, the gap between the menu and the cart column `--space-6`, and `#open-status` and `.menu-tools` have `--space-6` under them. Change nothing the page does or says. Makes T320's FR-D2-24, T321 and the menu part of T319's FR-D1-17 pass.
- [X] T327 [P] [D1] In `public/css/staff.css`, `public/css/menu-admin.css` and `public/css/tracking.css`, per `contracts/layouts.md` "Every page", using only tokens: `--space-5` between order cards, menu admin rows and cards, and the tracking page's cards; `--space-6` under the board's filter row and the menu admin heading row. Makes the rest of T319's FR-D1-17 pass.

### Done gate for iteration 2

- [X] T328 Run `npm test` and `npm run test:browser`. Every suite passes, and every page test's `afterAll` finds all its states checked at 1280 and 390 with both sets (340 runs). The only expected failures are the 16 key states' `toHaveScreenshot`, since the header changed them all, and `d6-screenshots`' review rows. `FR-D4-07` must still pass at 390 × 700 with the taller header; if it doesn't, fix the top of the tracking page in `public/css/tracking.css`, not the band's height or the name's size.
- [ ] T329 Review all 170 screenshots in `test/browser/screenshots/<page>/` and `status-labels-grayscale.png` against the visual checklist (no sideways scrolling, no cut-off or overlapping text, shared parts used, contrast passed, and the five labels told apart in grayscale), and fix what fails. The reviewer then updates `Review record.Date` on every review row whose Result is `pass`, and adds the review rows of the 7 new states at both widths that 001 T312 and 004 T294 haven't added yet, with the reviewer's own name in `Review record.Reviewer`. No row whose Result is `approved` is changed. When 001 T312 and 004 T294 are not done yet, this one review covers their screenshots too, and they are ticked with it. Run `npm test` and see `d6-screenshots`' `FR-D6-07` pass with 170 rows.
- [ ] T330 Replace the 16 reference images only under FR-D6-09, in this order:
  1. The reviewer approves the 16 new key screenshots.
  2. Append 16 new `approved` rows to `screenshot-review.md` with the reviewer's own name and each new image's SHA-256 in `Review record.Image`. No existing `approved` row is changed.
  3. Only then run `npx playwright test --update-snapshots` once. When 001 T312 is not done yet, this one run also replaces its menu Open images.
  4. Run `npm run test:browser` and `npm test` again and see `toHaveScreenshot` and `d6-screenshots` pass.
- [ ] T331 [P] Do the keyboard-only pass of quickstart section 5 on the header of all four pages at 1280 and 390 (the light focus ring on the green, never under the cart bar), and on the dish cards (Tab skips photos and placeholders). Write the date and result as one more line in `specs/005-design-system/status.md`, for D1. If T275 is not done yet, do this as part of it.
- [X] T332 Check that FR-D1-15 to FR-D1-17, FR-D2-23, FR-D2-24, FR-D3-21, FR-D3-22 and SC-010 each appear in at least one test name in this feature's own test files (T277's rule), list any gap with `grep`, and add the missing test.
- [X] T335 [D2] FR-D2-23 narrowed (analyze H4): the menu admin edit form shows "No photo" with no frame for a dish with no photo, and the placeholder is on the menu card only. In `test/browser/design.test.js`'s `FR-D2-23` test, on the third server at 1280 and 390, D2's edit form has `.no-photo` with the text "No photo" and no `.dish-photo` or `.dish-photo-placeholder`. No code changes: 004 T289 already draws it this way, so the check passed when first run.

**Checkpoint**: `npm test` passes `d1-tokens` and `d6-screenshots`. `npm run test:browser` passes all 85 states with both sets, and the 16 reference images match their new approved rows. No token was added or renamed, and no class was added (`03-class.mmd` unchanged, research R12).

---

## Dependencies and execution order

### Phases

- **Setup (Phase 1)**: needs 004's Phase 8 done (T221 `longTextSet` above all).
- **Foundational (Phase 2)**: after Setup, and it blocks every story. T230 and T231 run in parallel. T232 needs T231. T233 needs T230 and runs beside T232.
- **D1 (Phase 3)**: after Foundational.
- **D2 (Phase 4)**: after Foundational. Its icon wiring uses T233's files.
- **D3 (Phase 5)**: after Foundational. Its long passes need only 004's `longTextSet`.
- **D4 (Phase 6)**: after Foundational. Its step icons use T233's `check`, `current` and `todo`.
- **D5 (Phase 7)**: after Foundational.
- **D6 (Phase 8)**: after Foundational. T267 needs T259 (D5 creates `d6-screenshots.test.js`).
- **Polish (Phase 9)**: after every story, because each story changes what the screenshots show.
- **Iteration 2 (Phase 10)**: after Phase 9 and after 001 T306, T309 and 004 T289 to T291 (T316). T317 to T322 first and seen failing (T318 before T319 to T322, all in `design.test.js`, in order). Then T323 → T324 → T325 → T326, with T327 beside T326. T328 to T332 last; T330 only after the reviewer's approval.

### Story order

```text
Setup → Foundational → D1 → D2 → D3 → D4 → D5 → D6 → Polish → Iteration 2
```

The stories don't need each other's code, apart from D6's T267 needing D5's T259. But they share `parts.css`, `design.test.js` and the page files, so one person builds them one after another, in priority order. Each one ends at its own checkpoint and is checked on its own with `-g "FR-D<n>-"`.

### Within each story

- The test tasks come first, are run, and fail before the code task that makes them pass.
- Order: SVG files, then `parts.css`, then page CSS, then page modules.
- These files are shared by several stories: `test/d1-tokens.test.js`, `test/d6-screenshots.test.js`, `test/browser/design.test.js`, `public/css/parts.css`, the four page CSS files and the four page modules. Tasks on the same file never run in parallel with each other.

## Parallel examples

### Foundational

```text
T230 test/d1-tokens.test.js (icon check)   T231 test/helpers.js (clock.set)
then: T232 test/browser/design.test.js   beside   T233 public/img/icons/*.svg
```

### D1

```text
T234 test/d1-tokens.test.js   T235 test/browser/design.test.js
T236 public/img/oxcart-band.svg (beside T237 parts.css)
```

### D2

```text
T239 → T240 test/browser/design.test.js (same file, in order)
T241 parts.css   T242 menu-page.js   T243 tracking-page.js   T244 staff-page.js + staff.html   T245 menu-admin-page.js + staff-menu.html
```

### D3

```text
T246 menu-page.test.js   T247 tracking-page.test.js   T248 staff-page.test.js   T249 design.test.js
T250 menu.css   T251 menu-page.js   T252 tracking.css   T253 staff.css   T254 menu-admin.css
```

### D4

```text
T256 parts.css   T257 tracking.css   T258 tracking-page.js (after T255)
```

### D5

```text
T259 test/d6-screenshots.test.js   T260 test/browser/design.test.js
T261 parts.css   T262 menu   T263 tracking   T264 staff   T265 menu admin (each its own CSS + module)
```

### D6

```text
T266 d1-tokens.test.js   T267 d6-screenshots.test.js   T268 design.test.js
T269 tokens.css   T270 parts.css   T271 menu.css
```

### Polish

```text
T275 status.md (keyboard pass)   T275a the four status.md files (VoiceOver pass)   T276 quickstart.md (by hand)
```

### Iteration 2

```text
T317 d1-tokens.test.js   beside   T318 → T319 → T320 → T321 → T322 design.test.js
T323 tokens.css → T324 → T325 parts.css → T326 menu-page.js + menu.css   beside   T327 staff.css, menu-admin.css, tracking.css
```

## Implementation strategy

### MVP first (D1)

1. Phase 1 and Phase 2. Stop and check: 001 to 004 are still green (nothing paints the icons yet), and the 11 icons pass the shapes-only check.
2. D1. Stop and check: `d1-tokens` and `-g "FR-D1-"` pass, and the four pages side by side are plainly one restaurant with the band under the header. This is the MVP: the shared look is real and enforced by tests.

### Then the rest of the P1 stories

3. D2 (the same parts, with their icons), checked with `-g "FR-D2-|SC-008"` and the grayscale image.
4. D3 (desktop first, then phone, with the long-text set on every page), checked with the 312 `checkState` runs and `-g "FR-D3-"`.
5. D4 (the tracking status at a glance), checked at 390 × 700 with `-g "FR-D4-"`.

### Then P2

6. D5 (every state designed), checked with the registry test and `-g "FR-D5-"`.
7. D6 (motion, contrast, forced colors, the review record), checked with `d1-tokens`, `d6-screenshots` and `-g "FR-D6-|SC-005"`.
8. Polish: the new screenshot review, the 16 reference images approved again, and the done gate.

### Then iteration 2

9. The warmer look (Phase 10), after 001's and 004's photo code: tests first, then the token values, the header, the photo frame, the cards and the spaces. One screenshot review and one new approval of the 16 reference images can cover 001 T312 and 004 T294 as well.

## Notes

- No new dependency and no new tool (plan Complexity Tracking). `design.test.js` reads files with `node:fs` and uses only Playwright and axe-core.
- 001 to 004 built most of the CSS from the same contracts, so many D tests pass on their first run. The Tests rule above (take the rule out, see it fail, put it back) keeps constitution I's "a test that never failed proves nothing".
- Three requirements already have their test in an earlier feature: `FR-D2-03`, `-05` and `-06` are checked by `checkState` (001 T019), and `FR-D6-08`, `-10`, `-11` and `SC-009` run in every page test. The long passes in D3 (T246 to T248) add `FR-D6-12` for the three pages that 004 left.
- T234's spacing rule goes further than `data-model.md` "Spacing steps" ("one, or 0"): it also allows `auto` and the two layout tokens that `contracts/layouts.md` puts in spacing (`--band-height`, `--bar-height`). The data model's wording should be brought into line.
- On the long set, an order the menu test places gets #100000 or a higher number, past the spec's longest #99999. That is a harder case than the spec asks for, so it stays.
- The reference images are made on Ian's Mac (`-chromium-darwin.png`). A Linux set for CI is still an open item (research R10).
- No new diagram: the design adds no class (research R12).
- Commit after each task or each red-green pair.
