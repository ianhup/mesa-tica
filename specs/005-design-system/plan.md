# Implementation Plan: Design

**Branch**: `03-plan-design` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-design-system/spec.md`

## Summary

One look for the four pages that 001 to 004 plan: `/`, `/track/{token}`, `/staff` and
`/staff/menu`. This feature takes over `public/css/tokens.css` and `public/css/parts.css`, which
001 started. `tokens.css` holds every color, text size, spacing step, radius, border, motion time
and layout width as a CSS custom property. `parts.css` holds the shared parts (buttons, fields,
card, messages, status labels, steps, dish labels, tags, the "Contains nuts" warning, the confirm
dialog, the panel, the blocks, the freshness line and the badge). Each page's own CSS lays it out
at 1280 px first and then below one breakpoint, `(width < 60em)`, for the phone. A `node --test`
check fails on any raw color, length or font outside `tokens.css`. Icons and the painted oxcart
band are our own SVG files with no color in them: CSS paints them with the tokens through
`mask-image`, so they follow the shared colors and the forced colors mode. The band is one file,
`public/img/oxcart-band.svg`, drawn under the Mesa Tica header by two pseudo-elements, so it is
never in the page's markup or read by a screen reader.

The browser checks run through one helper, `checkState`, that each page's Playwright test calls
for every Screen State at 390 and 1280 px, with the demo data and again with the long-text set.
It runs axe-core, checks for sideways scrolling at 320 to 1920 px, cut-off and overlapping text,
target size, focus hidden behind fixed bars, 200% text and requests to other sites. With the demo
data it saves a review screenshot, and for the 8 key states it compares the reference image with
`toHaveScreenshot`. The server clock and the browser clock are both frozen at the same moment.

The design adds no class and no method, so `03-class.mmd` is unchanged (research R12).

**Iteration 2 (2026-12-01)** makes the look warmer without new tokens (research R14). The
Mesa Tica header is filled with deep green above a band twice as tall (24 px), on the cream, with
the name at 32 px in light text and a light focus ring on the green. Every menu dish card starts
with the shared photo frame (`.dish-photo`, 4:3, the card's full width), holding the photo or the
placeholder that 001 adds, so every card in a row has the same frame and the names line up. Dish
names are 24 px bold and card prices 20 px bold. Cards are 24 px apart and sections 32 px. The
values that change are `--text-lg`, `--text-xl`, `--text-2xl`, `--band-height` and `--card-min`.
The Screen States tables gain the 7 states of 001's and 004's iteration 2 (85 states). Every
screenshot and all 16 reference images change, so the whole set is reviewed again and the
reference images are replaced only after a new approval (FR-D6-09). This comes after 001's and
004's photo code (001 T306, 004 T289 to T291), since it restyles what they build.

## Technical Context

**Language/Version**: CSS, HTML and SVG served as static files by the 001 server; JavaScript (ES modules) on Node 24 for the tests. No build step.

**Primary Dependencies**: None at runtime. Development only, as approved in 001: `@playwright/test` and `axe-core`. No new tool.

**Storage**: None. The design values are in `public/css/tokens.css`. The screenshot review record is `specs/005-design-system/screenshot-review.md`.

**Testing**: `node --test` for the token and file checks and the review record (`test/d1-tokens.test.js`, `test/d6-screenshots.test.js`). `playwright test` for `test/browser/`, where the four page tests call the shared `test/browser/checks.js` and `test/browser/design.test.js` checks what is shared across pages ([contracts/browser-checks.md](contracts/browser-checks.md)).

**Target Platform**: Current Chrome, Safari and Firefox on phones, tablets and computers. The automated checks run in Chromium only.

**Project Type**: The same web service. No page, route or module is added; four page CSS files and two shared CSS files are designed, plus 12 SVG files.

**Performance Goals**: No new goal. The CSS and SVG files are small static files that 001's SC-001 load test already fetches with each page.

**Constraints**: no raw color, length or font outside `tokens.css`; at most 6 text sizes and 8 spacing steps; body text 16 px and nothing below 14 px; system fonts only and no font file; nothing from other sites (CSP `default-src 'self'`, which also blocks inline `style` attributes and `<style>` blocks); no motion over 200 ms, none looping, none under reduced motion; 44 × 44 px targets at 390 px; no sideways scrolling from 320 to 1920 px.

**Scale/Scope**: 4 pages, 85 Screen States, 2 widths, 2 data sets: 340 checked states, 170 review screenshots and 16 reference images.

No item is NEEDS CLARIFICATION. The choices left open are settled in [research.md](research.md).

## Constitution Check

*GATE: must pass before Phase 0 research, and is checked again after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| I. Tests first | Every FR and SC has a test named with its ID, written first and seen failing. The screenshot review has a written checklist and a recorded result. | Pass | Pass. Every ID is mapped in Test Plan below. The review record has one row per state and width, and `d6-screenshots.test.js` fails while a row is missing or failed (R10). The spec has no usability target. |
| II. Everyone can use it | WCAG 2.2 AA in every state, contrast, keyboard focus always visible and never covered, color never alone, reduced motion. | Pass | Pass. axe-core on all 85 states at both widths with both data sets; non-text contrast (borders, icons, focus ring), which axe does not check, is computed from the tokens (R2). Every status, tag, warning and message has a word, an icon and a border. Reduced motion stops all motion through one rule that reacts live (R7). Focus is checked against every fixed bar (R9). On the green header the ring is light, 7.8:1 (R14). |
| III. Customer privacy | Nothing from other sites on any page. | Pass | Pass. Fonts are system fonts, icons and the band are our own SVG files, and every checked state fails on a request to another origin or for a font file. Screenshots mask the tracking link, so no token is kept in an image (R8). |
| IV. Simple stack | Zero runtime dependencies, no new dev tools. | Pass | Pass. Plain CSS and SVG files. No JavaScript module is added: the confirm dialog is a native `<dialog>` with `<form method="dialog">` (R6), and the busy button keeps its size with CSS only (R5). The tests use 001's Playwright and axe-core. |
| V. A good look, desktop first | Shared custom properties, desktop first, every Screen State designed, screenshots at both widths. | Pass | Pass. This feature is principle V. Desktop is the base CSS and the phone is the one media query (R3). All 85 states are designed in [contracts/layouts.md](contracts/layouts.md) from the parts in [contracts/tokens-and-parts.md](contracts/tokens-and-parts.md). |

There are no violations, and nothing goes in Complexity Tracking.

## Class to module map

The design adds no class and no method to `docs/project2/diagrams/03-class.mmd` (research R12).
It works through the page classes the other plans already map, which keep their own modules:

| Class | Module | What this feature gives it |
|---|---|---|
| `MenuPage` | `public/index.html`, `public/css/menu.css` | The 1280 grid with the cart column and the 390 cart bar and full-screen cart ([contracts/layouts.md](contracts/layouts.md#menu-page-)) |
| `TrackingPage` | `public/track.html`, `public/css/tracking.css` | The one column with the status area, the steps and the Ready and Cancelled looks |
| `StaffPage` | `public/staff.html`, `public/css/staff.css` | The staff header, the three columns, the order panel and the shared confirm dialog |
| `MenuAdminPage` | `public/staff-menu.html`, `public/css/menu-admin.css` | Rows at 1280 and cards at 390, the form and history panels |

Every page links `tokens.css`, then `parts.css`, then its own CSS. The pages build the parts as
plain elements with the classes and attributes in the parts contract, for example
`<span class="status" data-status="Ready">Ready</span>`, so no shared JavaScript is needed.

## Project Structure

### Documentation (this feature)

```text
specs/005-design-system/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R14 (R14: iteration 2)
├── data-model.md        # Phase 1: design values, data sets, states registry, review record
├── quickstart.md        # Phase 1: run and check end to end
├── contracts/
│   ├── tokens-and-parts.md  # every token name and value, every shared part's markup and looks
│   ├── layouts.md           # each page at 1280 and below 60em, every Screen State
│   └── browser-checks.md    # checkState, the data sets, the screenshots and reference images
├── screenshot-review.md # written during implementation: one row per state and width, 170 rows (R10)
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

Only the files this feature adds or changes. Everything else is 001's to 004's layout.

```text
playwright.config.js      # + expect.toHaveScreenshot { maxDiffPixelRatio 0.01, animations 'disabled' } (001 R13 values kept)
public/
├── index.html, track.html, staff.html, staff-menu.html   # the shared header; link tokens, parts, page CSS
├── css/
│   ├── tokens.css        # owned here: every design value (contracts/tokens-and-parts.md)
│   ├── parts.css         # owned here: every shared part, focus ring, reduced motion, forced colors; iteration 2: the green header and the photo frame
│   ├── menu.css          # layout: grid + cart column, then cart bar and full-screen cart; iteration 2: full-bleed photo frame, wider gaps
│   ├── tracking.css      # layout: one column, status area, steps
│   ├── staff.css         # layout: staff header, columns, panel, then stacked columns
│   └── menu-admin.css    # layout: rows, panels, then cards and full screen
└── img/
    ├── oxcart-band.svg   # new: the painted band, green shapes on the top half, terracotta on the bottom half, no colors
    └── icons/            # new: 11 one-shape icons, no colors (contracts/tokens-and-parts.md#icons)
test/
├── helpers.js            # + clock.set(iso) next to 002's clock.advance(ms)
├── d1-tokens.test.js     # new: raw values, token counts, fonts, SVG files, contrast pairs
├── d6-screenshots.test.js  # new: the states registry against the spec, the review record
└── browser/
    ├── checks.js         # new: checkState and the request guard
    ├── data-sets.js      # new: demoSet and longTextSet, with the roles each state uses
    ├── states.js         # new: the 85 Screen States, pure, also read by node --test
    ├── design.test.js    # new: what is shared across pages
    ├── menu-page.test.js, tracking-page.test.js, staff-page.test.js, menu-admin-page.test.js
    │                     # each loops over its states × [1280, 390] × [demo, long] and calls checkState
    └── staff-page.test.js-snapshots/  # new: Board, Ready, Cancelled at 1280 and 390
```

**Structure Decision**: The same single project as 001. The design is files the server already
serves from `public/`. The browser checks stay in each page's own test file, as 001 to 004 plan,
and only the shared helper, data sets and registry are new, so a page's states and its checks
sit together.

### Changes to the earlier plans

This spec changed these in the earlier plan files, on 2026-11-29, so they say the same as this plan:

- **001 R12**: `tokens.css` and `parts.css` follow [contracts/tokens-and-parts.md](contracts/tokens-and-parts.md), the focus ring is 3 px, and the raw-value test is `test/d1-tokens.test.js`, with `60em` as its one allowed exception.
- **002 R13**: Mark collected opens the shared confirm dialog on top of the order dialog, in place of swapping the order dialog's controls (005 FR-D2-17). The cancel reason stays a step inside the order dialog, since it is a form and not a question.
- **002 plan**: the staff test keeps reference images for Board, Ready and Cancelled at both widths (005 FR-D6-08), in `staff-page.test.js-snapshots/`.
- **003 R10**: the stale warning sits above the status, not under it (005 FR-D4-08).
- **All four browser tests** (plans and quickstarts): their states come from `test/browser/states.js`, and each state runs through `checkState` with both data sets (R9, R11).

## Test Plan (requirement → test file)

Each test name starts with its ID, for example
`FR-D3-02 no sideways scroll on Menu changed at 320 px with the long-text set`.

| File | Covers |
|---|---|
| `d1-tokens.test.js` | FR-D1-01 (one `:root` block in `tokens.css`, every page links it first), -02 (no hex, `rgb`, `hsl` or named color, no length with a unit, no `font-family` outside `tokens.css`, in every CSS file, HTML file and SVG file in `public/`; the one allowed raw value is `60em` in `@media`), -07 (no `@font-face`, no font file in `public/`), -08 (no `http:`, `https:` or `//` URL in `public/`), -09 (6 text sizes, body `1rem`, none under `0.875rem`), -10 (8 spacing steps, and every `margin`, `padding`, `gap` and `inset` uses one), -13 (the band file has shapes in both halves of its viewBox and no `fill`, `stroke` or `style`; `--band-height` at least 1.5rem), FR-D6-02 (every duration token ≤ 200 ms; no `infinite` or `alternate` in any CSS), -04 and -05 (each text and non-text pair in [data-model.md](data-model.md#contrast-pairs) computed from `tokens.css`), SC-001 |
| `d6-screenshots.test.js` | FR-D5-01 (the 85 rows of `states.js` match the Screen States tables in `spec.md`), FR-D6-07 and SC-007 (`screenshot-review.md` has one row per state and width, all four checklist items pass, with a date and reviewer), -09 (`playwright.config.js` has `updateSnapshots: 'none'`, and each reference image has an "approved" row in the review record) |
| `browser/menu-page.test.js`, `tracking-page.test.js`, `staff-page.test.js`, `menu-admin-page.test.js` | Through `checkState` for every state × 1280 and 390 × demo and long: FR-D1-08 (no request to another origin, no font), FR-D2-03 (at most one primary button per area), -05 (every off control points to its written reason), -06 (no `placeholder`, every field has a visible label), FR-D3-02 (no sideways scroll at 320, 390, 768, 1280, 1920), -03, -04, -05 (text at 200%), -11 (end of page and focused control not covered), FR-D5-01, -02 (check 13 in [contracts/browser-checks.md](contracts/browser-checks.md): `main` not empty, and every message and block has its kind, its text and its shared look), FR-D6-08 and SC-009 (the 8 key states with `toHaveScreenshot`), -10, -11, -12, SC-002, SC-003, SC-004, SC-006 |
| `browser/design.test.js` | FR-D1-03, -04, -05 (no terracotta on the name; the picked filter filled), -06 (no terracotta on any error part), -11, -12, -13 and -14 (the band under the header, 24 px tall, full width at 320 to 1920, no text over it, not in the accessibility tree, no animation), -15 (green fill above the band, cream behind it), -16 (the name 32 px, bold, light), -17 (24 px between cards, 32 px between sections, measured from the boxes); FR-D2-01 and SC-008 (each part's computed look compared across the pages it shows on), -02, -04 (focus, hover, pressed, off, busy; busy keeps its width), -07, -08, -09, -10, -11, -12 (each status icon file differs, grayscale screenshot of the five labels), -13 to -16, -17 and -18 (the three questions; Escape picks the safe choice and sends nothing; focus returns), -19, -20 (light ring on the green header), -21, -22, -23 (the photo frame's `look()` on the menu card and in the menu admin photo field), -24 (name 24 px bold, card price 20 px bold, line prices unchanged); FR-D3-01, -06 (1920 px: content 1280 wide, centred), -07, -08 (20 lines), -09, -10, -20 (`inert` behind the modal cart), -12 to -19, -15 (50 orders in one column), -21 (every frame first in its card, full width, 4:3, one size; names in a row at one height), -22 (no text or control box over a frame); SC-010; FR-D4-01 to -09 (at 390 × 700 for every status); FR-D5-03 to -10; FR-D6-01, -02 (every running animation ≤ 200 ms, iteration count 1), -03 (reduced motion from the start and switched on with the page open), -05, -06 (forced colors: labels, tags, warning, messages and focus ring keep a border, icon or outline; the header has no background image); SC-005 |

## Complexity Tracking

Nothing to justify. This feature adds no dependencies and no development tools. It uses 001's
`@playwright/test` and `axe-core`, which are already approved.
