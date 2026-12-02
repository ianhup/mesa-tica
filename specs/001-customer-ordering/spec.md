# Feature Specification: Customer Ordering

**Feature Branch**: `02-spec-ordering`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Customer ordering for Mesa Tica. This is one-pager A (docs/project2/context/one-pagers/A.md) and stories A1 to A5. A customer opens the menu, finds what they want, builds a cart and places a pickup order without an account. What I want: The menu shows each dish's name, description, price in colones and tags. Customers can search by dish name or by ingredient. Searching "chicken" finds the cordon bleu. Customers can filter by tags. A dish shows only if it has every tag picked. Sold-out dishes stay on the menu, marked, and cannot be added. Seasonal dishes disappear after their end date. The page says if the restaurant is open. When it is closed, it says the next opening day and time, and ordering is off. Customers pick 1 to 99 of each dish, and never more than are left. The cart shows each line's subtotal and the total, with no extra fees. An order is accepted only when the restaurant is open and the cart matches the current menu and prices. If something changed, the customer sees what changed before ordering. Each order gets a unique number and a private tracking link. The customer pays at pickup. Pressing the button twice or retrying never makes two orders. We never ask for the customer's name, phone or email, and an order cannot be changed or cancelled by the customer after it is placed. Write every requirement as "The system shall" or "The system shall not"."

**Iteration 2 (2026-12-01)**: "Two changes. 1. Photos. Each dish card shows the dish photo when it has one, with the dish name as its screen reader text, and a designed placeholder when it has none. Photos load lazily and the menu still meets SC-001. 2. Order limit. This came from the peer review on 2026-11-30: another team showed that anyone can send many fake orders and the restaurant cooks food nobody picks up. The system shall accept at most 5 orders from one network address in 15 minutes, and refuse the next with 'Too many orders from this connection. Try again in a few minutes.' A retry of the same submission is not a new order and does not count. The count is kept in memory only. The system shall not store the address in the database, in the order or in any log, and the count is gone after a restart. Behind Railway's proxy the address is the first X-Forwarded-For address; locally it is the connection's address."

**Baseline**: One-pager A (`docs/project2/context/one-pagers/A.md`), the diagrams `A1-browse-menu`, `A2-edit-cart` and `A3-place-order` with their **Not drawn** lists in `docs/project2/diagrams/README.md`, and the Project 3 additions approved in the constitution on 2026-11-28.

## Stories in this feature

| Story | Title | Source |
|---|---|---|
| A1 | Browse the menu and see if the restaurant is open | Baseline, one-pager A |
| A2 | Review and edit the cart | Baseline, one-pager A |
| A3 | Place a pickup order | Baseline, one-pager A |
| A4 | Find a dish by search and tags | New (approved Project 3 addition) |
| A5 | Order only what is in stock and in season | New (approved Project 3 addition) |

## Clarifications

### Session 2026-11-28

- Q: After an order goes "Not confirmed yet", may the customer still edit the cart before pressing Place order again? → A: No. The cart is locked while a submission is waiting or not confirmed; a confirmation clears it, and a refusal unlocks it with the reason shown.
- Q: Should the "nuts" tag mean the dish contains nuts, even though filtering by it then shows only dishes with nuts? → A: Use both: a "nut free" filter tag, and a "Contains nuts" warning on dishes that is shown but cannot be filtered by.
- Q: If the customer reloads or closes the page after the confirmation, should the order number and tracking link still be there on that device? → A: Yes. The last confirmation is kept on the device and shown on the menu page until the customer presses Dismiss or a new order is confirmed.
- Q: Should the menu show customers how many of each dish are left? → A: Show "Only {n} left" on the dish card when 5 or fewer are left; show nothing above 5.
- Q: Should each dish card list the dish's ingredients? → A: Yes. Every dish card shows an "Ingredients:" line under the description.

### Session 2026-12-01

- Q: Behind Railway's proxy, which X-Forwarded-For address is the customer's network address for the order limit? → A: The last one, the one Railway's proxy adds, the same as the staff sign-in limit (002 research R3). A customer can write the first addresses themselves, so a fake first address would get around the limit. This replaces "the first X-Forwarded-For address" in the iteration 2 input above. Locally it stays the connection's address.

### Session 2026-12-02

- Q: The live check on Railway (status.md, T315) accepted 8 orders from one computer. Which address does the order limit use behind Railway's proxy? → A: The X-Real-IP header, the one Railway's proxy sets. The live check showed the last X-Forwarded-For entry changes on every request on Railway, so no count ever reaches the limit. The limit doesn't read X-Forwarded-For at all. This replaces the 2026-12-01 answer above. Locally it stays the connection's address.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the menu and see if the restaurant is open (Story A1, Priority: P1)

Maya has 30 minutes between classes. She opens the menu and sees every dish on sale today with its name, description, price in colones, tags and whether it is sold out. The page tells her whether the restaurant is open. If it is closed, it tells her when it opens next.

**Why this priority**: Nothing else works without the menu. On its own it already replaces the outdated printed menu.

**Independent Test**: Open the menu at different times of day and check that every dish shows all its fields, sold-out dishes are marked, and the open or closed message matches the restaurant's weekly hours. Give some dishes photos and check that those cards show them with the dish name as their text, the others show the placeholder, and the menu text shows before any photo arrives.

**Acceptance Scenarios**:

1. **Given** the restaurant is open, **When** Maya opens the menu, **Then** she sees every dish in season with its name, description, ingredients, price (for example ₡4,500), tags and availability, and the page says the restaurant is open.
2. **Given** a dish is sold out, **When** Maya views the menu, **Then** the dish is still listed, it is marked "Sold out" in text, and its Add control is off.
3. **Given** it is 09:59 Costa Rica time and the restaurant opens at 10:00, **When** Maya opens the menu, **Then** the page says it is closed and opens today at 10:00, she can still browse and fill her cart, and Place order is off.
4. **Given** it is exactly 21:00 and the restaurant closes at 21:00, **When** Maya opens the menu, **Then** the page says it is closed and names the next opening day and time.
5. **Given** it is exactly 10:00, **When** Maya opens the menu, **Then** the page says it is open.
6. **Given** staff added a photo to the Chicken casado, **When** Maya opens the menu, **Then** its card shows the photo above the dish name, loaded from Mesa Tica's own server, and a screen reader reads the photo as "Chicken casado".
7. **Given** the Iced tea has no photo, **When** Maya opens the menu, **Then** its card shows the designed placeholder in the same frame a photo would fill, and a screen reader skips the placeholder.
8. **Given** every dish has a photo and Maya is on a phone, **When** the menu opens, **Then** each card's name, price and Add show before its photo arrives, the photos of cards far below the screen are not loaded until she scrolls near them, and no card moves when its photo arrives.
9. **Given** a dish's photo cannot load (it was replaced after Maya opened the menu, or the connection dropped), **When** its card shows, **Then** the placeholder takes the photo's place, and the dish name, price and Add are still there.

---

### User Story 2 - Review and edit the cart (Story A2, Priority: P1)

Maya adds her lunch to the cart. She notices she picked two drinks, changes the quantity, and checks each line's subtotal and the total before ordering.

**Why this priority**: An order is only as right as its cart. A wrong quantity or total breaks trust before the order is placed.

**Independent Test**: Add dishes, change quantities to valid and invalid values, remove a line, and check the subtotals and total after every change against the check values.

**Acceptance Scenarios**:

1. **Given** an empty cart, **When** Maya adds 1 Chicken casado (₡4,500), 1 Cheese empanada (₡1,400) and 2 Iced tea (₡1,000 each), **Then** the lines show subtotals ₡4,500, ₡1,400 and ₡2,000 and the total is ₡7,900.
2. **Given** that cart, **When** Maya sets Iced tea to 3, **Then** its subtotal becomes ₡3,000 and the total becomes ₡8,900.
3. **Given** the cart from scenario 1 (total ₡7,900), **When** Maya removes the Cheese empanada, **Then** the line is gone and the total is ₡6,500.
4. **Given** a line in the cart, **When** Maya types `0`, `-1`, `1.5`, `abc`, `100` or leaves the field empty, **Then** the cart keeps the previous quantity and she sees a message saying to enter a whole number from 1 to 99.
5. **Given** a cart with items, **When** Maya reloads the page on the same device, **Then** the cart is still there.

---

### User Story 3 - Place a pickup order (Story A3, Priority: P1)

Maya places her pickup order without an account. She gets an order number and a private tracking link she can copy, and she knows she pays at pickup. If a price or a dish changed since she built her cart, she sees what changed before anything is ordered.

**Why this priority**: This is the reason the page exists: the restaurant receives the order.

**Independent Test**: Place valid and invalid orders, resend the same order, press Place order twice, and simulate a lost answer. Check that each accepted order exists exactly once and each refused one creates nothing. Place 6 new orders from one connection, then retry one of the first 5, wait out the 15 minutes, and restart the server, and check that only the 6th new order is refused and that the address is stored and logged nowhere.

**Acceptance Scenarios**:

1. **Given** the restaurant is open and the cart matches the menu, **When** Maya presses Place order, **Then** she sees a unique order number, a private tracking link, the status Received, a Copy link control, a tip to save the link, and a note that payment is at pickup.
2. **Given** the confirmation, **When** Maya presses Copy link, **Then** she sees "Link copied". **When** copying fails, **Then** the link is shown selected in a read-only field so she can copy it by hand.
3. **Given** the price of a dish in her cart went up since she added it, **When** Maya presses Place order, **Then** no order is created, her cart shows the new price and the new total, the change is listed for her, and she must press Place order again to accept it.
4. **Given** Maya presses Place order twice quickly, **When** the order is accepted, **Then** exactly one order exists and she sees one confirmation.
5. **Given** the answer to Place order was lost, **When** Maya presses Place order again, even after closing, **Then** she gets the confirmation of the same order and no second order is made.
6. **Given** the restaurant closed while Maya was filling her cart, **When** she presses Place order for a new order, **Then** no order is created, her cart is kept, and she sees the next opening day and time.
7. **Given** an order was accepted, **When** Maya looks at the confirmation or the tracking page, **Then** she finds no way to change or cancel the order.
8. **Given** Maya has the Tres leches in her cart, **When** staff add "Contains nuts" to it, rename it "Tres leches de coco", or remove its "gluten free" tag, and Maya presses Place order, **Then** no order is created, she sees each change listed ("Tres leches now contains nuts", "now called Tres leches de coco", "no longer gluten free"), and she must press Place order again. **When** staff only change its description or ingredients, add a tag, or add or remove "spicy", **Then** the order is accepted as usual.
9. **Given** 5 orders were accepted from Maya's connection in the last 15 minutes, **When** she presses Place order for a new order, **Then** no order is created, her cart and its submission are kept and unlocked, and she sees "Too many orders from this connection. Try again in a few minutes."
10. **Given** 5 orders were accepted from Maya's connection and the answer to the fifth was lost, **When** she presses Place order again for that fifth order, **Then** she gets its confirmation, because a retry of the same submission is not a new order and is not counted.
11. **Given** Maya was refused for too many orders, **When** 15 minutes have passed since the oldest of those 5 orders and she presses Place order again, **Then** the order is accepted with the same submission.
12. **Given** 5 orders were accepted from Maya's connection, **When** the server restarts and she places a new order, **Then** it is accepted, because the count is kept in memory only and starts again at zero.
13. **Given** orders were accepted from Maya's connection, **When** anyone reads the database, the orders or the server's log, **Then** Maya's network address appears nowhere.

---

### User Story 4 - Find a dish by search and tags (Story A4, new, Priority: P2)

Maya wants something with chicken, or something vegan and gluten free. She types a word or picks tags, and the menu narrows to the dishes that match.

**Why this priority**: It saves time on a long menu and helps customers with diets or allergies, but the menu can be used without it.

**Independent Test**: Search for dish names and ingredients, pick one or more tags, combine both, and check that exactly the matching dishes show.

**Acceptance Scenarios**:

1. **Given** the menu has a cordon bleu whose ingredients include chicken, **When** Maya searches "chicken", **Then** the cordon bleu shows with chicken in its "Ingredients:" line, and so does every other dish with "chicken" in its name or ingredients.
2. **Given** Maya searches "CHICKEN" or "Chicken", **When** the results show, **Then** they are the same as for "chicken".
3. **Given** Maya picks the tags vegan and gluten free, **When** the menu updates, **Then** only dishes that have both tags show.
4. **Given** a search and tags that match nothing, **When** the menu updates, **Then** Maya sees "No dishes match" and a control that clears the search and tags.
5. **Given** a sold-out dish matches the search, **When** the results show, **Then** it shows marked "Sold out" with Add off.

---

### User Story 5 - Order only what is in stock and in season (Story A5, new, Priority: P2)

Staff keep a count of how many of each dish are left and set an end date for seasonal dishes. Maya can never order more than are left, and dishes past their end date are gone from her menu.

**Why this priority**: It stops the restaurant from accepting orders it cannot fill, but ordering works without it if every dish has plenty of stock.

**Independent Test**: Set a dish's stock low and its end date in the past, then try to add, raise quantities and place orders. Check that limits hold at the page and at acceptance.

**Acceptance Scenarios**:

1. **Given** 3 Beef empanadas are left, **When** Maya views the menu, **Then** the dish card says "Only 3 left". **When** a dish has 6 or more left, **Then** no count is shown.
2. **Given** 3 Beef empanadas are left, **When** Maya sets the quantity to 4, **Then** the cart keeps the previous quantity and tells her only 3 are left.
3. **Given** Maya has 3 Beef empanadas in her cart and another order takes 2 of them, **When** she presses Place order, **Then** no order is created and she sees that only 1 is left. Her cart line is set to 1 for her to review.
4. **Given** a dish in Maya's cart sold out after she added it, **When** she presses Place order, **Then** no order is created, she sees that the dish sold out, and it is taken out of her cart for her to review.
5. **Given** a seasonal dish has an end date of 30 November, **When** Maya opens the menu on 30 November, **Then** the dish shows. **When** she opens it on 1 December, **Then** the dish does not show and search does not find it.
6. **Given** a seasonal dish in Maya's cart passed its end date, **When** she presses Place order, **Then** no order is created and she sees the dish is no longer on the menu.

---

### Edge Cases

- **Closing time during a submission**: an order that was already accepted before closing returns its confirmation when resent after closing. A new order sent after closing is refused with the next opening time.
- **Fixed cart after a refusal**: after Maya fixes a refused cart (for example, accepts the new prices), Place order keeps the same submission and can now be accepted. A refusal is never remembered as an order.
- **Same submission with different items**: if a resent submission was already accepted, the system returns the original order and ignores the items sent.
- **Several changes at once**: if prices, stock, sold-out status and end dates all changed, every change is listed together in one review.
- **Add on a dish already in the cart**: it adds 1 to that line, unless that goes over 99 or over what is left, in which case the line stays and Maya sees the limit.
- **Stock under 99**: the highest quantity Maya can pick is what is left.
- **Search with spaces or accents**: spaces at the start and end are ignored, and accents do not change the result ("pina" finds "piña").
- **Empty search**: all dishes in season show, filtered only by any picked tags.
- **Menu cannot load**: Maya sees an error message and a Try again control. The cart she already has is kept.
- **Every dish is out of season or the menu is empty**: Maya sees "No dishes available right now", not a blank page.
- **Empty cart**: Place order is off, and the cart says it is empty.
- **No answer from the server**: the page says "Not confirmed yet", keeps the cart and its submission, and Place order sends the same submission again. The cart stays locked until an answer arrives, so a confirmation always matches the cart on screen.
- **A photo of any shape**: a tall, wide or square photo fills the same frame on the card, cropped to it, so every card in a row lines up.
- **A photo that cannot load**: the placeholder takes its place; the card never shows a broken image.
- **Order limit and a lost answer**: an order whose answer was lost was already counted when it was accepted. Its retry returns the confirmation even when the connection is at the limit, and is not counted again.
- **Order limit and other refusals**: a submission refused because the restaurant is closed, the cart is empty, a quantity is wrong or the menu changed is not an order, so it is not counted.
- **Order limit and a stale cart**: at the limit, the new submission is refused with the order limit message before any menu check, so Maya does not review changes for an order that cannot be placed yet.
- **Several customers behind one connection** (a school or office network): they share one count, so together they can place 5 orders in 15 minutes. That is accepted for a single small restaurant.

## Requirements *(mandatory)*

Every requirement names its story. A4 and A5 are new stories from the approved Project 3 additions.

### Functional Requirements

#### A1. Browse the menu

- **FR-A1-01**: The system shall show every dish in season with its name, description, an "Ingredients:" line, price and tags.
- **FR-A1-02**: The system shall show prices in whole colones in the form ₡4,500, and the price shown shall be the final price, with no taxes or fees added.
- **FR-A1-03**: The system shall keep sold-out dishes on the menu and mark each one "Sold out" in text, not by color alone.
- **FR-A1-04**: The system shall not let a customer add a sold-out dish to the cart.
- **FR-A1-05**: The system shall treat a dish as sold out when staff marked it sold out or when its stock is 0.
- **FR-A1-06**: The system shall say on the menu page whether the restaurant is open now.
- **FR-A1-07**: The system shall decide open or closed from the server clock in the restaurant's time zone (America/Costa_Rica), never from the customer's device.
- **FR-A1-08**: The system shall treat the restaurant as open from the opening time, inclusive, to the closing time, exclusive, of the configured weekly schedule.
- **FR-A1-09**: The system shall, when the restaurant is closed, show the next opening day and time in restaurant time.
- **FR-A1-10**: The system shall, when the restaurant is closed, let the customer browse the menu and fill the cart, and shall turn Place order off for a new order.
- **FR-A1-11**: The system shall show a dish's photo on its card when the dish has one, loaded from Mesa Tica's own server, with the dish name as its text for screen readers.
- **FR-A1-12**: The system shall show a designed placeholder, in the same frame a photo fills, on the card of a dish that has no photo or whose photo cannot load, and shall not announce the placeholder to screen readers.
- **FR-A1-13**: The system shall load dish photos lazily, only when their card comes near the screen, and shall show each dish's name, price and Add before its photo arrives, without the card moving when the photo arrives.
- **FR-A1-14**: The system shall not let dish photos delay the menu load measured by SC-001.

#### A2. Review and edit the cart

- **FR-A2-01**: The system shall let the customer add a dish, change a line's quantity and remove a line.
- **FR-A2-02**: The system shall accept a quantity only when the whole typed text is a whole number from 1 to 99.
- **FR-A2-03**: The system shall refuse a quantity of 0, a negative number, a fraction, text, an empty field or more than 99, keep the previous quantity, and show a message saying what to enter.
- **FR-A2-04**: The system shall show each line's dish name, unit price, quantity and subtotal (unit price × quantity).
- **FR-A2-05**: The system shall show the cart total as the sum of the line subtotals and recalculate it after every change.
- **FR-A2-06**: The system shall not add any fee, tax or charge to the total.
- **FR-A2-07**: The system shall keep the cart on the customer's device across page reloads until an order from it is confirmed.
- **FR-A2-08**: The system shall turn Place order off while the cart is empty.

#### A3. Place a pickup order

- **FR-A3-01**: The system shall let a customer place an order without an account or sign-in.
- **FR-A3-02**: The system shall not ask for or store the customer's name, phone number, email, address or anything else that identifies them.
- **FR-A3-03**: The system shall give each order attempt one submission identifier, created on the first press of Place order and kept until that order is confirmed.
- **FR-A3-04**: The system shall, when a submission that was already accepted is sent again, return that order's existing confirmation, even after closing, and shall not create another order.
- **FR-A3-05**: The system shall create at most one order per submission identifier, including when the same submission arrives several times at once.
- **FR-A3-06**: The system shall turn Place order off while a submission is waiting for its answer.
- **FR-A3-07**: The system shall, for a submission not already accepted, refuse an empty cart.
- **FR-A3-08**: The system shall, for a submission not already accepted, refuse any quantity that is not a whole number from 1 to 99.
- **FR-A3-09**: The system shall, for a submission not already accepted, refuse it when the restaurant is closed and include the next opening day and time in the answer.
- **FR-A3-10**: The system shall, for a submission not already accepted, refuse it when any dish's price, sold-out status, stock or season no longer matches the current menu, or when, since the customer added a dish to the cart, that dish got the "Contains nuts" warning, was renamed, or lost any of the tags vegan, vegetarian, gluten free or nut free.
- **FR-A3-11**: The system shall, when it refuses a submission because the menu changed, list every change for the customer, update the cart to the current menu, and require the customer to press Place order again.
- **FR-A3-12**: The system shall not create an order, or change any stock, for a refused submission, and shall keep the customer's cart and submission identifier.
- **FR-A3-13**: The system shall let a fixed submission be accepted when it is sent again, because refusals are not remembered as orders.
- **FR-A3-14**: The system shall compute the order total from the current menu prices at acceptance, not from prices sent by the customer's device.
- **FR-A3-15**: The system shall save each order line with the dish name and price at acceptance, so later menu changes do not change an accepted order.
- **FR-A3-16**: The system shall give each accepted order a unique order number and the status Received.
- **FR-A3-17**: The system shall give each accepted order a private tracking link whose token has at least 128 bits of randomness, so it cannot be guessed from the order number or from other links.
- **FR-A3-18**: The system shall show on the confirmation the order number, the tracking link, the status Received, a Copy link control, a tip to paste the link into a note or bookmark the tracking page, and that payment is at pickup.
- **FR-A3-19**: The system shall confirm a successful Copy link with a message, and when copying fails, show the link selected in a read-only field.
- **FR-A3-20**: The system shall, when no answer arrives, say "Not confirmed yet", keep the cart and its submission identifier, and send the same identifier when Place order is pressed again.
- **FR-A3-21**: The system shall clear the cart only after a confirmation arrives.
- **FR-A3-22**: The system shall not take online payment.
- **FR-A3-23**: The system shall not let the customer change or cancel an order after it is accepted.
- **FR-A3-24**: The system shall not let the customer add, change or remove cart lines while a submission is waiting for its answer or not confirmed yet, and shall unlock the cart when a refusal arrives.
- **FR-A3-25**: The system shall keep the last confirmation (order number, tracking link and status at acceptance) on the customer's device and show it on the menu page after a reload, until the customer presses Dismiss or a new order is confirmed.
- **FR-A3-26**: The system shall not send the kept confirmation to the server or to any other site.
- **FR-A3-27**: The system shall not refuse a submission because a dish's description or ingredients changed, a tag was added, or the "spicy" tag was added or removed.
- **FR-A3-28**: The system shall accept at most 5 orders from one network address in any 15 minutes, and shall refuse the next new submission from that address with "Too many orders from this connection. Try again in a few minutes.", as a refusal under FR-A3-12 and FR-A3-24.
- **FR-A3-29**: The system shall not count a retry of an accepted submission as a new order, and shall return that order's confirmation even when its network address is at the limit.
- **FR-A3-30**: The system shall not count a refused submission toward the limit.
- **FR-A3-31**: The system shall, behind Railway's proxy, take the network address from the X-Real-IP header, the one Railway's proxy sets, and otherwise from the connection.
- **FR-A3-32**: The system shall keep the order count for each network address in memory only.
- **FR-A3-33**: The system shall not store the network address in the database, in the order or in any log.
- **FR-A3-34**: The system shall not keep the order count across a restart.

#### A4. Find a dish (new)

- **FR-A4-01**: The system shall let the customer search the menu by text.
- **FR-A4-02**: The system shall show a dish in search results when the search text appears in its name or in any of its ingredients, ignoring case, accents and spaces at the start and end.
- **FR-A4-03**: The system shall give each dish zero or more filter tags from this set: vegan, vegetarian, gluten free, spicy, nut free.
- **FR-A4-04**: The system shall let the customer pick one or more tags and show only the dishes that have every picked tag.
- **FR-A4-05**: The system shall apply the search and the tags together, showing only dishes that match both.
- **FR-A4-06**: The system shall show "No dishes match" and a control that clears the search and the tags when nothing matches.
- **FR-A4-07**: The system shall include sold-out dishes in search and filter results, marked "Sold out".
- **FR-A4-08**: The system shall show a "Contains nuts" warning in text on every dish that contains nuts, and shall not offer it as a filter.
- **FR-A4-09**: The system shall not give the "nut free" tag to a dish that has the "Contains nuts" warning.

#### A5. Stock and seasonal dishes (new)

- **FR-A5-01**: The system shall keep a stock count for each dish: how many are left.
- **FR-A5-02**: The system shall not let a line's quantity go above the stock left for that dish, and shall tell the customer how many are left when they try.
- **FR-A5-03**: The system shall refuse a submission not already accepted when any line asks for more than the stock left, and set that line to the stock left for the customer to review.
- **FR-A5-04**: The system shall reduce a dish's stock by the quantity ordered when an order is accepted, in the same step that creates the order.
- **FR-A5-05**: The system shall not accept two orders that together take more of a dish than is left, even when they arrive at the same time.
- **FR-A5-06**: The system shall let a dish have an optional end date.
- **FR-A5-07**: The system shall show a dish with an end date through the end of that day in restaurant time, and shall not show it, in the menu or in search, from the next day on.
- **FR-A5-08**: The system shall refuse a submission not already accepted when it holds a dish past its end date, and remove that dish from the cart for the customer to review.
- **FR-A5-09**: The system shall not give stock back when an order is cancelled; staff correct the count by hand on the menu admin page.
- **FR-A5-10**: The system shall show "Only {n} left" on a dish's card when 1 to 5 are left, and shall not show the stock count when more than 5 are left.

#### Accessibility on the menu page

- **FR-AX-01**: The system shall let every action on the menu page (search, tags, add, quantity, remove, Place order, Copy link) be done with a keyboard alone, with visible focus.
- **FR-AX-02**: The system shall announce to screen readers, without a page load, the new cart total, each correction message, the list of menu changes, the "Not confirmed yet" message, the confirmation and the Copy link result.
- **FR-AX-03**: The system shall announce the number of dishes shown after a search or tag change.

### Screen States (menu page `/`)

| State | What the customer sees |
|---|---|
| Loading | A loading message in place of the dishes. The cart already kept on the device is shown. |
| Menu error | "The menu could not load" and a Try again control. The cart is kept. |
| No dishes | "No dishes available right now". |
| Open | Dishes, cart, "Open now" and the closing time. Place order is on when the cart is not empty. |
| Closed | Dishes, cart, "Closed. Opens {day} at {time}". Place order is off. |
| No matches | "No dishes match" and a Clear search and tags control. |
| Sold out dish | The dish card with "Sold out" in text and Add off. |
| Low stock | The dish card with "Only {n} left" in text when 1 to 5 are left. |
| Contains nuts | The dish card with a "Contains nuts" warning in text. |
| Dish with photo | The dish card with its photo above the name, in the photo frame, the dish name as the photo's text for screen readers. |
| Dish without photo | The dish card with the designed placeholder in the same photo frame: the dish icon on a calm background, hidden from screen readers. The name, price and Add sit where they sit on a card with a photo. |
| Empty cart | "Your cart is empty". Place order is off. |
| Quantity refused | The previous quantity and a message next to the field: "Enter a whole number from 1 to 99" or "Only {n} left". |
| Submitting | Place order off, the cart locked, and "Placing your order…". |
| Not confirmed yet | "Not confirmed yet. Press Place order to try again." The cart is kept and locked. |
| Menu changed (conflict) | A list of each change (new price, fewer left, sold out, no longer on the menu, now contains nuts, new name, lost diet tag), the updated cart and total, and Place order on again. |
| Refused: closed | "We are closed. Opens {day} at {time}". The cart is kept. |
| Refused: too many orders | "Too many orders from this connection. Try again in a few minutes." The cart and its submission are kept and unlocked, and Place order is on. |
| Confirmed | Order number, status Received, tracking link, Copy link, the tip to save the link, "Pay at pickup". |
| Last order kept | After a reload: the last order number and tracking link with Copy link and a Dismiss control, above the menu. |
| Copy failed | The link selected in a read-only field with "Copy the link by hand". |

All states are designed for desktop (1280 px) first and then phone (390 px), as the constitution requires.

### Baseline Changes

This feature keeps everything one-pager A and the A1 to A3 diagrams promise, and adds the Project 3 items the constitution already approves (search, tags, 1 to 99, stock, end dates). One approved change to those additions:

| Change | Approved | Reason |
|---|---|---|
| The "nuts" tag becomes a "nut free" filter tag, plus a "Contains nuts" warning on dishes that is not a filter. | Ian Hu Pacheco, 2026-11-28 (`/speckit-clarify`) | With the "every tag picked" rule, a "nuts" filter would show a nut-allergic customer only the dishes they must avoid. |
| A new order is refused when 5 orders were already accepted from the same network address in the last 15 minutes (FR-A3-28 to FR-A3-34). One-pager A promises guest ordering with no limit. | The spec's owner, 2026-12-01, after the peer review of 2026-11-30. | Another team showed that anyone can send many fake orders, and the restaurant cooks food nobody picks up. Guests still order with no account, retries still always return their order, and nothing about the customer is stored. |

### Key Entities

- **Dish**: something on the menu. Code, name, description, price in whole colones, sold-out mark, ingredients, filter tags, a contains-nuts mark, stock left, optional end date, optional photo (added by staff in menu admin, `specs/004-menu-admin`).
- **Restaurant**: the one restaurant. Time zone, weekly opening hours, collection instructions, contact.
- **Cart**: kept on the customer's device. Lines (dish, quantity, and the price, name, "Contains nuts" warning and diet tags the customer saw) and one submission identifier while an order attempt is open.
- **Last confirmation**: kept on the customer's device only. Order number, tracking link and status at acceptance. Replaced by the next confirmation, removed by Dismiss.
- **Order**: an accepted pickup order. Unique number, submission identifier (one order per identifier), private tracking token, time submitted, status (starts at Received), total. No customer personal data.
- **Order line**: one dish in an order, with the dish name, price and quantity saved at acceptance.
- **Order count**: kept in the server's memory only, never stored. For each network address, the times of the orders accepted from it in the last 15 minutes. Gone after a restart.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 100 customers using the menu at once on connections of at least 10 Mbps, 95% of menu loads finish within 2 seconds. (One-pager A, NFR 1) A menu load is the page, its styles and scripts, and the menu data, which together show every dish's name, price and Add. This holds with a photo on every dish and the photos loading at the same time; the photos load lazily after it.
- **SC-002**: At least 9 of 10 first-time test users place a three-item order without help within 3 minutes. (One-pager A, NFR 2)
- **SC-003**: Across 100 tests of valid submissions, repeated presses, lost answers and refused submissions, each accepted submission makes exactly one order, its resends return the same confirmation, and refused submissions make no order. (One-pager A, NFR 3)
- **SC-004**: A search for "chicken" shows the cordon bleu and every other dish with chicken in its name or ingredients, and no dish without it.
- **SC-005**: In every test, a dish shows after a tag filter only if it has every picked tag.
- **SC-006**: In every test, no order is accepted outside opening hours, with a total that differs from the current menu prices, or for more of a dish than is left.
- **SC-007**: No screen and no request in the ordering flow asks for a name, phone number, email or address.
- **SC-008**: A customer whose cart went stale sees every change listed before any order is created, in 100% of stale-cart tests.
- **SC-009**: In 100% of stale-cart tests, no order is accepted for a dish that got "Contains nuts", was renamed, or lost a diet tag after the customer added it, until the customer has seen the change listed.
- **SC-010**: In 100% of order limit tests, the 6th new order from one network address within 15 minutes is refused, no retry of an accepted submission is refused or counted, and the address appears nowhere in the database file or the server's output.

## Assumptions

- A4 and A5 are new story numbers for the approved Project 3 additions: A4 is search and tags, A5 is stock and seasonal end dates. One-pager A only has A1 to A3.
- The seed menu from `docs/project2/prompts/one-shot-brief.md` gains ingredients, tags, a stock count and an optional end date for each dish, plus a cordon bleu dish (breaded chicken with ham and cheese) whose name does not say "chicken". The exact values are set in the plan.
- The Project 2 "available" flag stays as the staff "sold out" mark. Stock 0 also means sold out.
- Search matches any part of a word ("chick" finds chicken). It does not correct spelling.
- The restaurant's weekly hours and time zone are set up before use. Holidays and scheduled orders are out of scope.
- Staff finish accepted orders after closing. Staff screens to set stock, sold out and end dates belong to the menu admin feature, not this one.
- The tracking page itself (following the status) is one-pager C, a separate feature. This feature only creates the link.
- Customers have an internet connection. Payment happens at pickup.
- Photos are added, replaced and removed by staff in menu admin (`specs/004-menu-admin`, story M6), which also serves them from Mesa Tica's own server. This feature only shows them. The placeholder in FR-A1-12 replaces "no photo and no empty space" in 004's FR-M6-10, M6 scenario 10 and its "Dish with photo" state; 004's documents are brought in line by a task in this feature.
- The placeholder is decorative. The dish name in the card's heading already names the dish, so a screen reader reading the placeholder too would only repeat it.
- "One network address" is what FR-A3-31 gives. Customers who share a connection share a count. The limit counts accepted orders only.
- The order count lives in the one server process. A second instance would have its own count; Mesa Tica runs one.
