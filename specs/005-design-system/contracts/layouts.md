# Contract: Page Layouts

Each page at 1280 px (the base CSS) and under `60em` (the phone CSS, checked at 390 px). Which
parts each Screen State uses is in the spec's Screen States tables; this file says where they go.
Parts are in [tokens-and-parts.md](tokens-and-parts.md).

## Every page

- The shared header across the full window width, filled with deep green above the band, with the band (24 px) on the cream along its bottom edge. Under it, the content in a `--page-max` column, centred, with `--space-5` side gutters (`--space-4` under 60em). Above 1280 px only the margins grow.
- A message that appears without a page load goes at the top of the area of its action (the cart, the order panel, the form, the status area), never at the top of the page, unless the spec says top of the content (closed, stale). It pushes the area's content down by its own height only.
- Loading, empty and error blocks take the place of the content that is coming, at the same width.
- Space (FR-D1-17): `--space-5` between cards or rows next to each other, `--space-6` between sections (the open or closed message, the tools, the dish grid and the cart column; the board's filter row and its columns; the menu admin heading row and the list; the tracking page's cards), at both widths.
- A stale warning goes at the top of the content, above the freshness line, and the data under it keeps full contrast.

## Menu page `/`

**1280.** Header with Mesa Tica. The open or closed message across the top of the content. Then
two columns: the main column (search field, tag filters in a wrapping row, the "Last order kept"
card when there is one, the dish grid `repeat(auto-fill, minmax(var(--card-min), 1fr))` with a `--space-5` gap, three
cards across at 1280), and the cart column `--cart-width` on the right, `--space-6` from the main column. The cart is `position:
sticky` at the top of the window, at most `--size-screen` tall minus the header and a spacing step;
its heading is at the top, its lines scroll inside it, and the total, the off reason and Place
order stay at its bottom (FR-D3-08). The dish card: the photo frame across the top at the card's full width (the photo, or the
placeholder), then in `.dish-body`: name (`--text-xl`, bold), price (`price-dish`, `--text-lg`,
bold), description, tags, then the warning and dish labels, then Add at the bottom of the card. All
cards in a row are as tall as the tallest and their frames are the same size, so the names start
at the same height and the Add buttons of a row line up (FR-D3-21). A dish card has no quantity field; only the cart lines have one.

**Under 60em.** One column: the message, search, filters, dish cards one per row (two at tablet
width through the same grid). The cart bar is fixed to the bottom: "{n} items · {total}" (the count
is in units, so 1 × M2 and 1 × S3 shows "2 items · ₡6,500") and View cart,
or "Your cart is empty", `--bar-height` tall, with a thick top border. The page keeps
`--bar-height` free at its end and sets `scroll-padding-bottom`, so the last Add and any focused
control are never under the bar (FR-D3-11). View cart opens the cart as a modal `<dialog>`
(001 R10) full screen: heading and Close at the top, lines scrolling in the middle, total, off reason
and Place order fixed at the bottom. After a confirmation, the confirmation shows in the cart and
the bar says "Your cart is empty".

**State notes.** Dish with photo and Dish without photo: as Open, with the photo or the
placeholder in the frame. Closed: info message at the top and the same text as Place order's off reason.
Sold out: the dish label, Add off with its reason under it. Submitting, Not confirmed yet, Menu
changed, Refused: closed, Refused: too many orders and Confirmed: inside the cart, above the lines. Confirmed: success
message with the order number in `--text-xl`, the "Received" status label, the link in a field
with Copy link beside it (stacked under 60em), the tip and "Pay at pickup". Copy failed: the link in
a read-only field, selected, with "Copy the link by hand" under it.

## Tracking page `/track/{token}`

**1280 and under 60em.** One column, `--read-max` wide, centred (FR-D3-13). Order from the top:
the stale warning when it shows; the status area card with the status label in `--text-3xl`, its
explanation and "{Status} since {time}"; the steps under it; then the order details card (number,
time placed, lines, total); the note card; the freshness line. At 390 × 700 the header and the
status area with its label, explanation and (Ready) order number fit above the fold (FR-D4-07),
so the header is one line and the status area has no top message above it unless stale.

**State notes.** Ready: the status area takes the Ready look (success background, thick green
border), with "Your order is ready for pickup", the order number `--text-3xl`, the pickup
instructions, "Pay at pickup: ₡2,800" (the demo `ready` order #3, 2 × S2) and "I got it" (or its success message) inside it, then the
steps. Collected: all four steps done. Cancelled: the Cancelled look (error background and border),
the quoted reason and the contact; no steps. Stale: warning message above the status area and
"May be out of date" under the status label in muted text. Loading, Can't load and Link not valid:
the block in place of the status area, with the header above.

## Staff board `/staff`

**1280.** Staff header: Mesa Tica, then the staff nav on the right (Board, Menu, Problems with the
badge, Sign out), the same on `/staff/menu` (FR-D1-12). Under it, one row: the filters (Active,
Collected, Cancelled, All as tag filters) on the left and the freshness line on the right. Then
three equal columns, Received, Preparing, Ready, each headed by its status label and count
("Received · 4") and holding order cards top to bottom: number in `--text-xl`, time, lines in
`--text-lg`, total. The other filters show one list in the same card style. An opened order is a
panel on the right (`dialog.panel`), with Back to board, the status label, lines, total, history,
notes and the moves; Mark collected opens the confirm dialog on top; Cancel shows the reason field
with Confirm cancel (danger) and Keep order (secondary) inside the panel. The problems list is a
panel too.

**Under 60em.** The nav wraps under Mesa Tica. Filters wrap, then the freshness line. The three
columns stack, Received, Preparing, Ready, each with its heading and count (FR-D3-15). The panel
is full screen. A column with 50 orders makes the page longer and nothing else.

**Sign-in.** A centred card, `--signin-width` at most, with the heading, the two fields and Sign
in, at both widths (FR-D3-19). Refused, Too many tries, Sign-in ended and Signed out show their
message at the top of the card.

**State notes.** Empty column: empty block inside the column. Empty filter: empty block in place
of the list. Stale: warning at the top of the content. Change refused, Conflict: in the panel,
above the moves, with the typed reason kept. Note already handled: warning in the problems panel
next to the note.

## Menu admin `/staff/menu`

**1280.** The staff header as on the board. A row with the page heading, the freshness line and
Add dish (primary). The dishes as a list (`<ul>`), one row per dish: each row is a grid of labelled
values (name with its tags, warning and dish label; price; stock field with Save; end date with
its actions; Edit and History), the label of each value shown small above it, so the row needs no
table header (FR-D3-17). Edit, Add dish and History open as a panel on the right.

**Under 60em.** Each dish is a card with the same labelled values stacked, and the actions in a
wrapping row at the bottom. The panels are full screen. The form keeps one field per row at both
widths, with Save (primary) and Cancel (secondary) at the bottom.

**State notes.** Back in stock with 0 left: the number field and Save and Cancel open inside the
row. Stock changed by orders and Still marked sold out: the message right under the stock field.
Saving: Save busy with "Saving…". Saved: success message at the top of the row or form, and the
row updated. Refused: every problem under its field. Remove nuts warning and Remove vegan too: the
confirm dialog over the form. Conflict: warning at the top of the form with each change on its own
line. History: a list of changes, newest first, in the panel.

**Photo field** (edit form only, 004 R20). A `<fieldset>` with the legend "Photo": the photo
frame at the field's full width (at most `--read-max`), or "No photo"; under it Add photo, or
Replace photo and Remove photo (secondary, in a wrapping row). Preparing photo: "Preparing photo…"
in the field, Save off with it as its reason. Photo not saved yet: the info message and Undo photo
change under the frame. Photo refused: the field error under the field, the old photo kept.
