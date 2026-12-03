# Research: Design

Phase 0 decisions for [plan.md](plan.md). Each one builds on the 001 to 004 plans, which stay as
they are except for the changes listed in the plan.

## R1. The design values file

- **Decision**: `public/css/tokens.css` is one `:root` block of CSS custom properties, grouped as colors by role, text, spacing, shape, layout and motion. Lengths are in `rem` (`em` for icon size, so an icon follows its text), so the whole page grows with the device's text size. Pages and parts use only `var(--…)`. The full list is in [contracts/tokens-and-parts.md](contracts/tokens-and-parts.md#tokens). The look is light only (spec Assumptions).
- **Rationale**: Custom properties are what the constitution names, need no build step and can be read back by a test. One block in one file makes FR-D1-01 a file check.
- **Alternatives considered**: a `tokens.json` turned into CSS by a script (a build step); one token file per page (they drift apart); `px` lengths (they don't grow with the device's text size, which hurts FR-D3-05).

## R2. Colors and contrast

- **Decision**: Keep the spec's starting values. Add four pale backgrounds for the message kinds and the status labels: info `#E9EEF3`, success `#E4EFE6`, warning `#FAEBCB`, error `#F8E4E1`. Success and Ready use the deep green. The status colors are the role colors: Received info, Preparing warning, Ready success, Collected muted, Cancelled error. Buttons: danger is the error red with light text (7.4:1). The focus ring is the text color, 3 px, 2 px away from the control, so it always sits on a light background (14.4:1 on cream). A picked tag filter is a terracotta fill with light text (5.3:1) and a check icon.
- **Checked values** (computed with the WCAG formula on 2026-11-29): text on cream 14.4, muted on cream 7.0, light on green 7.8, terracotta on cream 4.9, border on cream 3.7, each kind color on its own pale background 5.9 to 7.3, text on every pale background 12.9 or more. The full list is in [data-model.md](data-model.md#contrast-pairs).
- **Rationale**: axe-core checks text contrast in the rendered page but not the contrast of borders, icons and the focus ring (WCAG 1.4.11). Those pairs are computed from `tokens.css` by `d1-tokens.test.js`, so a later color change can't break them quietly.
- **Alternatives considered**: a pale terracotta background for picked filters and highlights (terracotta on it was 4.3:1, below 4.5); a terracotta focus ring (it would not stand out on the terracotta badge and picked filters, and FR-D1-05 keeps terracotta for highlights); a dark green Ready block with light text (the focus ring would then need a second color).

## R3. Desktop first and one breakpoint

- **Decision**: Each page's CSS is written for 1280 px first, without a media query. The phone layout is one block per file under `@media (width < 60em)`. Above 1280 the content stays 80rem wide and centred (FR-D3-06). Between the two (a tablet) the phone layout is used, with the dish grid filling the width through `repeat(auto-fill, minmax(var(--card-min), 1fr))`.
- **Rationale**: Desktop first is constitution V. One breakpoint means two layouts to design and check, as the spec asks. `em` in a media query follows the device's text size, so a phone user with large text, or a desktop user at 200%, gets the one-column layout before anything gets cramped. Media queries can't use custom properties, so `60em` is the one raw value the raw-value test allows.
- **Alternatives considered**: phone-first CSS (against constitution V's order); a `px` breakpoint (ignores the user's text size); container queries (a second way to switch layouts for no need here).

## R4. Icons and the oxcart band

- **Decision**: Icons and the band are our own SVG files with shapes only: no `fill`, `stroke`, `style` or color. CSS shows them with `mask-image` on a pseudo-element whose `background-color` is a token, so they take the shared colors. There are 11 icon files in `public/img/icons/` and one band file, `public/img/oxcart-band.svg`, whose viewBox has the green shapes in its top half and the terracotta shapes in its bottom half. The header's `::before` paints the top half in green and its `::after` paints the bottom half in terracotta, with the same file, `mask-size: auto 200%` and `mask-repeat: repeat-x`, inside the header's bottom padding. In forced colors mode the icons use `forced-color-adjust: none` with `background-color: CanvasText`, so they stay visible. The band is allowed to disappear there, since it is decoration.
- **Rationale**: Pseudo-elements with `content: ""` are not in the accessibility tree, so the band is skipped by screen readers with no markup (FR-D1-14), and it can never sit behind text because it is in the header's padding. With no colors in the files, the raw-value test holds everywhere, and a token change recolors the icons and the band. One band file for both colors is what Ian asked for.
- **Alternatives considered**: inline `<svg><use href="/img/icons.svg#…">` (works, but every label then needs SVG markup built by each page); SVG fragment views in one sprite (`icons.svg#ready` in a CSS `url()` has a history of Safari gaps); an SVG with its own `<style>` (our CSP `default-src 'self'` is sent on every response, the SVG too, and blocks it); colors written in the SVG (they would be raw colors outside `tokens.css`).

## R5. A busy button keeps its size

- **Decision**: A button that can be busy holds both texts: `<button class="btn" …><span class="idle">Save</span><span class="busy">Saving…</span></button>`. The button is an `inline-grid`, both spans sit in the same cell, and the one not in use has `visibility: hidden`, so the button is always as wide as the longer text. The page sets `data-busy` and `disabled` while the request runs. A hidden span is not part of the accessible name.
- **Rationale**: FR-D2-04 asks the busy button to keep its size. This does it in CSS, with no measured `px` width from JavaScript, which the raw-value rule would not see.
- **Alternatives considered**: setting `style.minWidth` from JavaScript (a raw length outside the tokens); a fixed button width (breaks with long labels and large text).

## R6. The confirm dialog

- **Decision**: One part, `dialog.confirm`, for "Mark #{number} collected?", "Remove Contains nuts from {dish}?" and "Remove vegan as well?". It holds a `<form method="dialog">` with the question as `<h2>`, the safe button first with `value="safe"` and `autofocus`, and the action button with `value="confirm"`. The page calls `showModal()`, and on `close` acts only when `returnValue === 'confirm'`. Escape fires the native `cancel`, which closes with an empty `returnValue`, so it is the safe choice and sends nothing. On `close` the page moves focus back to the control that opened it. On the staff page it opens on top of the order dialog. At 390 px the buttons stack, safe one first.
- **Rationale**: The native modal dialog moves focus in and keeps it in (FR-D2-18) with no trap code, and stacking two modal dialogs is native. Focus return is written out because browsers have differed on it.
- **Alternatives considered**: swapping the order dialog's controls, which 002 R13 first planned and now replaces with this dialog (it isn't the same part as menu admin's question, which FR-D2-17 needs); a shared `confirm.js` module (the native form already does the work; each page needs only its `close` handler).

## R7. Motion

- **Decision**: Motion is used only for the five things in FR-D6-01: the phone cart and the panels open and close (fade and a short slide, through `@starting-style` and `transition` on `dialog[open]`), a message appears (fade in once), a status label changes (fade in once, only when the status really changes: the page re-renders on every 2-second check, so it compares the new status with the one on screen and puts in a new label, with the fade, only when they differ; a check with the same status keeps the label and starts no animation), and a button press (`:active` scale to 0.98). Every one uses `--motion-duration` (150 ms) and `--motion-ease`, runs once and never loops. `parts.css` ends with `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation: none !important; transition: none !important; } }`. The loading block has no spinner.
- **Rationale**: Media queries react while the page is open, so turning on reduced motion stops motion from the next change with no reload (FR-D6-03). A spinner loops, which FR-D6-02 forbids. `@starting-style` is ignored by older browsers, which then just show the dialog at once.
- **Alternatives considered**: JavaScript animation (more code, and it would need its own reduced-motion check); a spinner or skeleton shimmer (loops).

## R8. Fixed clock and demo data

- **Decision**: Browser tests start the server with 002's movable test clock and never advance it during a state, so every time the server writes or shows stays the same. `clock.set(iso)` is added next to `clock.advance(ms)` in `test/helpers.js`, for the closed menu. The browser gets the same moment with `page.clock.setFixedTime(…)`, which freezes `Date` but lets the 2-second checks run. The moment is `2026-11-30T17:30:00Z` (Monday 11:30 in Costa Rica, open), and the closed states use `2026-12-01T03:30:00Z` (Monday 21:30, opens tomorrow at 10:00). The demo data is setup's menu (001 R19) plus five orders, one per status, and one problem note, placed in a fixed order through the real API ([data-model.md](data-model.md#demo-set)). The tracking token is random, so the screenshots of Confirmed, Last order kept and Copy failed mask the link with Playwright's `mask` option. The token always has 22 characters, so the masked box is always the same size.
- **Rationale**: FR-D6-11 needs the same picture for the same state. Placing orders through the API tests the real flow and needs no SQL that knows 001's tables. A fixed token would need test-only code in the token path, which constitution III protects.
- **Alternatives considered**: a seeded token in test mode (test-only code next to the privacy rule); writing order rows straight into the database (couples the tests to the table layout); a clock that keeps running (the minute in "Preparing since 11:30" could change between two runs).

## R9. One check for every state

- **Decision**: Each page's browser test lists its states from `test/browser/states.js`, sets each one up at 1280 and at 390, with the demo set and the long-text set, and then calls `checkState(page, info)` from `test/browser/checks.js`. It checks, in order: axe-core with the WCAG 2.2 A and AA tags; no sideways scroll, then the same at 1920 (from 1280) or at 320 and 768 (from 390) by resizing the page in place; no cut-off text (no element with `overflow` hidden or clipped whose content is bigger than its box, and no `text-overflow` or `line-clamp` anywhere); no overlap between any two text or control boxes that are not inside one another; at 390, every control's target at least 44 × 44 (a checkbox or radio counts its `<label>`; a link inside a `<p>` is skipped); every control reached with Tab is not covered by a fixed or sticky element, and the end of the page is not covered by the cart bar; at most one primary button in each area; no `placeholder`; every off control has `aria-describedby` pointing at visible text; with the text doubled through the Chrome DevTools Protocol `Page.setFontSizes`, no sideways scroll and no cut-off text. A request guard, attached when the page opens, fails the state on any request to another origin or for a font. With the demo set it saves a review screenshot, and for the 8 key states it calls `toHaveScreenshot`. The full contract is in [contracts/browser-checks.md](contracts/browser-checks.md).
- **Rationale**: One helper makes the 78 states get the same checks, while each page's test keeps the knowledge of how to reach its states. Resizing in place checks the in-between widths without setting each state up five times. `Page.setFontSizes` changes the browser's default text size, the same thing a user's setting does, so `rem` sizes and the `em` breakpoint both react, which a `font-size` style on `<html>` would not do for the breakpoint.
- **Alternatives considered**: one big design test that reaches every state of every page (it would copy each page test's setup); browser zoom for 200% (in a test that is the same as a narrower viewport, which the 320 and 768 checks already cover); axe's own `target-size` rule (it checks 24 px, not the spec's 44).

## R10. Screenshots, review and reference images

- **Decision**: With the demo set, `checkState` writes `test/browser/screenshots/<page>/<state>-<width>.png` (full page, git-ignored). Ian reviews each one and writes a row in `specs/005-design-system/screenshot-review.md`: page, state, width, date, reviewer, the four checklist items (no sideways scroll, no cut-off or overlapping text, shared parts used, contrast passed) and the result. `d6-screenshots.test.js` fails while any of the 156 rows is missing or has a failed item. The 8 key states use `toHaveScreenshot` with the 001 settings (`maxDiffPixelRatio: 0.01`, `animations: 'disabled'`, `updateSnapshots: 'none'`). A reference image is replaced only with `npx playwright test --update-snapshots` after Ian approves the new screenshot, and that approval is a row in the same record.
- **Rationale**: The record is plain text in the repo, so the done gate can be checked by a test. The reference images carry Playwright's platform suffix (`-chromium-darwin.png`) because system fonts differ by system; they are made on Ian's Mac.
- **Open item for Ian**: the reference images only compare on macOS. Running them on Linux later (for example in CI) needs a second approved set.
- **Alternatives considered**: comparing all 156 screenshots (the clarification of 2026-11-29 chose 16); a JSON review file (harder for Ian to fill by hand).

## R11. The long-text set

- **Decision**: A second database for the same tests, filled through the real API after setup: 11 dishes added through `POST /api/staff/menu` (60-character names, one of them a single word with no spaces; 300-character descriptions with a 40-character unbroken word; prices of ₡999,999), orders numbered #99945 to #99999 after the next order number is set in the temporary database, a cancel reason and a note of 200 characters, and a cart of 99 × ₡999,999 = ₡98,999,901. The full list is in [data-model.md](data-model.md#long-text-set). Each state's setup reaches dishes and orders by role (`soldOut`, `lowStock`, `nuts`, `ready`…), so the same setup runs on both sets.
- **Rationale**: The spec's edge case first asked for "every tag plus Contains nuts" and "Sold out and Only {n} left on one card", but 001 FR-A4-09 refuses nut free with Contains nuts, and a dish can't be sold out and low at once. So the long-text set has one dish with four tags, Contains nuts and Sold out, and one with all five tags and "Only 3 left". The spec's D3 scenario 5 and its "Many labels on one dish" edge case were changed on 2026-11-29 to name these two dishes. Setting only the next order number is the one direct database write, because no route sets it.
- **Alternatives considered**: a second setup script (setup never overwrites, by 001's rule); writing every row by SQL (skips the checks the real routes make).

## R12. Class diagram

The design adds no class and no method. Tokens, parts, icons and the band are CSS and SVG files,
the confirm dialog is native HTML (R6), and the test helpers are not part of the app. The four
page classes already in `docs/project2/diagrams/03-class.mmd` use them. So the diagram and its
README are unchanged, and no diagram file is made. It was rendered again with
`npx @mermaid-js/mermaid-cli@12.2.0` on 2026-11-29, looked at, and checked with the
segment-pair script on its SVG: 20 lines and no crossings.

## R13. Fonts and text

- **Decision**: `--font-body: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Six sizes: 14, 16, 18, 22, 28 and 40 px, written in `rem`. Body text is 16 px with line height 1.5; headings use 1.2. Prices and totals use `font-variant-numeric: tabular-nums`, so the numbers line up and don't jump while a total changes. Reading text is kept within `--read-max` (40rem).
- **Rationale**: System fonts download nothing (FR-D1-07). Layouts use wrapping and `minmax`, never a width taken from one font, so a fallback font still fits.
- **Alternatives considered**: a self-hosted font (allowed by constitution V, but it is a download the spec rules out).
