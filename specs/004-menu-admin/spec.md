# Feature Specification: Menu Admin

**Feature Branch**: `02-spec-menu-admin`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Menu admin for Mesa Tica. This is new in Project 3 and approved in the constitution. Staff manage the menu from a page on the staff side. What I want: Only signed-in staff can open the menu admin page, with the same sign-in as the staff board. Staff see every dish with its name, description, ingredients, price, tags, the "Contains nuts" warning, stock, sold-out mark and end date. Staff can mark a dish sold out or back in stock. Staff set by hand how many of a dish are left. At 0 the dish shows as sold out on its own. Staff can set or remove an end date for a seasonal dish. After that date customers no longer see it. Staff can change a dish's name, description, ingredients, price and tags, and add new dishes. A change to a dish never changes orders already placed. The customer menu shows a change the next time it loads. Every change records who made it and when. If two staff edit the same dish at the same time, only one change wins, and the other person sees what happened. Write every requirement as "The system shall" or "The system shall not"."

**Baseline**: One-pager A says "Menu maintenance is handled separately", so the baseline has no menu admin story. This feature comes from the Project 3 addition approved in the constitution on 2026-11-28 ("a menu admin page for staff: sold out, stock, end date, a dish's name and price, and new dishes"). It reuses the staff sign-in from one-pager B (`specs/002-staff-orders`) and the dish fields from customer ordering (`specs/001-customer-ordering`). Story M6, a photo for each dish, comes from the addition approved in constitution 1.5.0 on 2026-12-01 ("staff may add one photo to each dish in menu admin").

## Stories in this feature

| Story | Title | Source |
|---|---|---|
| M1 | Sign in and see the whole menu | New (approved Project 3 addition) |
| M2 | Mark sold out, back in stock, and set the stock | New (approved Project 3 addition) |
| M3 | Set or remove a seasonal end date | New (approved Project 3 addition) |
| M4 | Edit a dish and add new dishes | New (approved Project 3 addition) |
| M5 | See who changed a dish, and edit safely at the same time | New (approved Project 3 addition) |
| M6 | Add, replace or remove a dish photo | New (approved Project 3 addition, 2026-12-01) |

## Clarifications

### Session 2026-11-29

- Q: When an employee saves a stock count typed by hand, and orders took some of that dish after they loaded it, what happens? → A: The save is refused, nothing is saved, and the employee sees how many were ordered since and how many are left now ("2 were ordered since you opened this. 3 left now."), so they enter the count again.
- Q: May staff set and clear the "Contains nuts" warning, and is it required when adding a dish? → A: Yes. Staff can set or clear it on any dish, Add dish requires an explicit Yes or No, and clearing it first asks "Remove Contains nuts from {dish}?" with Remove and Keep warning.
- Q: When an employee saves the edit form, does the save change and check only the fields they edited, or every field in the form? → A: Only the changed fields are saved and checked. One save gives the dish one new version and writes one history entry per changed field, all with the same employee and time. A save with no changes sends nothing.
- Q: If staff add the "Contains nuts" warning to a dish or rename it while a customer has it in their cart, should the next Place order be refused and the change listed, like a price change? → A: Yes, and also when the dish lost a diet tag (vegan, vegetarian, gluten free or nut free). Each change is listed ("now contains nuts", "now called {name}", "no longer vegan"). Description and ingredient changes, adding a tag, and adding or removing "spicy" don't refuse.
- Q: Should every dish tagged "vegan" also count as "vegetarian"? → A: Yes. Picking vegan also checks vegetarian, a vegan dish without vegetarian is refused with "A vegan dish is also vegetarian", and removing vegetarian from a vegan dish asks "Remove vegan as well?" and removes both.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in and see the whole menu (Story M1, Priority: P1)

Luis is already signed in on the staff board. He opens Menu from the staff page and sees every dish: on sale, sold out, and seasonal dishes whose end date has passed. Each row shows the name, description, ingredients, price, tags, the "Contains nuts" warning, how many are left, whether it is sold out and why, and the end date.

**Why this priority**: Staff cannot fix the menu without seeing all of it. Every other story starts here.

**Independent Test**: Seed dishes in every state (on sale, marked sold out, 0 left, low stock, end date ahead, end date passed, contains nuts), open the page signed in and signed out, and compare every row with the stored dish.

**Acceptance Scenarios**:

1. **Given** Luis is signed in on the staff board, **When** he opens Menu, **Then** he sees the menu admin page without signing in again.
2. **Given** nobody is signed in, or the sign-in is older than 8 hours, or the employee was taken off the staff, **When** someone opens the menu admin page or sends a menu change, **Then** they see the sign-in screen, get no dish data, and nothing is saved.
3. **Given** the Chicken casado costs ₡4,500, has the tags gluten free, 12 left and no end date, **When** Luis looks at its row, **Then** he sees its name, description, ingredients, "₡4,500", "gluten free", "12 left", "On sale" and "No end date".
4. **Given** the Pumpkin soup had the end date 27 Nov and today is 29 Nov, **When** Luis looks at the list, **Then** the Pumpkin soup is listed with "Ended 27 Nov · hidden from customers".
5. **Given** the Beef empanada has 0 left, and the Iced tea was marked sold out with 20 left, **When** Luis looks at the list, **Then** the Beef empanada says "Sold out · 0 left" and the Iced tea says "Sold out · marked by staff · 20 left".
6. **Given** the Tres leches contains nuts, **When** Luis looks at its row, **Then** it shows "Contains nuts" in text.

---

### User Story 2 - Mark sold out, back in stock, and set the stock (Story M2, Priority: P1)

At 12:40 the kitchen runs out of fish. Luis marks the Fish casado sold out, and the next customer who loads the menu sees it marked "Sold out". At 17:00 a delivery arrives. He counts 15 portions, sets the stock to 15 and marks it back in stock.

**Why this priority**: Without it the restaurant takes orders it cannot make, which is the worst outcome during the rush.

**Independent Test**: Mark dishes sold out and back in stock, set stock to valid and invalid values, reload the customer menu after each change, and check what customers see and can add.

**Acceptance Scenarios**:

1. **Given** the Fish casado is on sale with 8 left, **When** Luis presses Mark sold out, **Then** it is marked sold out, the stock stays at 8, and the next load of the customer menu shows it "Sold out" with Add off.
2. **Given** the Fish casado is marked sold out with 8 left, **When** Luis presses Back in stock, **Then** the mark is cleared and the next customer menu load shows it on sale.
3. **Given** the Fish casado has 0 left, **When** Luis presses Back in stock, **Then** he is asked how many are left, and it goes back on sale only after he enters a number from 1 to 999.
4. **Given** the Fish casado has 3 left, **When** Luis sets the stock to 0, **Then** it shows "Sold out · 0 left" on the admin page and "Sold out" on the next customer menu load, without anyone pressing Mark sold out.
5. **Given** the Fish casado has 0 left, **When** Luis sets the stock to 15 and it has no sold-out mark, **Then** it is on sale again with 15 left.
6. **Given** the Iced tea is marked sold out, **When** Luis sets its stock to 20, **Then** the stock is saved, the dish stays marked sold out, and Luis sees "Still marked sold out. Press Back in stock to sell it."
7. **Given** any dish, **When** Luis types `-1`, `1.5`, `abc`, `1000` or leaves the stock field empty, **Then** nothing is saved, the old stock stays, and he sees "Enter a whole number from 0 to 999".
8. **Given** Luis opened the Beef empanada when it had 5 left and a customer then ordered 2, **When** Luis saves a stock of 10, **Then** nothing is saved, Luis sees "2 were ordered since you opened this. 3 left now.", and the stock field shows 3 for him to enter the count again.
9. **Given** the refusal in scenario 8, **When** Luis enters 10 again and saves, **Then** it is saved if no order or employee changed the stock in between.

---

### User Story 3 - Set or remove a seasonal end date (Story M3, Priority: P2)

The Pumpkin soup is only on during November. Elena sets its end date to 30 November. Customers see it through the 30th and not from 1 December. Next year she removes the end date, or sets a new one, and the soup is back.

**Why this priority**: Seasonal dishes are a few items a year. The menu works without end dates.

**Independent Test**: Set, change and remove end dates, then load the customer menu on the day before, on, and after the date in restaurant time, and search for the dish.

**Acceptance Scenarios**:

1. **Given** the Pumpkin soup has no end date, **When** Elena sets 30 Nov, **Then** the row shows "Ends 30 Nov" and the customer menu shows the soup through the end of 30 November in restaurant time.
2. **Given** the end date 30 Nov, **When** a customer loads the menu or searches "pumpkin" on 1 December, **Then** the soup does not show.
3. **Given** the soup's end date passed, **When** Elena removes the end date, **Then** the row shows "No end date" and the next customer menu load shows the soup again.
4. **Given** the soup's end date passed, **When** Elena sets a new end date of 31 Dec, **Then** the soup shows on the next customer menu load until the end of 31 December.
5. **Given** today is 29 Nov, **When** Elena sets an end date of 28 Nov, **Then** nothing is saved and she sees "Pick today or a later date".

---

### User Story 4 - Edit a dish and add new dishes (Story M4, Priority: P2)

The price of chicken goes up. Luis changes the Chicken casado from ₡4,500 to ₡4,800 and fixes a typo in its description. Later he adds a new dish, Gallo pinto, with its description, ingredients, price, tags and stock. Orders already placed keep their old names and prices.

**Why this priority**: Prices and dishes change a few times a month, not every hour. Until this exists, the setup script can still fill the menu.

**Independent Test**: Edit every field of a dish with valid and invalid values, add dishes, then open orders placed before the change on the staff board and the tracking page and check they did not change.

**Acceptance Scenarios**:

1. **Given** the Chicken casado costs ₡4,500, **When** Luis changes the price to 4800 and saves, **Then** the row shows ₡4,800 and the next customer menu load shows ₡4,800.
2. **Given** order #12 has 1 Chicken casado at ₡4,500 with the total ₡7,900, **When** Luis changes the price to ₡4,800 and the name to "Casado de pollo", **Then** #12 still shows "Chicken casado", ₡4,500 and ₡7,900 on the staff board and on its tracking page.
3. **Given** Maya has a Chicken casado at ₡4,500 in her cart, **When** Luis changes the price to ₡4,800 and Maya presses Place order, **Then** no order is created and she sees the new price, as customer ordering already requires.
4. **Given** Luis presses Add dish, **When** he enters "Gallo pinto", a description, the ingredients "rice, black beans, onion, cilantro", ₡2,500, the tags vegan and gluten free, and 20 left, and saves, **Then** the dish is listed on the admin page, it is on sale, and the next customer menu load shows it.
5. **Given** a dish called "Chicken casado" exists, **When** Luis tries to add or rename a dish to "chicken casado " or "Chícken Casado", **Then** nothing is saved and he sees "A dish with this name already exists".
6. **Given** the edit form, **When** Luis leaves the name, description or ingredients empty, enters a price of 0, a fraction or text, or picks both "nut free" and "Contains nuts", **Then** nothing is saved, everything he typed stays in the form, and each problem is named next to its field.
7. **Given** the Add dish form, **When** Luis saves without answering Yes or No for "Contains nuts", **Then** nothing is saved and he sees "Choose Yes or No for Contains nuts".
8. **Given** the Gallo pinto has no warning, **When** Luis sets "Contains nuts" and saves, **Then** the next customer menu load shows "Contains nuts" on it.
9. **Given** the Tres leches has the "Contains nuts" warning, **When** Luis clears it and saves, **Then** he sees "Remove Contains nuts from Tres leches?" with Remove and Keep warning. **When** he presses Remove, **Then** the warning is cleared. **When** he presses Keep warning instead, **Then** nothing is saved and the form keeps his other changes.
10. **Given** Maya has the Tres leches in her cart, **When** Luis adds "Contains nuts" to it, or renames it "Tres leches de coco", or removes its "gluten free" tag, and Maya then presses Place order, **Then** no order is created and Maya sees each change listed ("Tres leches now contains nuts", "now called Tres leches de coco", "no longer gluten free") and must press Place order again.
11. **Given** Maya has the Gallo pinto in her cart, **When** Luis changes only its description or ingredients, adds the "vegetarian" tag, or adds or removes "spicy", and Maya presses Place order, **Then** the order is accepted as usual.
12. **Given** the Add dish form, **When** Luis picks "vegan", **Then** "vegetarian" is checked too. **When** a dish with vegan but not vegetarian is sent anyway, **Then** nothing is saved and he sees "A vegan dish is also vegetarian".
13. **Given** the Gallo pinto is vegan and vegetarian, **When** Luis clears "vegetarian", **Then** he sees "Remove vegan as well?". **When** he confirms, **Then** both tags are removed when he saves. **When** he declines, **Then** both tags stay checked.
14. **Given** Luis types `<b>Hot</b>` in a description, **When** a customer loads the menu, **Then** the description shows those characters as plain text.

---

### User Story 5 - See who changed a dish, and edit safely at the same time (Story M5, Priority: P1)

Elena wonders why the Iced tea went up. She opens its history and sees "Price ₡1,000 → ₡1,200, Luis, 29 Nov 11:10". Another day, Luis and Elena both open the Fish casado. Elena sets the stock to 0 first. When Luis saves a new price, his change is refused, he sees what Elena did, and his typed price stays in the form so he can save it again on purpose.

**Why this priority**: A lost price or stock change means wrong orders. The change history is the only way to answer "who did this?".

**Independent Test**: Make every kind of change and check each one is in the dish history with the employee and the time. Send two changes on the same dish version at the same moment 100 times and check that exactly one is saved each time and the other person sees it.

**Acceptance Scenarios**:

1. **Given** Luis changed the Iced tea price from ₡1,000 to ₡1,200 at 11:10, **When** anyone opens the Iced tea history, **Then** they see "Price ₡1,000 → ₡1,200, Luis, 11:10".
2. **Given** Luis added the Gallo pinto at 09:30, **When** anyone opens its history, **Then** the first entry is "Added, Luis, 09:30".
3. **Given** Luis marked a dish sold out, set its stock and its end date, **When** anyone opens its history, **Then** each change has its own entry with the old value, the new value, the employee and the time.
4. **Given** Luis and Elena both opened the Fish casado at the same version, **When** Elena saves stock 0 and Luis then saves a price of ₡5,200, **Then** only Elena's change is saved, and Luis sees "Elena changed this dish at 12:41: stock 8 → 0", the current values, and his typed price still in the form.
5. **Given** the conflict in scenario 4, **When** Luis saves his price again, **Then** it is checked again on the current version and saved if no one changed the dish in between.
6. **Given** Luis and Elena both press Mark sold out on the same dish at the same moment, **When** both answers arrive, **Then** the dish is marked once, the history has one entry, and the other person sees "Elena already marked it sold out at 12:41".
7. **Given** Luis and Elena both add a dish named "Gallo pinto" at the same moment, **When** both answers arrive, **Then** exactly one Gallo pinto exists, and the other person sees that the name is taken, with their form kept.
8. **Given** Luis opens the Iced tea and changes its price from ₡1,000 to ₡1,200 and its description in one save at 11:10, **When** anyone opens its history, **Then** there are two entries, "Price ₡1,000 → ₡1,200, Luis, 11:10" and one for the description, with the same employee and time, and the dish has one new version.
9. **Given** the Pumpkin soup's end date 27 Nov has passed, **When** Luis changes only its price and saves, **Then** the price is saved, the end date stays 27 Nov, and no "Pick today or a later date" message shows.
10. **Given** Luis opened the Beef empanada with 5 left and a customer then ordered 2, **When** Luis changes only its description and saves, **Then** the description is saved and the stock stays at 3.
11. **Given** Luis opens the edit form and changes nothing, **When** he presses Save, **Then** nothing is sent, no history entry is written and the dish version stays the same.

---

### User Story 6 - Add, replace or remove a dish photo (Story M6, Priority: P3)

Elena takes a photo of the new Gallo pinto with her phone. She opens the dish's edit form, picks the photo, sees it in the form and saves. The phone's photo is 4000 px wide and 3 MB, so the browser makes it 1200 px wide before it is sent. Maya refreshes the customer menu and sees the photo on the Gallo pinto. A month later Elena replaces it with a better one, and when the dish changes she removes it.

**Why this priority**: Customers can order without photos, and every other story works without them. Photos make the menu easier to read, so they come after the stories that keep orders right.

**Independent Test**: Add, replace and remove photos on a dish with large, small, wrong-type and too-big files, save a photo on an old version, then reload the customer menu and read the dish history.

**Acceptance Scenarios**:

1. **Given** the Gallo pinto has no photo, **When** Elena opens its edit form, picks a JPEG 4000 px wide and saves, **Then** the browser sends a photo 1200 px wide with the same proportions, the form shows the photo, the dish has one new version, and its history has "Photo added, Elena, 10:05".
2. **Given** the Gallo pinto has a photo, **When** Elena picks another photo and saves, **Then** the new photo takes the old one's place, the dish still has one photo, and the history has "Photo replaced, Elena, {time}".
3. **Given** the Gallo pinto has a photo, **When** Elena presses Remove photo and saves, **Then** the dish has no photo, the history has "Photo removed, Elena, {time}", and the next customer menu load shows the dish with no photo.
4. **Given** Elena picks a PNG 800 px wide, **When** she saves, **Then** it is sent 800 px wide, not made bigger.
5. **Given** the edit form, **When** Elena picks a GIF, a PDF, or a text file renamed `photo.jpg`, **Then** nothing is sent or saved, the old photo stays, and she sees "Use a JPEG, PNG or WebP photo under 1 MB." next to the photo field.
6. **Given** Elena picks a PNG that is still over 1 MB after it is made 1200 px wide, **When** she saves, **Then** nothing is saved and she sees "Use a JPEG, PNG or WebP photo under 1 MB.". **When** a request reaches the server with a photo over 1 MB or whose content is not JPEG, PNG or WebP, **Then** the server saves nothing and answers with the same refusal.
7. **Given** Elena changes the price and picks a new photo, **When** she saves once, **Then** the dish has one new version and the history has two entries, one for the price and "Photo added", with the same employee and time.
8. **Given** Luis and Elena both opened the Gallo pinto at the same version, **When** Luis saves a new price and Elena then saves a new photo, **Then** only Luis's change is saved, Elena sees "Luis changed this dish at 10:04: price ₡2,500 → ₡2,700" and the current values, the photo she picked stays in the form, nothing is resent on its own, and saving again saves the photo if no one changed the dish in between.
9. **Given** Maya loaded the customer menu before Elena added the photo, **When** Maya refreshes the menu, **Then** she sees the new photo on the Gallo pinto, loaded from Mesa Tica's own server, with "Gallo pinto" as its text for screen readers.
10. **Given** the Chicken casado has no photo, **When** a customer loads the menu, **Then** its card shows the designed placeholder from 001 FR-A1-12, in the same photo frame (changed on 2026-12-01 by 001 T298).
11. **Given** Maya has the Gallo pinto in her cart, **When** Elena adds, replaces or removes its photo and Maya presses Place order, **Then** the order is accepted as usual.

---

### Edge Cases

- **Sign-in ends while a change is on its way**: the change is refused, nothing is saved, the sign-in screen shows, and the change is not resent on its own after signing in again.
- **A dish in an open order is renamed, repriced or ended**: the order keeps the name and price it was placed with on the board and the tracking page.
- **Stock set to 0 while customers have the dish in their cart**: their next Place order is refused with "sold out", as customer ordering requires. Placed orders are not changed or cancelled.
- **Stock lowered under what is in a customer's cart**: their next Place order is refused and the line is set to what is left, as customer ordering requires.
- **Back in stock on a dish whose end date passed**: the sold-out mark is cleared, but customers still do not see the dish until the end date is removed or moved. The row says "Ended {date} · hidden from customers".
- **End date set to today**: customers see the dish until the end of today in restaurant time, and not from tomorrow.
- **No dishes at all**: the page says "No dishes yet" with an Add dish control, not a blank page.
- **The list cannot load**: "The menu could not load" with a Try again control.
- **Updates stop while the page is open**: the last list stays with "Updates stopped. Last update {time}", the same as the staff board, and clears after the next update that works.
- **The dish changes while its form is open**: the form keeps what the employee typed. The save is checked against the version the form was opened on.
- **Editing a dish whose end date passed**: a save that leaves the end date alone keeps it and is not refused for it. Only setting or changing the end date to a past day is refused.
- **Very long text**: the name takes up to 60 characters and the description up to 300, each with a count of what is left.
- **Price typed with a symbol or commas** ("₡4,800", "4,800"): accepted as 4800. Any other character is refused.
- **A removed employee's changes**: their name stays in the dish history.
- **Two browser tabs**: a save in one tab shows in the other within 5 seconds, and a save from a stale tab is a conflict like any other.
- **A photo taken sideways on a phone**: it shows the right way up in the form and on the customer menu.
- **A photo narrower than 1200 px**: it is sent at its own width, never made bigger.
- **A photo picked, then the form closed with Cancel**: nothing is sent and the old photo stays.
- **A photo that can't load on the customer menu**: the placeholder from 001 FR-A1-12 takes its place, and the card still shows the dish name, price and Add (changed on 2026-12-01 by 001 T298).

## Requirements *(mandatory)*

Every requirement names its story. All of M1 to M5 are new stories from the approved Project 3 addition "a menu admin page for staff". M6 comes from the dish photo addition approved on 2026-12-01.

### Functional Requirements

#### M1. Sign in and see the whole menu

- **FR-M1-01**: The system shall give the menu admin page the same sign-in as the staff board, so an employee signed in on one is signed in on the other.
- **FR-M1-02**: The system shall refuse every menu admin request without a valid sign-in, including an ended sign-in and a removed employee, return no dish data, save nothing and show the sign-in screen.
- **FR-M1-10**: The system shall refuse a staff change sent from another website, even with a valid sign-in.
- **FR-M1-03**: The system shall give every signed-in employee the same menu admin permissions.
- **FR-M1-04**: The system shall offer a link from the staff board to the menu admin page and back.
- **FR-M1-05**: The system shall list every dish on the menu admin page, including sold-out dishes and dishes whose end date has passed, in name order.
- **FR-M1-06**: The system shall show for each dish its name, description, ingredients, price in the form ₡4,500, tags, whether it has the "Contains nuts" warning, how many are left, whether it is sold out and why (marked by staff, 0 left, or both), and its end date or "No end date".
- **FR-M1-07**: The system shall mark a dish whose end date has passed as "Ended {date} · hidden from customers".
- **FR-M1-08**: The system shall show changes made by other employees and stock taken by orders on an open menu admin page within 5 seconds, without staff action.
- **FR-M1-09**: The system shall, when an update fails or takes more than 5 seconds, keep the last list on screen and show "Updates stopped" with the time of the last successful update, and clear it only after the next successful update.

#### M2. Sold out and stock

- **FR-M2-01**: The system shall let staff mark a dish sold out, and shall leave its stock count unchanged when they do.
- **FR-M2-02**: The system shall let staff mark a sold-out dish back in stock, which clears the sold-out mark.
- **FR-M2-03**: The system shall, when Back in stock is pressed on a dish with 0 left, ask for a stock count from 1 to 999 in the same step, and shall not clear the mark until one is saved.
- **FR-M2-04**: The system shall let staff set how many of a dish are left, as a whole number from 0 to 999.
- **FR-M2-05**: The system shall refuse a stock count that is negative, a fraction, text, empty or above 999, save nothing, and show "Enter a whole number from 0 to 999".
- **FR-M2-06**: The system shall treat a dish with 0 left as sold out for customers without any staff action.
- **FR-M2-07**: The system shall not clear a sold-out mark when staff set the stock above 0, and shall tell them "Still marked sold out. Press Back in stock to sell it."
- **FR-M2-08**: The system shall, for a save that changes the stock, accept the new count only when the stock left is still the count the employee loaded, and shall refuse it when an order or another employee changed the stock since.
- **FR-M2-09**: The system shall, when it refuses a stock count because orders took some, save nothing and show how many were ordered since and how many are left now ("2 were ordered since you opened this. 3 left now.").

#### M3. Seasonal end dates

- **FR-M3-01**: The system shall let staff set an end date on any dish, as a calendar day of today or later in restaurant time.
- **FR-M3-02**: The system shall refuse a save that sets or changes an end date to a day before today in restaurant time, save nothing, and show "Pick today or a later date". An end date the save leaves unchanged is not checked again.
- **FR-M3-03**: The system shall let staff change or remove a dish's end date, including after the date has passed.
- **FR-M3-04**: The system shall show a dish to customers through the end of its end date in restaurant time and shall not show it in the customer menu or search from the next day on.
- **FR-M3-05**: The system shall show a dish to customers again on the next menu load after its end date is removed or moved to today or later.

#### M4. Edit a dish and add new dishes

- **FR-M4-01**: The system shall let staff change a dish's name, description, ingredients, price and tags.
- **FR-M4-02**: The system shall let staff add a new dish with a name, description, ingredients, price, tags, the "Contains nuts" warning or not, a stock count and an optional end date.
- **FR-M4-03**: The system shall start a new dish on sale, with no sold-out mark.
- **FR-M4-04**: The system shall require a name of 1 to 60 characters and a description of 1 to 300 characters, neither only spaces, and shall ignore spaces at the start and end.
- **FR-M4-05**: The system shall refuse a name that matches another dish's name when case, accents and spaces at the start and end are ignored, save nothing, and show "A dish with this name already exists".
- **FR-M4-06**: The system shall require at least one ingredient, each 1 to 40 characters, and shall use them for the customer ingredient search.
- **FR-M4-07**: The system shall require a price in whole colones from 1 to 999,999, accept it with or without "₡" and thousands commas, and refuse 0, negatives, fractions and any other text.
- **FR-M4-08**: The system shall let staff pick tags only from the set vegan, vegetarian, gluten free, spicy, nut free.
- **FR-M4-09**: The system shall refuse a dish that has both the "nut free" tag and the "Contains nuts" warning, save nothing, and say why.
- **FR-M4-10**: The system shall let staff set and clear the "Contains nuts" warning on any dish.
- **FR-M4-14**: The system shall require an explicit Yes or No for "Contains nuts" when a dish is added, and refuse the dish without one, saving nothing.
- **FR-M4-15**: The system shall ask "Remove Contains nuts from {dish}?" with Remove and Keep warning before it saves a change that clears the warning, and shall save nothing when the employee presses Keep warning.
- **FR-M4-18**: The system shall refuse a dish tagged "vegan" without the "vegetarian" tag, save nothing, and show "A vegan dish is also vegetarian".
- **FR-M4-19**: The system shall check "vegetarian" when staff pick "vegan", and shall ask "Remove vegan as well?" when staff clear "vegetarian" on a vegan dish, removing both if they confirm and keeping both if they decline.
- **FR-M4-16**: The system shall, for a customer submission not already accepted, refuse it when, since the customer added a dish to the cart, that dish got the "Contains nuts" warning, was renamed, or lost any of the tags vegan, vegetarian, gluten free or nut free, and shall list each of these changes with the other menu changes and require the customer to press Place order again.
- **FR-M4-17**: The system shall not refuse a customer submission because a dish's description or ingredients changed, a tag was added, or the "spicy" tag was added or removed.
- **FR-M4-11**: The system shall, when it refuses a save, keep everything the employee typed in the form and name each problem next to its field.
- **FR-M4-12**: The system shall show text staff type (names, descriptions, ingredients) to customers and staff as plain text, never as page code.
- **FR-M4-13**: The system shall not offer a way to delete a dish.

#### M5. Change history and edits at the same time

- **FR-M5-12**: The system shall save and check only the fields a save changes, and shall leave every other field as it is stored.
- **FR-M5-13**: The system shall give a dish one new version per save, however many fields the save changes.
- **FR-M5-14**: The system shall send nothing, write no history and keep the dish version when the employee saves without changing any field.
- **FR-M5-01**: The system shall record one history entry for every field a save changes, each with the field changed, the old value, the new value, the employee who made it (taken from their sign-in) and the time.
- **FR-M5-02**: The system shall record a new dish as an "Added" entry with the employee and the time.
- **FR-M5-03**: The system shall show a dish's history on the menu admin page, newest first, with times in restaurant time.
- **FR-M5-04**: The system shall keep a removed employee's name in the history of the dishes they changed.
- **FR-M5-05**: The system shall not change any placed order's dish names, prices, quantities, totals or status when a dish is changed, marked sold out, given a new stock count or an end date.
- **FR-M5-06**: The system shall show a saved change to customers on their next menu load, and shall not need a customer action other than loading the menu.
- **FR-M5-07**: The system shall accept a dish change only when it is based on the dish's current version, and give the dish a new version with each saved staff change.
- **FR-M5-08**: The system shall, when two changes on the same dish version arrive at the same time, save exactly one.
- **FR-M5-09**: The system shall, when it refuses a change because the dish changed first, save nothing, show the dish's current values, and say who changed it, what changed and when.
- **FR-M5-10**: The system shall keep the refused change in the form after a conflict, shall not resend it on its own, and shall check it again on the current version when the employee saves again.
- **FR-M5-11**: The system shall create exactly one dish when two new dishes with the same name arrive at the same time, and show the other employee that the name is taken, with their form kept.

#### M6. Dish photos

- **FR-M6-01**: The system shall let staff add a photo to a dish, replace it or remove it from the dish's edit form.
- **FR-M6-02**: The system shall not keep more than one photo per dish.
- **FR-M6-03**: The system shall accept a photo only when its content is JPEG, PNG or WebP.
- **FR-M6-04**: The system shall, in the browser, make a photo wider than 1200 px exactly 1200 px wide, keeping its proportions, before it is sent, and shall not send a photo wider than 1200 px.
- **FR-M6-05**: The system shall not make a photo narrower than 1200 px any bigger.
- **FR-M6-06**: The system shall refuse a photo over 1 MB (1,048,576 bytes), or whose content is not JPEG, PNG or WebP, save nothing, keep the old photo, and show "Use a JPEG, PNG or WebP photo under 1 MB." next to the photo field.
- **FR-M6-07**: The system shall save a photo change like any other dish change: one history entry ("Photo added", "Photo replaced" or "Photo removed") with the employee and the time, and one new dish version for the save, whatever other fields the save changes.
- **FR-M6-08**: The system shall refuse a photo change based on an old dish version with the same conflict as any other field (FR-M5-07 to FR-M5-10), save nothing, keep the picked photo in the form, and not resend it on its own.
- **FR-M6-09**: The system shall show a dish's current photo on the customer menu from the next menu load after the change is saved.
- **FR-M6-10**: The system shall show the designed placeholder from 001 FR-A1-12, in the same photo frame, for a dish without a photo.
- **FR-M6-11**: The system shall keep photos on its own server and shall not load a photo from another site.
- **FR-M6-12**: The system shall give every photo the dish name as its text for screen readers, on the customer menu and in the edit form.
- **FR-M6-13**: The system shall not refuse a customer submission because a dish's photo was added, replaced or removed.

#### Accessibility on the menu admin page

- **FR-AX-01**: The system shall let every action on the menu admin page (open a dish, edit each field, pick tags, mark sold out, back in stock, set stock, set and remove an end date, add, replace and remove a photo, add a dish, save, open the history, go back to the board) be done with a keyboard alone, with visible focus.
- **FR-AX-02**: The system shall give every field a visible label and name each refused field in text next to it, linked to the field for screen readers.
- **FR-AX-03**: The system shall announce to screen readers, without a page load, a saved change, a refused change, a conflict message, the "Still marked sold out" note, and the "Updates stopped" warning and its clearing.
- **FR-AX-04**: The system shall show sold out, ended, "Contains nuts" and each tag in text, not by color alone.

### Screen States (menu admin page `/staff/menu`)

| State | What staff see |
|---|---|
| Sign in | The staff sign-in screen, the same as the board's. |
| Sign-in ended | The sign-in screen with "Your sign-in ended. Sign in again." |
| Loading | A loading message in place of the list. |
| List error | "The menu could not load" and a Try again control. |
| No dishes | "No dishes yet" and an Add dish control. |
| List | Every dish in name order with name, description, ingredients, price, tags, "Contains nuts", stock, sold-out state and end date, plus "Last update {time}" and Add dish. |
| On sale | "On sale · {n} left" and Mark sold out. |
| Sold out, marked | "Sold out · marked by staff · {n} left" and Back in stock. |
| Sold out, 0 left | "Sold out · 0 left" and a stock field. |
| Ended | "Ended {date} · hidden from customers" with Change end date and Remove end date. |
| Stale | The last list kept, with "Updates stopped. Last update {time}". |
| Edit form | Labelled fields with the current values, character counts for name and description, the photo field ("No photo" and Add photo when the dish has none), Save and Cancel. |
| Add form | The same fields, empty, with Add dish and Cancel. |
| Back in stock, 0 left | "How many are left?" with a stock field (1 to 999), Save and Cancel. |
| Saving | Save off and "Saving…". |
| Saved | "Saved" and the updated row. |
| Refused | The form kept, with each problem next to its field (for example "Enter a whole number from 0 to 999", "A dish with this name already exists", "Pick today or a later date"). |
| Stock changed by orders | "{n} were ordered since you opened this. {m} left now." with the stock field set to {m}. |
| Remove nuts warning | "Remove Contains nuts from {dish}?" with Remove and Keep warning. |
| Remove vegan too | "Remove vegan as well?" with Remove both and Keep both. |
| Still marked sold out | "Still marked sold out. Press Back in stock to sell it." |
| Conflict | "{Name} changed this dish at {time}: {what changed}", the current values, and the employee's typed values kept in the form. |
| History | Each change with the field, old value → new value, employee and time, newest first, starting from "Added". |
| Photo | In the edit form, the dish's photo with the dish name as its text for screen readers, Replace photo and Remove photo. |
| Preparing photo | "Preparing photo…" in the photo field while the browser makes the photo smaller, with Save off. |
| Photo not saved yet | The picked photo, or "No photo" after Remove photo, with "Not saved yet. Press Save to keep this photo change." and Undo photo change. |
| Photo refused | "Use a JPEG, PNG or WebP photo under 1 MB." next to the photo field, with the old photo kept. |

The customer menu (`/`, from `specs/001-customer-ordering`) gets one state from M6:

| State | What customers see |
|---|---|
| Dish with photo | The dish card with its photo above the name, the dish name as the photo's text for screen readers. A dish without a photo is 001's "Dish without photo" state. |

All states are designed for desktop (1280 px) first and then phone (390 px), as the constitution requires.

### Baseline Changes

None. This feature takes nothing away from one-pagers A, B or C. One-pager A left menu maintenance to a separate tool; this feature is that tool, approved as a Project 3 addition on 2026-11-28.

### Key Entities

- **Dish**: from customer ordering. Name, description, ingredients, price in whole colones, filter tags (a vegan dish always also has vegetarian, and a dish with "Contains nuts" never has nut free), "Contains nuts" mark, sold-out mark, stock left, optional end date, an optional photo, and a version that changes with each saved staff change.
- **Dish photo**: the picture of one dish, JPEG, PNG or WebP, at most 1200 px wide and 1 MB, kept by Mesa Tica's own server. A replaced or removed photo is not kept.
- **Dish change**: one changed field from a staff save, including the photo. Which dish, the field, the old value, the new value, the employee, the time and the dish version the save created. One save that changes several fields writes several changes with the same version, employee and time. A new dish gets one "Added" change.
- **Employee**: from staff orders. The name shown in the history comes from here.
- **Order line**: from customer ordering. Keeps the dish name and price from when the order was accepted, so dish changes never reach it.
- **Cart line**: from customer ordering, kept on the customer's device. Besides the price the customer saw, it keeps the name, the "Contains nuts" warning and the diet tags they saw, so a submission can be checked against FR-M4-16.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 10 staff signed in and a menu of 100 dishes on connections of at least 10 Mbps, 95% of menu admin page loads finish within 2 seconds.
- **SC-002**: In automated access tests, 100% of menu admin requests without a valid sign-in, with an ended sign-in, or from a removed employee get no dish data and change nothing.
- **SC-003**: In 100 tests where two employees change the same dish version at the same moment, exactly one change is saved each time, the other sees who changed what and when, and nothing is resent on its own.
- **SC-004**: In 100% of tests, a saved dish change shows on the very next customer menu load.
- **SC-005**: In 100% of tests, no change to a dish (name, price, stock, sold out, end date, photo) changes any order placed before it, on the staff board or the tracking page.
- **SC-006**: In 100% of tests, every saved dish change appears in that dish's history with the old value, the new value, the employee and the time.
- **SC-007**: A dish with 0 left shows as sold out on the next customer menu load in 100% of tests, with no other staff action.
- **SC-008**: From the dish list, marking a dish sold out or back in stock (with stock above 0) takes one action and no form.
- **SC-009**: In 100 tests where an order takes some of a dish while an employee is typing its stock count, the typed count is never saved over the order, and the employee sees the new count every time.
- **SC-010**: In 100% of tests, the "Contains nuts" warning is never cleared without the Remove confirmation, and no dish is added without a Yes or No for it.
- **SC-011**: In 100% of stale-cart tests, no order is accepted for a dish that got "Contains nuts", was renamed, or lost a diet tag after the customer added it, until the customer has seen the change listed.
- **SC-012**: In 100% of tests, a saved photo change (added, replaced or removed) shows on the very next customer menu load, and no photo is ever loaded from another site.
- **SC-013**: In 100% of tests, a photo over 1 MB or whose content is not JPEG, PNG or WebP is refused with "Use a JPEG, PNG or WebP photo under 1 MB." and nothing is saved, and every photo the browser sends is at most 1200 px wide.

## Assumptions

- M1 to M5 are new story numbers. Customer ordering's FR-A5-09 already says staff correct stock by hand on this page after a cancel.
- The constitution's approved addition names sold out, stock, end date, name, price and new dishes. Editing the description, ingredients and tags adds to it, which the constitution allows.
- Sign-in, the 8-hour limit, the wrong sign-in limit, Sign out and removing an employee all come from staff orders (`specs/002-staff-orders`) and are not repeated here.
- The admin page path `/staff/menu` is part of the staff side; the plan may move it.
- Stock counts are whole portions from 0 to 999. There is no "unlimited" stock.
- A stock change made by an order (customer ordering FR-A5-04) is not a staff change: it does not give the dish a new version and does not appear in the dish history. It does refuse a stock count typed before it (FR-M2-08), but not a change to other fields.
- To take a dish off the menu for good, staff set its end date to today. Deleting dishes is out of scope, so a dish name stays taken.
- Menu sections or categories and the order of dishes on the customer menu are out of scope.
- A photo is added from a dish's edit form, so a new dish gets its photo after it is added, not in the Add dish form.
- "1 MB" is 1,048,576 bytes, the size of the photo file itself.
- The photo's size and type are checked by the server; its width is made in the browser (FR-M6-04) and is not checked again by the server.
- Order lines keep no photo, so a photo change never reaches a placed order (FR-M5-05).
- FR-M4-16 and FR-M4-17 are also in customer ordering (`specs/001-customer-ordering/spec.md`: FR-A3-10, FR-A3-27, the Cart entity, A3 scenario 8 and SC-009), so its tests cover them too.
- The seed menu from setup follows FR-M4-18 too: every vegan dish is also tagged vegetarian.
- Customers do not see menu changes live; the customer menu page only asks the server when it loads or when the customer acts, as in Project 2.
