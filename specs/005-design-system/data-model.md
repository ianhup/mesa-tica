# Data Model: Design

This feature stores nothing in the database. Its "data" is the design values in `tokens.css`, the
two data sets the browser checks run on, the states registry and the screenshot review record.
Token names and values are in [contracts/tokens-and-parts.md](contracts/tokens-and-parts.md).

## Design values (`public/css/tokens.css`)

| Group | Count | Rule |
|---|---|---|
| Colors by role | 23 + 5 status pairs | Page, surface, text, muted, border, primary (+ hover, pressed, on-primary), highlight (+ on-highlight), danger (+ hover), info, success, warning, error, each kind with a pale background, focus, backdrop. Status tokens point at role tokens. |
| Text sizes | 6 | 0.875, 1, 1.25, 1.5, 2 and 2.5rem (14, 16, 20, 24, 32 and 40 px; iteration 2 raised the middle three). Body is 1rem. Nothing under 0.875rem. |
| Line heights | 2 | 1.5 for body, 1.2 for headings. |
| Spacing steps | 8 | 0.25, 0.5, 0.75, 1, 1.5, 2, 3 and 4rem. Every margin, padding, gap and inset uses one, or 0. |
| Radii | 3 | small, medium, pill. |
| Borders and focus | 4 | thin and thick border widths, focus width and focus offset. |
| Layout | 9 | page max, reading max, cart width, panel width, card min (16rem since iteration 2), sign-in width, target min, cart bar height, band height (1.5rem since iteration 2); plus `--size-screen: 100dvh` and `--icon-size: 1.25em`. |
| Motion | 2 | duration 150 ms, easing. |
| Font | 1 | the system font stack. |

The only raw value allowed outside this file is the breakpoint `60em` in `@media` (research R3).

Iteration 2 (2026-12-01) changes values only. No token is added, renamed or removed, so every
count above stays (research R14).

## Contrast pairs

`d1-tokens.test.js` reads the hex values from `tokens.css` and checks each pair. Values in the
right column were computed on 2026-11-29; the test checks the minimum, not the exact value.

| Foreground | Background | Minimum | Computed |
|---|---|---|---|
| text | page, surface, each pale background | 4.5 | 12.9 or more |
| muted | page, surface, each pale background | 4.5 | 6.3 or more |
| on-primary | primary, primary hover, primary pressed | 4.5 | 7.8, 10.0, 12.5 |
| on-primary | danger, danger hover | 4.5 | 7.4, 9.5 |
| highlight | page, surface | 4.5 | 4.9, 5.3 |
| on-highlight | highlight | 4.5 | 5.3 |
| info, success, warning, error | their own pale background | 4.5 | 5.9 to 7.3 |
| info, success, warning, error | page, surface | 4.5 | 6.3 or more |
| border (control borders) | page, surface | 3 | 3.7, 4.0 |
| focus | page, surface, each pale background | 3 | 12.9 or more |
| on-primary (the Mesa Tica name, the staff links and the focus ring on the green header) | primary | 4.5 | 7.8 |
| each icon color (= its kind color) | the background it sits on | 3 | as the kind color rows |

## Demo set

Used for every screenshot and every check (research R8). Server clock `2026-11-30T17:30:00Z`
(Monday 11:30 in Costa Rica), browser clock the same.

- **Menu**: setup's 12 dishes (001 R19). Roles: `plain` M1 Chicken casado, `soldOut` M3 Fish casado, `lowStock` S1 Beef empanada (3 left), `nuts` D1 Horchata, `seasonal` D3 Piña natural.
- **Staff**: setup's luis and elena, with the test passwords from 002 R14.
- **Orders**, placed through `POST /api/orders` in this order and moved with the staff routes:

| Number | Lines | Status | Role |
|---|---|---|---|
| #1 | 1 × M1, 1 × S2, 2 × D2 (₡7,900) | Received | `received` |
| #2 | 1 × M2 | Preparing | `preparing` |
| #3 | 2 × S2 | Ready | `ready` |
| #4 | 1 × D1 | Collected, with the note "My horchata was missing from the bag." | `collected` |
| #5 | 1 × M1 | Cancelled, reason "We ran out of rice today. Sorry!" | `cancelled` |

- **Cart** (localStorage, when a state needs one): 1 × M1, 1 × S2, 2 × D2, total ₡7,900.
- **Photos**: none, so every menu card shows the placeholder. The states that need a photo (menu
  Dish with photo, menu admin Photo and the photo states after it) save one on a server of their
  own (001 T300, 004 T283 and T284), and so does `design.test.js` for FR-D2-23 and FR-D3-21.

## Long-text set

Same clocks. Built after setup through the real routes (research R11).

- **Dishes** added through `POST /api/staff/menu`:

| Role | Name | Description | Ingredients | Price | Stock | End date | Tags and warning |
|---|---|---|---|---|---|---|---|
| `plain` | 60 characters, several words | 300 characters with one 40-character word | ten, each 40 characters | ₡999,999 | 999 | none | vegan, vegetarian, gluten free, spicy, Contains nuts |
| `lowStock` | 60 characters, one word with no spaces | 300 characters | one of 40 characters | ₡999,999 | 3 | none | all five tags |
| `soldOut` | 60 characters, several words | 300 characters | one of 40 characters | ₡999,999 | 0 (added with stock 0, 004 contract) | none | vegan, vegetarian, gluten free, spicy, Contains nuts |
| `nuts` | same dish as `plain` | | | | | | |
| `seasonal` | 60 characters, several words | 300 characters | one of 40 characters | ₡999,999 | 999 | `2026-11-30`, the clocks' day, so it still shows | none |
| 7 more | 60 characters each | 300 characters | one of 40 characters | ₡999,999 | 999 | none | none |

Every long-text dish has at least one ingredient (004 FR-M4-06 refuses an add without one). The 11
names are all different, even with case, accents and outer spaces ignored (004 FR-M4-05), so each
60-character name ends in its own two-digit number.

- **Orders**: the next order number is set to 99945 in the temporary database, then 55 orders are placed: 50 Received with 1 × a seed dish each, and #99995 to #99999 with 99 × `plain` (₡98,999,901 each) moved to Preparing, Ready, Collected (with a 200-character note), Cancelled (with a 200-character reason that has a 60-character word in it), and Ready. #99999 is the `ready` role.
- **Cart**: 99 × `plain`, total ₡98,999,901. `design.test.js` also builds a cart with 20 lines for FR-D3-08.
- **Menu admin form**: the edit form is opened on `plain`, so every field holds its longest value.

## States registry (`test/browser/states.js`)

A plain ES module that `node --test` and Playwright both import.

```text
{ page: 'menu' | 'tracking' | 'staff' | 'menu-admin', state: '<name from the spec table>', key: boolean }
```

85 entries in the order of the spec's Screen States tables: menu 21, tracking 16, staff 21, menu
admin 27. Iteration 2 added menu Dish with photo and Dish without photo (after Contains nuts) and
Refused: too many orders (after Refused: closed), and menu admin Photo, Preparing photo, Photo not
saved yet and Photo refused (after History), in the order of the 001 and 004 tables. `key` is true for the 8 states with reference images: menu Open; tracking Received,
Ready and Cancelled; staff Board, Ready and Cancelled; menu admin List.

## Screenshot

One file per state and width with the demo set, `test/browser/screenshots/<page>/<state>-<width>.png`,
taken full page with animations off and the tracking link masked where it shows. The key states
also have a committed reference image next to their test file, named
`<state>-<width>-chromium-darwin.png`.

## Review record (`specs/005-design-system/screenshot-review.md`)

A Markdown table the reviewer fills in during implementation, one row per state and width (170
rows), plus one row for each approved reference image change. A row whose Result is `approved` is
never changed: a new approval is a new row.

| Column | Values |
|---|---|
| Page, State, Width | as in the registry; width `1280` or `390` |
| Date | `YYYY-MM-DD` |
| Reviewer | `Ian` |
| Scroll, Text, Parts, Contrast | `pass` or `fail` (the four checklist items) |
| Result | `pass`, `fail`, or `approved` for a reference image change |
| Image | `approved` rows only: the SHA-256 of the reference image file the row approves, as 64 hex characters. A reference image whose hash matches no `approved` row for its page, state and width fails `d6-screenshots`, so an image replaced without approval is caught. |
