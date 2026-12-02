# Feature Specification: Design

**Feature Branch**: `02-spec-design`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Design for Mesa Tica. This is its own feature in Project 3, from constitution principle V. It sets one look for every page: the menu (/), the tracking page (/track/{token}), the staff board (/staff) and menu admin (/staff/menu). What I want: The look of a Costa Rican soda, warm and friendly: a cream background, deep green for the main buttons, terracotta for highlights. One shared set of colors, text sizes and spacing that every page uses. System fonts only. The same buttons, fields, cards, messages and status labels on every page. Each order status has its own label with text, never color alone. Tags and the "Contains nuts" warning look the same wherever they show. Each page is designed for desktop first (1280 px), then for a phone (390 px), with no sideways scrolling and no cut-off text. On desktop the cart sits beside the menu. On a phone it is a bar at the bottom that opens the cart. The tracking page shows the status big at the top, with the steps Received, Preparing, Ready and Collected. Every screen state in the other specs is designed too: empty, loading, error, closed, stale, conflict, Ready and Cancelled. Motion is small, and there is none when the device asks for reduced motion. Every page passes the contrast rules and is checked in screenshots at both widths. Write every requirement as "The system shall" or "The system shall not"."

**Iteration 2 (2026-12-01)**: "All 156 screenshots pass, but the look is too plain. A warmer look, like a real soda menu: 1. Dish cards have the photo on top, or the placeholder from customer ordering, the same size, so the grid stays even. 2. Dish names and prices are bigger and bolder. 3. Deep green and terracotta are used as fills (the header, primary buttons, picked filters), not only as borders. 4. The header is stronger, with the oxcart band bigger. 5. More space between cards and sections. Keep WCAG 2.2 AA contrast, system fonts, the same design tokens (change values, not names, where you can) and calm motion. Add the new screens from customer ordering and menu admin (photos, refused photo, too many orders) to the screen states tables."

**Baseline**: The one-pagers and diagrams in `docs/project2/` say nothing about the look of the pages. This feature comes from constitution principle V ("A Good Look, Desktop First") and the accessibility rules in principle II. It sets the look of the four pages specified in `specs/001-customer-ordering`, `specs/002-staff-orders`, `specs/003-order-tracking` and `specs/004-menu-admin`, and of every screen state listed in their Screen States tables. It does not change what those pages do or say.

## Stories in this feature

| Story | Title | Source |
|---|---|---|
| D1 | One warm look on every page | New (constitution principle V) |
| D2 | The same parts everywhere | New (constitution principle V) |
| D3 | Desktop first, then phone | New (constitution principle V) |
| D4 | The order status at a glance | New (constitution principle V, for one-pager C) |
| D5 | Every screen state designed | New (constitution principle V) |
| D6 | Calm motion, readable contrast, checked in screenshots | New (constitution principles II and V) |

## Clarifications

### Session 2026-11-29

- Q: Once Ian approves a screenshot, should it become a reference image that fails a later test run when the state looks different, or are screenshots for review only? → A: Reference images only for a key set: one main state per page (menu Open, tracking Received, staff Board, menu admin List) plus Ready and Cancelled on the tracking page and the staff board, at both widths (8 states, 16 images). Every other state is reviewed only.
- Q: Which tool runs the automated contrast check on all 78 states: an own script in the Playwright tests, or axe-core as a second development-only tool? → A: axe-core, approved as a second development-only tool. It runs its contrast rule and its other WCAG 2.2 A and AA rules on every state at both widths, and the plan lists it under Complexity Tracking.
- Q: Beyond the colors and rounded cards, should the pages have one decorative touch that says "Costa Rican soda", and which one? → A: A thin painted-pattern band along the bottom of the Mesa Tica header, with simple shapes in green and terracotta like the painted oxcarts of Sarchí, drawn in the app's own files and never behind text.
- Q: What should the screenshots and the automated checks show: only the demo menu and orders, or also a set with the longest text the specs allow? → A: Screenshots and reference images use the demo data with a fixed clock. The automated checks (no sideways scrolling, no cut-off text, accessibility and contrast, target size) run on the demo set and on a long-text set too.
- Q: On a phone, should View cart open the cart full screen, or as a sheet that leaves part of the menu showing? → A: Full screen. The cart replaces the menu on screen, with its heading and Close at the top and the total and Place order fixed at the bottom; the menu behind cannot be reached until it closes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One warm look on every page (Story D1, Priority: P1)

Maya opens the menu on her phone and it feels like the soda near campus: a deep green header with the painted band under it, a cream page, a photo on top of every dish card, the dish names and prices big and bold, deep green buttons, and terracotta on the prices and the filters she picks. Later she opens her tracking link and it is plainly the same restaurant. Luis signs in at the counter and the staff board uses the same colors, text and spacing, only busier.

**Why this priority**: The constitution says a feature that works but looks unfinished is not done. One shared look is what every other story builds on.

**Independent Test**: Read the styles of all four pages and check that every color, text size and spacing value comes from the shared set, and that no font or file is loaded from another site. Then put a screenshot of each page side by side and check the background, buttons, highlights and text match.

**Acceptance Scenarios**:

1. **Given** any of the four pages, **When** it loads, **Then** the page background is the shared cream, body text is the shared text color, and the main action on the screen is a deep green button.
2. **Given** the menu page, **When** Maya looks at a dish card, **Then** the dish photo or the placeholder is at the top of the card, the dish name and the price are bold and larger than the rest of the card's text, the price is in the shared terracotta highlight, and the card uses the shared card look.
3. **Given** the styles of all four pages, **When** they are checked, **Then** no color, text size or spacing value appears that is not in the shared set.
4. **Given** any page, **When** it loads, **Then** it uses the device's own fonts, downloads no font file, and loads nothing from another site.
5. **Given** any page at 1280 px or 390 px, **When** it loads, **Then** the painted-pattern band runs along the bottom of the Mesa Tica header, across the full width, with no text on top of it, and a screen reader skips it.
6. **Given** any of the four pages at 1280 px or 390 px, **When** it loads, **Then** the Mesa Tica header is filled with deep green, the name and the staff links on it are in light text, and the band, at least 24 px tall, runs on the cream right under the green.
7. **Given** the menu at 1280 px with the Chicken casado's photo and no photo on the Iced tea, **When** Maya looks at a row of dish cards, **Then** every card's photo or placeholder fills the same frame at the top of the card, and the dish names in the row start at the same height.
8. **Given** any page at 1280 px or 390 px, **When** it loads, **Then** there are at least 24 px between two cards and at least 32 px between two sections.

---

### User Story 2 - The same parts everywhere (Story D2, Priority: P1)

The "Ready" label Luis sees on the board looks the same as the "Ready" Helen sees on her tracking page, with the same word, color and icon. A "vegan" tag and the "Contains nuts" warning look the same on the menu as on the menu admin page. A Save button, a quantity field, a "Saved" message and an "Updates stopped" warning look and behave the same on every page where they show.

**Why this priority**: Customers and staff learn the parts once. A status or allergy warning that looks different on another page can be misread.

**Independent Test**: For each shared part (button kinds, fields, card, message kinds, status labels, dish labels, tags, the "Contains nuts" warning, the confirm dialog), find every place it shows in the screenshots and check it looks the same, and that each status and warning can be told apart in grayscale.

**Acceptance Scenarios**:

1. **Given** order #12 is Ready, **When** Luis looks at its card and Helen looks at its tracking page, **Then** both show the same "Ready" label: the word, its color and its icon.
2. **Given** the five order statuses, **When** the labels are shown in grayscale, **Then** each is still told apart by its word and its icon.
3. **Given** the Tres leches has the tag "vegetarian" and the "Contains nuts" warning, **When** it shows on the menu and on the menu admin page, **Then** the tag looks the same in both places, the warning looks the same in both places, and the warning has a warning icon and does not look like a tag or a filter.
4. **Given** Place order is off because the cart is empty or the restaurant is closed, **When** Maya looks at it, **Then** the reason is written next to the button ("Your cart is empty" or "Closed. Opens {day} at {time}").
5. **Given** Luis presses Mark collected or clears "Contains nuts", **When** the question shows, **Then** both use the same confirm dialog, with the question as its heading and the safe choice (Go back, Keep warning) next to the action.
6. **Given** a refused field anywhere (a quantity, a stock count, a cancel reason, a note, a password), **When** the problem shows, **Then** it is written under the field with the same error icon and border on every page.

---

### User Story 3 - Desktop first, then phone (Story D3, Priority: P1)

On the counter computer, Luis sees the Received, Preparing and Ready columns side by side. At home on a laptop, Maya sees the dishes with her cart beside them. On her phone the dishes are in one column and a bar at the bottom shows "2 items · ₡6,500 · View cart". She taps it and the cart opens. Nothing on any page makes her scroll sideways, and no text is cut off.

**Why this priority**: Customers order mostly on phones and staff work on a desktop. Both widths ship, as the constitution requires.

**Independent Test**: Open every screen state at 1280, 390 and 320 px wide, with the longest allowed text, and check there is no sideways scrolling, no cut-off or overlapping text, and every control on a phone is at least 44 × 44 px. Open and close the phone cart with a keyboard and a screen reader.

**Acceptance Scenarios**:

1. **Given** the menu page at 1280 px, **When** Maya scrolls through the dishes, **Then** the cart stays beside the dishes and in view, with its lines, total and Place order.
2. **Given** the menu page at 390 px with 2 items in the cart, **When** Maya looks at the bottom of the screen, **Then** she sees a bar with the number of items, the total and View cart.
3. **Given** that bar, **When** Maya taps View cart, **Then** the cart opens full screen with its heading and Close at the top and the total and Place order fixed at the bottom, focus moves to the cart heading, and the menu behind cannot be reached by keyboard, tap or screen reader. **When** she closes it, **Then** focus returns to the bar.
4. **Given** the menu at 390 px, **When** Maya tabs to the last dish's Add button, **Then** it is not hidden behind the cart bar.
5. **Given** two dishes with 60-character names and 300-character descriptions, one with the tags vegan, vegetarian, gluten free and spicy, "Contains nuts" and "Sold out", and one whose name is a single word with no spaces, with all five tags and "Only 3 left", **When** their cards show at 390 px, **Then** all the text shows in full, wraps, and nothing overlaps.
6. **Given** the staff board at 390 px, **When** Luis opens it, **Then** the Received, Preparing and Ready columns are stacked in that order, each with its heading and count, and nothing scrolls sideways.
7. **Given** the menu admin list at 390 px, **When** Elena opens it, **Then** each dish shows as a card with its labelled values, not a wide table.
8. **Given** any page, **When** the text is enlarged to 200%, **Then** all text and controls still show in full with no sideways scrolling.

---

### User Story 4 - The order status at a glance (Story D4, Priority: P1)

Helen glances at her phone between errands. The top of the tracking page says "Preparing" in big text, "The kitchen is working on your meal", and under it four steps: Received is done, Preparing is now, Ready and Collected are still to come. When the order is Ready, the top of the page turns into the Ready look with her order number in big text, the pickup instructions and "I got it".

**Why this priority**: One-pager C's goal is that Helen knows within seconds whether to go to the counter. The look decides how fast she can read it.

**Independent Test**: Open the tracking page in each status at 390 × 700 px and check what shows without scrolling, and that each step's state is clear in words and to a screen reader.

**Acceptance Scenarios**:

1. **Given** #12 is Preparing, **When** Helen opens the tracking page at 390 × 700 px, **Then** without scrolling she sees "Preparing" in the largest text on the page, the explanation, "Preparing since {time}", and the steps.
2. **Given** #12 is Preparing, **When** Helen looks at the steps, **Then** Received is marked done with a check icon, Preparing is marked as the current step, Ready and Collected are marked still to come, each step is written in words, and a screen reader reads "Step 2 of 4: Preparing, current step".
3. **Given** #12 is Ready, **When** Helen opens the page at 390 × 700 px, **Then** without scrolling she sees "Ready", "Your order is ready for pickup" and the order number #12 in large text, with the pickup instructions, "Pay at pickup: ₡7,900" and "I got it" right under it.
4. **Given** #12 is Cancelled, **When** Helen opens the page, **Then** the top shows "Cancelled" in the Cancelled look with the reason and the restaurant's contact right under it, and the four steps are not shown.
5. **Given** #12 is Collected, **When** Helen opens the page, **Then** all four steps are marked done and "Collected" is the label at the top.
6. **Given** the page is stale, **When** Helen looks at the top, **Then** "Updates unavailable. Last checked {time}" shows above the status in the warning look, and the status says "May be out of date" in words, with its text still at full contrast.

---

### User Story 5 - Every screen state designed (Story D5, Priority: P2)

The other four specs list 85 screen states, from "Loading" to "Note already handled". Each one has a design at both widths, built from the shared parts, so that a closed restaurant, a stale board, a conflict or a cancelled order looks as cared for as the happy path.

**Why this priority**: The happy path is a small part of what people see. A blank page or a raw error makes the restaurant look careless at the worst moment.

**Independent Test**: Put each page into every state in its Screen States table, take a screenshot at 1280 and at 390 px, and check each against the Screen States table below and the visual checklist.

**Acceptance Scenarios**:

1. **Given** each state in the Screen States table below, **When** it is shown at 1280 px and at 390 px, **Then** it uses the shared parts the table names and no page is blank.
2. **Given** any loading state, **When** it shows, **Then** it is the same loading block on every page, with its text in the place of the content that is coming.
3. **Given** any empty state ("Your cart is empty", "No dishes match", "No orders Received", "No open problems", "No dishes yet"), **When** it shows, **Then** it uses the same empty block, with its action when the spec gives one.
4. **Given** any error state ("The menu could not load", "Can't load your order right now. Trying again.", "This link is not valid"), **When** it shows, **Then** it uses the same error block, with Try again or the hint the spec gives.
5. **Given** the restaurant is closed, **When** Maya opens the menu, **Then** "Closed. Opens {day} at {time}" shows at the top of the menu in the info look and again next to the off Place order.
6. **Given** the staff board, the menu admin page or the tracking page is stale, **When** the warning shows, **Then** it is the same warning message on all three, at the top of the content, and the last data stays readable.
7. **Given** a conflict on the board, in the menu admin form or in the cart ("Menu changed"), **When** it shows, **Then** it uses the warning message next to the thing that changed, with what changed as a list.

---

### User Story 6 - Calm motion, readable contrast, checked in screenshots (Story D6, Priority: P2)

When the cart opens or a status changes, it moves a little and quickly, then stops. Helen has reduced motion turned on, so on her phone nothing moves at all. Every text and control passes the contrast rules in every state. Before the feature is called done, Ian looks at a screenshot of every state at both widths.

**Why this priority**: Motion and contrast are where a good look can hurt people. The screenshots are the done gate for this feature and every other one.

**Independent Test**: Run every state with and without reduced motion and record which animations run and for how long. Run a contrast check on every state at both widths. Check that every state has a reviewed screenshot at both widths.

**Acceptance Scenarios**:

1. **Given** reduced motion is off, **When** the phone cart opens, a message appears or a status label changes, **Then** the motion takes no longer than 200 ms and then stops.
2. **Given** the device asks for reduced motion, **When** the same things happen, **Then** nothing moves or fades, and the change shows at once.
3. **Given** any state at either width, **When** the contrast is checked, **Then** normal text is at least 4.5:1, large text at least 3:1, and control borders, icons and the focus ring at least 3:1 against the colors next to them.
4. **Given** the feature is ready to be called done, **When** the screenshot set is checked, **Then** there is one reviewed screenshot for every state in the Screen States table at 1280 px and at 390 px.
5. **Given** any control on any page, **When** it has keyboard focus, **Then** the same focus ring shows, and it is not hidden behind the phone cart bar or a fixed header.

---

### Edge Cases

- **Longest text**: dish names of 60 characters, descriptions of 300, cancel reasons and notes of 200, a single word with no spaces, prices up to ₡999,999 and cart totals up to ₡98,999,901, order numbers up to #99999. All wrap or fit, and none are cut off or overlap. This is the long-text set the automated checks run on (FR-D6-12); screenshots use the demo data.
- **Many labels on one dish**: a dish can't be nut free and contain nuts, or be sold out with some left, so the most labels show on two cards: vegan, vegetarian, gluten free, spicy, "Contains nuts" and "Sold out" on one, and all five tags and "Only {n} left" on the other. On both, the labels wrap to new lines and stay readable.
- **Long cart on desktop**: with 20 lines, the cart's lines scroll inside the cart and the total and Place order stay in view.
- **Long column on the board**: 50 orders in one column make the page longer; the column headings and counts stay readable and nothing scrolls sideways.
- **Phone keyboard open**: in the cart, a form, or the note field at 390 px, the focused field and its Save, Send or Place order control can still be reached. In the full-screen cart, the lines scroll between the heading and the fixed total and Place order.
- **Cart bar with the confirmation**: after an order is confirmed on a phone, the confirmation shows where the cart was, and the bar shows the cart is empty.
- **Dialogs on a phone**: the confirm dialog fits 390 px with its buttons stacked, the safe choice first, and no text cut off.
- **Width between 390 and 1280** (a tablet): not designed on its own, but nothing scrolls sideways and no text is cut off at any width from 320 to 1920 px.
- **Wider than 1280**: the content keeps its 1280 layout, centred, and lines of reading text do not grow past a readable length.
- **Reduced motion turned on while the page is open**: motion stops from the next change, without a reload.
- **Forced colors or high contrast mode on the device**: status labels, tags, the "Contains nuts" warning, messages and the focus ring still show, because each has text, an icon or a border and not only a fill color.
- **A status changes while the tracking page is stale**: the stale look stays until the next check works, as the tracking spec requires; then the new status shows with the usual small motion.
- **A font missing on the device**: the text falls back to the next system font and still fits, because layouts do not depend on one font's widths.
- **A photo of any shape, or none**: a tall, wide or square photo is cropped to the same frame, and a dish with no photo, or whose photo can't load, shows the placeholder in that frame, so the cards in a row line up either way (`specs/001-customer-ordering` FR-A1-12).
- **A photo arriving late**: it appears in its frame at once, with no fade, and nothing on the card moves (FR-D6-01; `specs/001-customer-ordering` FR-A1-13).
- **A dish name of 60 characters at the larger size**: it wraps onto more lines under the photo and pushes the card taller; the next row starts below the tallest card, and nothing is cut off.
- **Forced colors and the green header**: the fill may disappear, and the name, links and focus ring stay readable in the system colors.

## Requirements *(mandatory)*

Every requirement names its story. D1 to D6 are new stories from constitution principle V (and principle II for D6). None of them changes a behavior or a text set in `specs/001` to `specs/004`; they set how those look.

### Functional Requirements

#### D1. One warm look on every page

- **FR-D1-01**: The system shall define one shared set of design values (colors, text sizes, line heights, spacing steps, corner radii, border widths and the focus ring) in one place, and every page shall use it.
- **FR-D1-02**: The system shall not use, on any page, a color, text size or spacing value that is not from the shared set.
- **FR-D1-03**: The system shall use the shared cream as the page background on every page.
- **FR-D1-04**: The system shall use deep green, with light text, for primary buttons, the main action of each screen area (for example Add, Place order, Sign in, Save, Start preparing, I got it).
- **FR-D1-05**: The system shall use terracotta for highlights: prices, the cart count, the problems badge, the current step on the tracking page, and the fill of a picked tag filter, with light text on it.
- **FR-D1-06**: The system shall not use terracotta for errors, so a highlight is never taken for a problem; errors use the shared error color with an icon and text.
- **FR-D1-07**: The system shall use the device's own system fonts only, and shall not download any font file.
- **FR-D1-08**: The system shall not load fonts, images, icons or styles from other sites on any page.
- **FR-D1-09**: The system shall use at most 6 named text sizes, with body text of at least 16 px and no text smaller than 14 px.
- **FR-D1-10**: The system shall use at most 8 named spacing steps for every margin, padding and gap.
- **FR-D1-11**: The system shall show the same Mesa Tica header, with the name in the same place and look, at the top of every page.
- **FR-D1-13**: The system shall show, along the bottom of the Mesa Tica header on every page, a painted-pattern band at least 24 px tall, of simple shapes in the shared green and terracotta, in the style of the painted oxcarts of Sarchí, drawn in the app's own files.
- **FR-D1-14**: The system shall not place the band behind any text or control, shall hide it from screen readers as decoration, shall not animate it, and shall fill the header's full width at every window width without sideways scrolling.
- **FR-D1-15**: The system shall fill the Mesa Tica header on every page with deep green across the full window width, above the band, and shall show the band on the cream page color right under the green, so its green shapes stay visible.
- **FR-D1-16**: The system shall show the Mesa Tica name in the header bold, at 32 px, in light text on the deep green, and the staff links on the header in light text.
- **FR-D1-17**: The system shall leave at least 24 px between two cards next to each other (dish cards, order cards, the menu admin rows and cards, the cards on the tracking page) and at least 32 px between two sections of a page (for example the open message, the search and filters, the dishes and the cart column; the board's filters and its columns).
- **FR-D1-12**: The system shall show on the staff pages, in the same place on both, the links Board and Menu, the problems badge and Sign out.

#### D2. The same parts everywhere

- **FR-D2-01**: The system shall have one design for each shared part (button, text field, number field, text area with a count, checkbox, Yes or No choice, date field, card, message, order status label, dish label, tag, "Contains nuts" warning, confirm dialog, loading block, empty block, error block, freshness line, badge and dish photo frame) and use it on every page where that part shows.
- **FR-D2-02**: The system shall offer three button kinds: primary (deep green fill), secondary (outlined) and danger (for Cancel order, Remove, Remove both and Confirm cancel).
- **FR-D2-03**: The system shall show at most one primary button in each screen area (a card, the cart, a form, a dialog, the tracking status area).
- **FR-D2-04**: The system shall give every button a distinct look when focused, hovered, pressed, off and busy, and a busy button shall show its text ("Saving…", "Placing your order…") and keep its size.
- **FR-D2-05**: The system shall, whenever a control is off, write next to it in text why it is off.
- **FR-D2-06**: The system shall give every field a visible label above it, and shall not use placeholder text as a label.
- **FR-D2-07**: The system shall show a field's problem in text under the field, with the shared error icon and an error border, in the same look on every page.
- **FR-D2-08**: The system shall show a character count under every field that has a length limit (dish name, description, cancel reason, note).
- **FR-D2-09**: The system shall offer four message kinds, info, success, warning and error, each with its own color, icon and layout, the same on every page, so the kind can be told without color.
- **FR-D2-10**: The system shall use the warning kind for "Updates stopped" and "Updates unavailable" and for every conflict, the error kind for every refusal, the success kind for every confirmation ("Saved", "Link copied", "Sent. The restaurant will look at it."), and the info kind for "Closed. Opens {day} at {time}".
- **FR-D2-11**: The system shall give each order status (Received, Preparing, Ready, Collected, Cancelled) its own label with its word, its own color and its own icon, and shall use the same label for that status on the staff board, the opened order and the tracking page.
- **FR-D2-12**: The system shall not show an order status by color alone, and each status label shall be told apart from the others in grayscale by its word and its icon.
- **FR-D2-13**: The system shall show the dish labels "Sold out", "Only {n} left", "On sale", "Sold out · marked by staff" and "Ended {date} · hidden from customers" with the shared dish label, the same on the menu and the menu admin page.
- **FR-D2-14**: The system shall show each tag (vegan, vegetarian, gluten free, spicy, nut free) with the same shape, colors and text on the menu cards, the menu admin rows and the menu admin forms.
- **FR-D2-15**: The system shall show the tag filters on the menu with the same names as the tags, and mark a picked filter with a check icon and a terracotta fill with light text, not by color alone.
- **FR-D2-16**: The system shall show the "Contains nuts" warning with the same warning icon, colors and text everywhere it shows (menu cards, menu admin rows and forms), and the warning shall not look like a tag or a filter.
- **FR-D2-17**: The system shall use one confirm dialog for "Mark #{number} collected?", "Remove Contains nuts from {dish}?" and "Remove vegan as well?", with the question as its heading and the safe choice (Go back, Keep warning, Keep both) shown first.
- **FR-D2-18**: The system shall, when a confirm dialog opens, move focus into it, keep focus inside it, choose the safe choice when the Escape key is pressed, and return focus to the control that opened it.
- **FR-D2-19**: The system shall show every price and total in the form ₡4,500 with the shared price style, and totals in a larger, bold size than line prices.
- **FR-D2-20**: The system shall use the same focus ring on every control on every page, at least 2 px thick, dark on the light colors and light on the deep green header, so it keeps its contrast against the color next to it.
- **FR-D2-21**: The system shall show the cart count and the problems badge with the shared badge, showing the number in text.
- **FR-D2-22**: The system shall show "Last update {time}" and "Last checked {time}" with the shared freshness line, in the same place on the board, the menu admin page and the tracking page.
- **FR-D2-23**: The system shall show a dish photo, on the menu card and in the menu admin edit form, in the shared photo frame: 4:3, with the shared corner radius, and the photo cropped to fill it. On the menu card, the placeholder from `specs/001-customer-ordering` (FR-A1-12) is in the same frame when there is no photo. In the edit form, a dish with no photo shows the text "No photo" and no frame (narrowed on 2026-12-01, analyze H4).
- **FR-D2-24**: The system shall show each dish's name on its menu card bold at 24 px, and its price bold at 20 px in the terracotta price style, so the name and the price are the largest text on the card; line prices in the cart keep the shared price style of FR-D2-19.

#### D3. Desktop first, then phone

- **FR-D3-01**: The system shall design every page at 1280 px wide first, then at 390 px wide, and ship both.
- **FR-D3-02**: The system shall not scroll sideways on any page, in any state, at any window width from 320 px to 1920 px.
- **FR-D3-03**: The system shall not cut off, hide or overlap any text on any page, in any state, at 1280 px and 390 px, with the longest text the other specs allow.
- **FR-D3-04**: The system shall make every control at least 44 × 44 px at 390 px, except a link inside a sentence.
- **FR-D3-05**: The system shall keep all text and controls readable and usable, with no sideways scrolling, when the text is enlarged to 200%.
- **FR-D3-06**: The system shall keep content at the 1280 px layout, centred, on windows wider than 1280 px.
- **FR-D3-07**: The system shall, on the menu page at 1280 px, show the search, the tag filters and the dishes in a grid of at least two columns, with the cart in a column beside them that stays in view while the dishes scroll.
- **FR-D3-08**: The system shall, when the cart at 1280 px is taller than the window, scroll the cart lines inside the cart and keep the total and Place order in view.
- **FR-D3-09**: The system shall, on the menu page at 390 px, show the dishes in one column and a bar fixed to the bottom of the screen with the number of items, the total and View cart, or "Your cart is empty".
- **FR-D3-10**: The system shall, when View cart is pressed at 390 px, open the cart full screen in place of the menu, with its heading and a Close control at the top, its lines in between, and the total and Place order fixed at the bottom; it shall move focus to the cart heading and return focus to the bar when the cart closes.
- **FR-D3-20**: The system shall not let keyboard focus, taps or a screen reader reach the menu behind the open phone cart until the cart closes.
- **FR-D3-11**: The system shall not let the phone cart bar or any fixed header cover page content at the end of the page or the control that has focus.
- **FR-D3-12**: The system shall show the restaurant's open or closed message at the top of the menu page at both widths.
- **FR-D3-13**: The system shall show the tracking page as one column of readable width at both widths.
- **FR-D3-14**: The system shall, on the staff board at 1280 px, show the Received, Preparing and Ready columns side by side, each with its status label and the number of orders in it, with the filters and the freshness line above them.
- **FR-D3-15**: The system shall, on the staff board at 390 px, stack the Received, Preparing and Ready columns in that order, each with its status label and count.
- **FR-D3-16**: The system shall open an order on the staff board as a panel over the board at 1280 px and as a full screen at 390 px, with a Back to board control, and keep the board's filter as it was.
- **FR-D3-17**: The system shall, on the menu admin page, show the dishes as a list of rows at 1280 px and as one card per dish at 390 px, never as a table that scrolls sideways.
- **FR-D3-18**: The system shall open the menu admin edit form, add form and history as a panel over the list at 1280 px and as a full screen at 390 px.
- **FR-D3-19**: The system shall show the staff sign-in screen as a centred card at both widths.
- **FR-D3-21**: The system shall show, at the top of every dish card on the menu page, the dish photo or the placeholder filling the card's full width, in a frame of the same size on every card in the grid, so the names, prices and Add buttons of the cards in a row line up, at 1280 px and at 390 px.
- **FR-D3-22**: The system shall not place any text or control on top of a dish photo or the placeholder.
#### D4. The order status at a glance

- **FR-D4-01**: The system shall show the order status at the top of the tracking page, above the order details, as the status label in the largest text size on the page, with its explanation and its status time under it.
- **FR-D4-02**: The system shall show under the status the four steps Received, Preparing, Ready and Collected, each in words, with the steps done marked by a check icon, the current step marked as current, and the steps to come marked as to come, not by color alone.
- **FR-D4-03**: The system shall give each step a text for screen readers that says its number, its name and its state (for example "Step 2 of 4: Preparing, current step").
- **FR-D4-04**: The system shall not show the four steps on a Cancelled order, and shall show the Cancelled label, the reason and the restaurant's contact at the top instead.
- **FR-D4-05**: The system shall show the steps in full at 390 px, moving them to more than one line when they do not fit on one, and never cutting off a step's name.
- **FR-D4-06**: The system shall, for a Ready order, show the status area in the Ready look with the order number in large text, the pickup instructions, "Pay at pickup: {total}" and the "I got it" button or its thanks message, all inside the status area.
- **FR-D4-07**: The system shall show, without scrolling in a 390 × 700 px window, the status label, its explanation and, for a Ready order, the order number.
- **FR-D4-08**: The system shall, while the tracking page is stale, show the warning message above the status and write "May be out of date" on the status, keeping the status text at full contrast.
- **FR-D4-09**: The system shall show the order details (number, time placed, lines, total), the problem note and the freshness line below the status area, in that order.

#### D5. Every screen state designed

- **FR-D5-01**: The system shall have a design for every state in the Screen States table of this spec at 1280 px and at 390 px, built from the shared parts the table names.
- **FR-D5-02**: The system shall not show a blank page or an unstyled message in any state.
- **FR-D5-03**: The system shall show every loading state with the shared loading block, in the place of the content that is coming, with the text the other specs give ("Loading your order…" or a loading message).
- **FR-D5-04**: The system shall show every empty state with the shared empty block, with the action the other specs give (Add dish, Clear search and tags) when there is one.
- **FR-D5-05**: The system shall show every error state with the shared error block, with Try again or the hint the other specs give.
- **FR-D5-06**: The system shall show the closed state on the menu as an info message at the top of the menu and as the reason next to the off Place order.
- **FR-D5-07**: The system shall show every stale state (staff board, menu admin, tracking) with the same warning message at the top of the content and the freshness line, and keep the last data at full contrast.
- **FR-D5-08**: The system shall show every conflict (order changed, dish changed, menu changed in the cart, stock changed by orders, note already handled) with the warning message next to the thing that changed, with each change on its own line.
- **FR-D5-09**: The system shall show Ready and Cancelled orders with their status labels on the staff board, the opened order and the tracking page, and the Cancelled reason in the same quoted style on the opened order and the tracking page.
- **FR-D5-10**: The system shall show a message that appears without a page load in the area of the action it belongs to, and shall not move the rest of the page by more than the message's own height.

#### D6. Motion, contrast and screenshots

- **FR-D6-01**: The system shall use motion only for opening and closing the phone cart and the panels, a message appearing, a status label changing, and a button being pressed.
- **FR-D6-02**: The system shall keep each motion to 200 ms or less, and shall not use motion that loops, repeats, bounces or flashes.
- **FR-D6-03**: The system shall not move or fade anything when the device asks for reduced motion, including when that setting is turned on while the page is open.
- **FR-D6-04**: The system shall give normal text a contrast of at least 4.5:1 and large text at least 3:1 against its background, in every state, including off-control reasons, stale data and the freshness line.
- **FR-D6-05**: The system shall give control borders, icons that carry meaning, and the focus ring a contrast of at least 3:1 against the colors next to them.
- **FR-D6-06**: The system shall keep status labels, tags, the "Contains nuts" warning, messages and the focus ring visible in the device's forced colors or high contrast mode.
- **FR-D6-07**: The system shall have, before this feature or any page feature is called done, one screenshot of every state in the Screen States table at 1280 px and at 390 px, each reviewed against the visual checklist (no sideways scrolling, no cut-off or overlapping text, shared parts used, contrast passed) with the result recorded.
- **FR-D6-08**: The system shall keep the approved screenshots of the key states (menu Open, tracking Received, staff Board, menu admin List, and Ready and Cancelled on the tracking page and the staff board) at both widths as reference images, and every test run shall take them again and fail when one differs from its reference beyond a small tolerance.
- **FR-D6-09**: The system shall replace a reference image only after Ian reviews and approves the new screenshot.
- **FR-D6-10**: The system shall pass the automated WCAG 2.2 A and AA checks, contrast included, in every state of the Screen States table at 1280 px and at 390 px.
- **FR-D6-11**: The system shall take every screenshot and reference image with the demo data and a fixed clock, so the same state always gives the same picture.
- **FR-D6-12**: The system shall run the automated checks (no sideways scrolling, no cut-off or overlapping text, accessibility and contrast, target size) on every state with the demo data and again with a long-text set: dish names of 60 characters, descriptions of 300, cancel reasons and notes of 200, a single word with no spaces, prices of ₡999,999, a cart total of ₡98,999,901 and order number #99999.

### Screen States (all four pages)

This is every state from the Screen States tables in `specs/001` to `specs/004`, with the shared parts each one uses. Every row is designed and screenshotted at 1280 px and 390 px (85 states, 170 screenshots).

**Menu page `/`** (`specs/001-customer-ordering`)

| State | Shared parts |
|---|---|
| Loading | Loading block in place of the dishes; cart (desktop column or phone bar). |
| Menu error | Error block with Try again; cart kept. |
| No dishes | Empty block. |
| Open | Dish cards with the photo frame on top, cart, info message "Open now" with the closing time. |
| Closed | Info message at the top; Place order off with its reason. |
| No matches | Empty block with Clear search and tags. |
| Sold out dish | Card with the "Sold out" dish label; Add off with its reason. |
| Low stock | Card with the "Only {n} left" dish label. |
| Contains nuts | Card with the "Contains nuts" warning. |
| Dish with photo | Card with the photo in the photo frame at the top, the dish name as its screen reader text. |
| Dish without photo | Card with the placeholder in the same photo frame, hidden from screen readers; name, price and Add where they sit on a card with a photo. |
| Empty cart | Empty block in the cart; phone bar says "Your cart is empty"; Place order off. |
| Quantity refused | Number field with its problem under it. |
| Submitting | Busy primary button "Placing your order…"; cart lines locked. |
| Not confirmed yet | Warning message in the cart; cart locked. |
| Menu changed (conflict) | Warning message in the cart with each change on its own line; updated cart. |
| Refused: closed | Error message in the cart with the opening time; cart kept. |
| Refused: too many orders | Error message in the cart; cart kept and unlocked; Place order on. |
| Confirmed | Success message with the order number, "Received" status label, link, Copy link, tip and "Pay at pickup". |
| Last order kept | Card above the menu with the order number, link, Copy link and Dismiss. |
| Copy failed | Read-only text field with the link selected and "Copy the link by hand". |

**Tracking page `/track/{token}`** (`specs/003-order-tracking`)

| State | Shared parts |
|---|---|
| Loading | Loading block "Loading your order…". |
| Can't load | Error block. |
| Link not valid | Error block with the hint. |
| Received | Status area with the "Received" label and steps; order details; freshness line. |
| Preparing | Status area with the "Preparing" label and steps. |
| Ready | Status area in the Ready look with the number, pickup instructions, "Pay at pickup", "I got it" and steps; note form. |
| Ready, tapped | As Ready, with the success message in place of the button. |
| Collected | Status area with the "Collected" label and all steps done; note form. |
| Cancelled | Status area with the "Cancelled" label, reason and contact; no steps. |
| Stale | Warning message above the status; "May be out of date" on the status. |
| Note form | Text area with a count and a Send button. |
| Note refused | Text area with its problem under it. |
| Not sent | Error message; button or typed text kept. |
| Note sent | Card with the note, time sent and success message. |
| Note seen | Card with the note, time sent and info message "The restaurant has seen your note". |
| Note window closed | Info message with the contact. |

**Staff board `/staff`** (`specs/002-staff-orders`)

| State | Shared parts |
|---|---|
| Sign in | Sign-in card with text fields and a primary button. |
| Sign-in refused | Error message; username kept. |
| Too many tries | Error message. |
| Sign-in ended | Sign-in card with an info message. |
| Signed out | Sign-in card with an info message. |
| Loading | Loading block in place of the columns. |
| Board | Staff header, filters, freshness line, columns with status labels and counts, order cards, badge. |
| Empty column | Empty block in the column. |
| Empty filter | Empty block. |
| Stale | Warning message at the top; last board kept. |
| Order open | Panel (desktop) or full screen (phone) with the status label, lines, total, history, notes and the allowed moves. |
| Ready | Order with the "Ready" label, Mark collected, Cancel, and the pickup note when tapped. |
| Collected | Order with the "Collected" label and no moves. |
| Cancelled | Order with the "Cancelled" label and the quoted reason; no moves. |
| Collect confirm | Confirm dialog. |
| Cancel form | Text area with a count, danger button Confirm cancel, secondary Keep order. |
| Change refused | Error message in the order. |
| Conflict | Warning message in the order; typed reason kept. |
| Problems list | Cards with order number, text, time, Open order and Mark handled. |
| No problems | Empty block. |
| Note already handled | Warning message. |

**Menu admin `/staff/menu`** (`specs/004-menu-admin`)

| State | Shared parts |
|---|---|
| Sign in | The staff sign-in card. |
| Sign-in ended | Sign-in card with an info message. |
| Loading | Loading block in place of the list. |
| List error | Error block with Try again. |
| No dishes | Empty block with Add dish. |
| List | Staff header, freshness line, Add dish, dish rows (desktop) or cards (phone) with tags, warning and dish labels. |
| On sale | "On sale · {n} left" dish label and Mark sold out. |
| Sold out, marked | "Sold out · marked by staff" dish label and Back in stock. |
| Sold out, 0 left | "Sold out · 0 left" dish label and a number field. |
| Ended | "Ended {date} · hidden from customers" dish label with Change end date and Remove end date. |
| Stale | Warning message at the top; last list kept. |
| Edit form | Panel or full screen with labelled fields, counts, the photo field ("No photo" and Add photo), Save and Cancel. |
| Add form | The same form, empty, with Yes or No for "Contains nuts". |
| Back in stock, 0 left | Number field with Save and Cancel. |
| Saving | Busy primary button "Saving…". |
| Saved | Success message and the updated row. |
| Refused | Fields with their problems under them. |
| Stock changed by orders | Warning message by the stock field. |
| Remove nuts warning | Confirm dialog. |
| Remove vegan too | Confirm dialog. |
| Still marked sold out | Info message by the stock field. |
| Conflict | Warning message in the form; typed values kept. |
| History | Panel or full screen with a list of changes, newest first. |
| Photo | Photo field in the edit form: the photo frame with the dish name as its screen reader text; secondary buttons Replace photo and Remove photo. |
| Preparing photo | "Preparing photo…" in the photo field; Save off with it as its reason. |
| Photo not saved yet | The picked photo in the photo frame, or "No photo"; info message "Not saved yet. Press Save to keep this photo change." with secondary Undo photo change. |
| Photo refused | The photo field with its problem under it; the old photo kept in the frame. |

### Baseline Changes

None. The baseline says nothing about the look of the pages, and this feature changes no behavior or text from the other specs. FR-D1-08 extends the tracking page's "nothing from other sites" rule (constitution III) to every page; that adds to the baseline and weakens nothing.

### Key Entities

- **Design values**: the one shared set. Colors by role (page background, card surface, text, muted text, border, primary green, terracotta highlight, info, success, warning, error, one color per order status, focus ring), up to 6 text sizes with their line heights, up to 8 spacing steps, corner radii and border widths. Each has a name, and pages use the names, not raw values.
- **Shared part**: one designed piece used on several pages (button, field, card, message, status label, dish label, tag, "Contains nuts" warning, confirm dialog, loading, empty and error blocks, freshness line, badge, dish photo frame). It has its looks for each state (focus, hover, pressed, off, busy, refused).
- **Screen state**: one row of the Screen States table. Page, state name, the shared parts it uses, and the spec it comes from.
- **Screenshot**: one picture of one screen state at one width (1280 or 390 px), with the date, who reviewed it, and the result of each item on the visual checklist. The 16 screenshots of the key states are also kept as reference images (FR-D6-08). Always taken with the demo data and a fixed clock.
- **Check data set**: the data a state is shown with during checks. The demo set (the seed menu and orders from setup) and the long-text set (the longest text, prices and order numbers the specs allow).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In an automated check of every page's styles, 100% of colors, text sizes and spacing values come from the shared set.
- **SC-002**: In automated checks of all 85 states at 320, 390, 768, 1280 and 1920 px, with the demo data and with the long-text set, no page scrolls sideways and no text is cut off, in 100% of checks.
- **SC-003**: An automated accessibility check of all 85 states at 1280 and 390 px, with both data sets, finds 0 contrast failures and 0 failures of any other WCAG 2.2 A or AA rule it checks.
- **SC-004**: At 390 px, 100% of controls in every state (except links inside sentences) are at least 44 × 44 px.
- **SC-005**: With reduced motion on, 0 animations or transitions run in any state; with it off, none lasts longer than 200 ms.
- **SC-006**: On every page, 0 files are loaded from other sites and 0 font files are downloaded.
- **SC-007**: All 170 screenshots (85 states × 2 widths) exist and pass every item of the visual checklist before the feature is called done.
- **SC-008**: In the screenshot review, each order status label, tag, the "Contains nuts" warning, each button kind, each message kind and the dish photo frame looks the same on every page it shows, in 100% of places.
- **SC-009**: In 100% of test runs, all 16 reference images are taken again and compared, and a run fails when any one differs beyond the tolerance.
- **SC-010**: In automated checks of the menu at 1280 and 390 px, with the demo set and the long-text set, 100% of dish cards have their photo or placeholder at the top, in a frame of the same width and height as every other card's, and the dish names of the cards in a row start at the same height.

## Assumptions

- D1 to D6 are new story numbers. The baseline has no design stories; the constitution's principle V and the Screen States tables in `specs/001` to `specs/004` are the source.
- Starting color values, all checked for contrast on the cream: cream background `#FBF4E6`, card surface `#FFFDF8`, text `#2B2118` (14.4:1), muted text `#5E5145` (7.0:1), deep green `#1F5C3A` (light text on it 7.8:1), terracotta `#B4492D` (4.9:1, so it can also be text), error red `#A32020` (6.9:1), warning amber `#7A5200` (6.3:1), info blue-gray `#2F4F6F` (7.8:1), borders `#8A7B6B` (3.7:1). Status colors start as Received blue-gray, Preparing amber, Ready deep green, Collected muted, Cancelled error red. The plan may change any value as long as FR-D6-04 and FR-D6-05 still pass.
- The look is light only. Following the device's dark mode is left for later, with the light and dark switch the constitution already leaves for later.
- The constitution names CSS custom properties for the shared set; how they are organized is for the plan. Icons are drawn in the app's own files, never from an icon font or another site.
- 390 px is the phone width and 1280 px the desktop width. Tablets are covered by FR-D3-02 and FR-D3-03 and not designed on their own. 320 px is checked because text enlarged to 400% on a 1280 px screen needs it (WCAG 2.2 reflow).
- 390 × 700 px stands for a phone screen with the browser's own bars showing.
- The staff board is read on a desktop at the counter, so the order number, status labels and dish lines on cards use the larger text sizes.
- Dish photos are added by staff in menu admin (`specs/004-menu-admin`, story M6) and shown on the menu cards by customer ordering (`specs/001-customer-ordering`, FR-A1-11 to FR-A1-14), which also gives the placeholder and its dish icon. This feature sets only the photo frame, its place at the top of the card and the size of the card around it. The demo set has no photos, so the screenshots of the menu states show the placeholder; the states Dish with photo and Photo put a photo on a dish on their own server.
- Iteration 2 (2026-12-01) changes token values, not names: the text sizes become 14, 16, 20, 24, 32 and 40 px, the band 24 px, and the dish card's narrowest width 256 px so three cards still fit beside the cart at 1280 px. The deep green header uses the existing deep green and light text tokens (7.8:1). The changed look changes every screenshot and the 16 reference images, so all 170 screenshots are reviewed again (FR-D6-07) and the 16 reference images are replaced only under FR-D6-09.
- The screenshots and the automated checks (SC-002 to SC-006) run in a real browser through Playwright, and the accessibility and contrast checks (FR-D6-10, SC-003) through axe-core. Both are development-only tools approved by Ian Hu Pacheco on 2026-11-29 under principle IV. Neither is ever shipped with the app, so the app keeps zero runtime dependencies, and the plan lists both under Complexity Tracking. Ian reviews every screenshot against the visual checklist.
- This feature has no usability tests with test users, because Ian works alone and has none. The look is checked by the screenshot review (FR-D6-07, SC-007, SC-008) and the automated checks.
- All text stays in English, and every word on screen comes from the other specs; this feature adds only "May be out of date", "View cart", "Close", "Back to board" and the screen reader step texts.
- FR-D6-07 is the screenshot part of the constitution's done gate; later page features add their new states to the Screen States table here.
