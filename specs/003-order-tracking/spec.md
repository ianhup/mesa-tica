# Feature Specification: Order Tracking

**Feature Branch**: `02-spec-tracking`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Order tracking for Mesa Tica. This is one-pager C (docs/project2/context/one-pagers/C.md) and stories C1 to C3. A customer opens the private link from their confirmation and follows the order until pickup. What I want: The private link opens only that order, with no sign-in. A wrong or broken link shows no order at all. The page shows the order number, the items and quantities, the total, the time it was placed and the status. The status updates on its own, with the time of the last check. If updates stop, the page says updates are unavailable, so an old status never looks current. Each status says what it means. Ready shows the pickup instructions and that payment is at pickup. Cancelled shows the reason the staff wrote and the restaurant's contact. The page never shows staff names. When the order is Ready, the customer can tap "I got it". It only confirms; staff still mark the order Collected. Once the order is Ready or Collected, the customer can send a short problem note, for example if something was missing. When staff mark it handled, the page says "The restaurant has seen your note". The link keeps working after the order is Collected or Cancelled. Write every requirement as "The system shall" or "The system shall not"."

**Baseline**: One-pager C (`docs/project2/context/one-pagers/C.md`), the diagrams `C1-open-tracking-link`, `C2-follow-status` and `C3-ready-or-cancelled` with their **Not drawn** lists in `docs/project2/diagrams/README.md`, the tracking rows in `docs/project2/prompts/one-shot-brief.md`, and the Project 3 additions approved in the constitution on 2026-11-28.

## Stories in this feature

| Story | Title | Source |
|---|---|---|
| C1 | Open the order from its tracking link | Baseline, one-pager C |
| C2 | Follow the status automatically | Baseline, one-pager C |
| C3 | Know what to do when Ready or Cancelled | Baseline, one-pager C |
| C4 | Tap "I got it" | New (approved Project 3 addition) |
| C5 | Send a problem note | New (approved Project 3 addition) |

## Clarifications

### Session 2026-11-29

- Q: Should the tracking page show when the order reached its current status, for example "Ready since 11:25" or "Cancelled at 11:40"? → A: Yes, the time of the current status only: "Preparing since {time}", "Ready since {time}", "Collected at {time}", "Cancelled at {time}". Received shows just the time placed. No full timeline and no staff names.
- Q: When Helen comes back to a tracking page that sat in the background (for example after her phone locked), what should the page show before its first new check returns? → A: It checks right away; if the last successful check is more than 5 seconds old, it shows "Updates unavailable. Last checked {time}" until a new check works.
- Q: While the "Updates unavailable" warning is showing, should the "I got it" button and the note's Send control still work? → A: Yes, both keep working. If one cannot reach the restaurant, the page shows "Not sent. Try again." and keeps the button or the typed text.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open the order from its tracking link (Story C1, Priority: P1)

Helen pasted her tracking link into a phone note when she ordered. She opens it in the browser, with no app and no sign-in. She sees order #12, placed at 11:02: 1 × Chicken casado, 1 × Cheese empanada, 2 × Iced tea, total ₡7,900, status Received. She knows it is her order. If the link is wrong or cut short, she sees that the link is not valid and no order at all.

**Why this priority**: Everything else on the page depends on opening the right order, and only that order.

**Independent Test**: Seed orders, open each one's link and compare every field with the stored order. Then try a missing token, a random token, a token with one character changed, a cut-short token and an order number, and check that each one returns no order data.

**Acceptance Scenarios**:

1. **Given** order #12 was placed at 11:02 with 1 Chicken casado, 1 Cheese empanada and 2 Iced tea, **When** Helen opens its tracking link, **Then** she sees #12, "Placed 11:02", each line as "1 × Chicken casado", the total ₡7,900 and the status Received, without signing in.
2. **Given** Helen's link with one character changed, cut short, or with no token, **When** she opens it, **Then** she sees "This link is not valid" and no order number, items, total, time or status.
3. **Given** order #12 exists, **When** someone opens the tracking page with "12" in place of the token, **Then** they see "This link is not valid" and no order data.
4. **Given** Helen has links for orders #12 and #15, **When** she opens the link for #12, **Then** she sees only #12 and nothing from #15.
5. **Given** Luis and Elena changed #12's status, **When** Helen opens the link, **Then** no staff name appears anywhere on the page or in what the page receives.
6. **Given** #12 was placed yesterday and is still Preparing, **When** Helen opens the link today, **Then** she sees "Placed Yesterday 20:55".

---

### User Story 2 - Follow the status automatically (Story C2, Priority: P1)

Helen leaves the page open while she gathers her things. When Luis marks the order Preparing, the page changes on its own and says the kitchen is working on her meal. The page shows when it last checked. When her phone loses signal, the page says updates are unavailable, so she does not take an old status for the current one. When the signal comes back, the page checks again, shows the current status and only then clears the warning.

**Why this priority**: Following the order without calling the restaurant is the reason the page exists.

**Independent Test**: Open the page, change the status from the staff side and time how long it takes to show. Then cut the connection, check the warning and the kept status, restore the connection and check that the current status shows and the warning clears only after a check that works.

**Acceptance Scenarios**:

1. **Given** Helen has #12 open at Received, **When** Luis moves #12 to Preparing, **Then** within 5 seconds the page shows Preparing and "The kitchen is working on your meal" without Helen doing anything.
2. **Given** the page is open, **When** a check works, **Then** the page shows "Last checked {time}", and the time moves forward with each check that works.
3. **Given** the page is open, **When** a check fails or takes more than 5 seconds, **Then** the page keeps the last status it had, marks it as possibly out of date, and shows "Updates unavailable. Last checked {time}".
4. **Given** the warning is showing and Luis moved #12 to Ready during the gap, **When** the connection comes back, **Then** within 5 seconds the page shows Ready and clears the warning, and not before that check works.
5. **Given** the warning is showing, **When** a check works but the next one fails again, **Then** the warning comes back with the new last checked time.
6. **Given** Helen's phone locked with the page showing Preparing and "Last checked 11:20:04", **When** she unlocks it at 11:31, **Then** the page shows "Updates unavailable. Last checked 11:20:04" at once, checks right away, and shows the current status and clears the warning only when that check works.

---

### User Story 3 - Know what to do when Ready or Cancelled (Story C3, Priority: P1)

Every status tells Helen what it means. Received and Preparing say the restaurant has the order and is working on it. When it is Ready, the page shows the pickup instructions, the order number and that she pays at pickup. If the restaurant cancels, she sees the reason Luis wrote and the restaurant's contact, so she can make other plans. The link keeps working after she collects the order or after it is cancelled.

**Why this priority**: Helen has to know whether to go to the counter or make other plans, and that decision is the outcome of the whole order.

**Independent Test**: Open the page for an order in each status and check the status text, the explanation, and that pickup instructions and the contact show only where they should. Open Collected and Cancelled links again days later and check they still show the order.

**Acceptance Scenarios**:

1. **Given** #12 is Received, **When** Helen looks at the page, **Then** she sees Received, "Placed 11:02" with no other status time, and "The restaurant has your order and will start it soon", and no pickup instructions.
2. **Given** #12 is Preparing, **When** Helen looks at the page, **Then** she sees Preparing, "Preparing since 11:10" and "The kitchen is working on your meal", and no pickup instructions.
3. **Given** #12 is Ready, **When** Helen looks at the page, **Then** she sees Ready, "Ready since 11:25", "Your order is ready for pickup", the order number #12 in large text, the restaurant's pickup instructions ("Collect at the Mesa Tica pickup counter. Show your order number and pay at collection.") and "Pay at pickup: ₡7,900".
4. **Given** Luis cancelled #12 with the reason "We ran out of fish today", **When** Helen looks at the page, **Then** she sees Cancelled, "Cancelled at 11:40", "The restaurant cancelled your order", the reason "We ran out of fish today" and the restaurant's contact, and no pickup instructions.
5. **Given** #12 is Collected, **When** Helen looks at the page, **Then** she sees Collected, "Collected at 11:50" and "You picked up your order. Enjoy your meal", with the number, items and total still shown.
6. **Given** #12 was collected or cancelled 3 days ago, **When** Helen opens the link, **Then** she still sees the order, its final status and, for a cancel, the reason and contact.
7. **Given** any status, **When** Helen looks at the page, **Then** the status is written in words, not shown by color alone.

---

### User Story 4 - Tap "I got it" (Story C4, new, Priority: P2)

Helen picks up her bag at the counter. On the page, while the order is Ready, she taps "I got it". The page thanks her and says the restaurant will mark it collected. The status stays Ready until Luis marks it Collected.

**Why this priority**: It closes the loop for staff, but tracking works without it.

**Independent Test**: Tap "I got it" on Ready orders and check that the tap is saved once with its time, the status does not change, the button disappears, and the tap is refused on every other status.

**Acceptance Scenarios**:

1. **Given** #12 is Ready, **When** Helen looks at the page, **Then** she sees an "I got it" button.
2. **Given** #12 is Received, Preparing, Collected or Cancelled, **When** Helen looks at the page, **Then** there is no "I got it" button.
3. **Given** #12 is Ready, **When** Helen taps "I got it" at 11:31, **Then** the page shows "Thanks. You said you got it at 11:31. The restaurant will mark it collected.", the button is gone, and the status stays Ready.
4. **Given** Helen tapped "I got it", **When** Luis marks #12 Collected, **Then** within 5 seconds the page shows Collected.
5. **Given** #12 is Ready, **When** Helen taps "I got it" twice quickly, or on two phones, **Then** one tap is saved, with the time of the first.
6. **Given** #12 is Ready and the connection is down, **When** Helen taps "I got it", **Then** the page says "Not sent. Try again." and the button stays.
7. **Given** #12 was cancelled while Helen's page still showed Ready, **When** she taps "I got it", **Then** nothing is saved and the page shows Cancelled with the reason.
8. **Given** the "Updates unavailable" warning shows with #12 last seen as Ready, **When** Helen taps "I got it" and the tap reaches the restaurant, **Then** it is saved and the page shows the thanks message; the warning stays until a status check works.

---

### User Story 5 - Send a problem note (Story C5, new, Priority: P2)

Helen gets home and the iced tea is missing. On the tracking page she writes "One iced tea was missing" and sends it. The page shows her note and that it was sent. When Luis marks it handled, the page says "The restaurant has seen your note".

**Why this priority**: It gives customers a way to report a problem without an account or a phone call, but tracking works without it.

**Independent Test**: Send notes on orders in each status and check they are accepted only for Ready and Collected, saved once, shown back to the customer, and that the "seen" message shows only after staff mark them handled, with no staff name.

**Acceptance Scenarios**:

1. **Given** #12 is Ready or Collected, **When** Helen looks at the page, **Then** she sees "Problem with your order?" and a note field with a Send control.
2. **Given** #12 is Received, Preparing or Cancelled, **When** Helen looks at the page, **Then** there is no note field.
3. **Given** #12 is Collected, **When** Helen sends "One iced tea was missing", **Then** the page shows her note, the time sent and "Sent. The restaurant will look at it."
4. **Given** Helen's note is not handled yet, **When** Luis marks it handled, **Then** within 5 seconds the page shows "The restaurant has seen your note", with no staff name and no reply text.
5. **Given** the note field, **When** Helen sends it empty, only spaces, or longer than 200 characters, **Then** nothing is sent and the page says what to fix; the field shows how many characters are left.
6. **Given** Helen pressed Send twice quickly, **When** the answers arrive, **Then** one note is saved.
7. **Given** the connection is down, **When** Helen presses Send, **Then** the page says "Not sent. Try again.", and her typed text stays in the field.
8. **Given** Helen already sent a note on #12, **When** she looks at the page again, **Then** she sees her note and its state, and no note field; a second note sent anyway is refused and nothing is saved.
9. **Given** #12 was marked Collected at 21:40 yesterday, **When** Helen opens the link today, **Then** there is no note field, and the page says "To report a problem, contact the restaurant: {contact}". At 23:59 yesterday the field was still there.

---

### Edge Cases

- **Opening the link with no connection**: the first check fails, so the page has no order to show. It says "Can't load your order right now. Trying again." and keeps checking. It never says "This link is not valid" because of a failed check.
- **Valid link, order cancelled before Helen first opens it**: the page opens straight on Cancelled with the reason and contact.
- **Status skips past what Helen saw**: if the order went from Preparing to Collected while the page was offline, the next check that works shows Collected. The page shows only the current status, not the steps in between.
- **A cancel reason with unusual text**: the reason shows exactly as staff wrote it, as plain text, never as formatting or a link.
- **A problem note with unusual text**: the note shows back as plain text, exactly as written.
- **Page in the background**: the phone or browser may pause checks while the page is hidden. On return the page treats a last check older than 5 seconds as stale (FR-C2-09), so a paused page never shows an old status as current.
- **Page left open for hours**: it keeps checking every 2 seconds and keeps showing the last checked time; a Collected or Cancelled order still shows its final status.
- **Two tabs or two phones with the same link**: both show the same order and status; an "I got it" or a note from one shows on the other within 5 seconds.
- **"I got it" after the order is Collected**: the button is gone; one sent anyway is refused and nothing is saved.
- **A note sent just as staff cancel a Ready order**: the note is refused if the order is already Cancelled when it arrives, and the page shows Cancelled.
- **A note sent while the order is Ready, then the order is Collected**: the note stays and keeps its handled state; the page shows it under Collected.
- **A note sent while the order is Ready, then the order is Cancelled**: the note still shows with its sent or seen state; only the note field is gone.
- **A tap or note sent while the page is stale, and the order already changed**: the restaurant checks the real status when it arrives; if the order is no longer Ready (or no longer open for notes), nothing is saved and the page shows the current status (FR-C4-05, FR-C5-03).
- **Note being typed at midnight**: if the order was collected the day before by the time Send arrives, the note is refused, the typed text stays visible so it can be copied, and the page shows the restaurant contact.
- **Ready order left uncollected past midnight**: the note window is tied to the day the order was marked Collected, not the day it was placed, so the field stays while the order is Ready.
- **Link shared with someone else**: anyone with the link sees the order, as the baseline allows; the page shows nothing that says who the customer is, because none is stored.
- **Restaurant closed**: tracking works at any hour.

## Requirements *(mandatory)*

Every requirement names its story. C4 and C5 are new stories from the approved Project 3 additions.

### Functional Requirements

#### C1. Open the order from its tracking link

- **FR-C1-01**: The system shall open the order's tracking page in a browser from its tracking link, with no sign-in, no account and no app install.
- **FR-C1-02**: The system shall show from a valid tracking link only the order that link belongs to.
- **FR-C1-03**: The system shall show for the order its number, each line's dish name and quantity (for example "2 × Iced tea"), the total, the time placed and the current status.
- **FR-C1-04**: The system shall show each line's dish name and the total as saved when the order was accepted, so later menu changes do not change them.
- **FR-C1-05**: The system shall show the time placed in restaurant time (America/Costa_Rica), as the time alone ("11:02") for today, "Yesterday 20:55" for yesterday, and the date and time ("27 Nov 20:55") for earlier days.
- **FR-C1-06**: The system shall, for a missing, unknown, changed or cut-short token, show "This link is not valid" and return no order data.
- **FR-C1-07**: The system shall not open any order from an order number, or from anything other than its full tracking token.
- **FR-C1-08**: The system shall give the same answer for every token that does not match an order, so the answer does not reveal whether an order exists.
- **FR-C1-09**: The system shall not show or send to the tracking page any staff name or any other staff detail.
- **FR-C1-10**: The system shall not show or send to the tracking page anything beyond what this feature lists: the order number, lines, total, time placed, status, the time of the current status, status explanation, cancellation reason, pickup instructions, restaurant contact, the "I got it" time and the customer's own notes with their sent and seen state.
- **FR-C1-11**: The system shall tell browsers not to keep a copy of the tracking page and not to pass the tracking link on to other sites.
- **FR-C1-12**: The system shall not load anything on the tracking page from other sites, such as scripts, fonts, images or analytics.
- **FR-C1-13**: The system shall not write tracking tokens to logs.
- **FR-C1-15**: The system shall show the time the order reached its current status, in the same format as the time placed: "Preparing since {time}", "Ready since {time}", "Collected at {time}" or "Cancelled at {time}"; for a Received order it shall show only the time placed, and it shall not show earlier status times.
- **FR-C1-14**: The system shall keep a tracking link working, with the order and its final status, after the order is Collected or Cancelled.

#### C2. Follow the status automatically

- **FR-C2-01**: The system shall check the order's status every 2 seconds while the tracking page is open, without customer action.
- **FR-C2-02**: The system shall show a saved staff status change on an open tracking page within 5 seconds.
- **FR-C2-03**: The system shall show the time of the last successful check, to the second, in restaurant time.
- **FR-C2-04**: The system shall count a check that fails or takes more than 5 seconds as failed.
- **FR-C2-05**: The system shall, when a check fails, keep the last status on screen, mark it as possibly out of date, and show "Updates unavailable. Last checked {time}".
- **FR-C2-06**: The system shall keep checking after a failed check, and when a check works, show the current order and status before it clears the warning.
- **FR-C2-07**: The system shall clear the "Updates unavailable" warning only after a successful check.
- **FR-C2-09**: The system shall, when the customer comes back to a tracking page that was in the background, check right away, and if the last successful check is more than 5 seconds old, show "Updates unavailable. Last checked {time}" until a check works.
- **FR-C2-10**: The system shall keep the "I got it" control and the note's Send control working while the "Updates unavailable" warning shows, as long as the last known status allows them.
- **FR-C2-08**: The system shall, when the first check after opening the link fails, show "Can't load your order right now. Trying again." and shall not show "This link is not valid" because of a failed check.

#### C3. Know what to do when Ready or Cancelled

- **FR-C3-01**: The system shall show each status in words with its explanation: Received, "The restaurant has your order and will start it soon"; Preparing, "The kitchen is working on your meal"; Ready, "Your order is ready for pickup"; Collected, "You picked up your order. Enjoy your meal"; Cancelled, "The restaurant cancelled your order".
- **FR-C3-02**: The system shall show for a Ready order the restaurant's pickup instructions, the order number in large text, and that payment of the total is at pickup.
- **FR-C3-03**: The system shall not show pickup instructions for a Received, Preparing, Collected or Cancelled order.
- **FR-C3-04**: The system shall show for a Cancelled order the reason staff wrote and the restaurant's contact.
- **FR-C3-05**: The system shall show a cancellation reason and a customer note as plain text, exactly as written.
- **FR-C3-06**: The system shall take the pickup instructions and contact from the restaurant's setup data.

#### C4. Tap "I got it" (new)

- **FR-C4-01**: The system shall offer an "I got it" control only while the order is Ready and the customer has not tapped it yet.
- **FR-C4-02**: The system shall save the time of the first "I got it" tap for an order, and keep that time for later taps.
- **FR-C4-03**: The system shall not change the order's status when the customer taps "I got it"; only staff mark an order Collected.
- **FR-C4-04**: The system shall, after the tap is saved, show "Thanks. You said you got it at {time}. The restaurant will mark it collected." and no longer offer the control.
- **FR-C4-05**: The system shall refuse an "I got it" tap on an order that is not Ready, save nothing, and show the current status.
- **FR-C4-06**: The system shall, when an "I got it" tap cannot reach the restaurant, say "Not sent. Try again." and keep the control.

#### C5. Send a problem note (new)

- **FR-C5-01**: The system shall offer a problem note field only while the order is Ready, or Collected until the end of the day it was marked Collected in restaurant time, and only if no note was sent on the order yet.
- **FR-C5-02**: The system shall accept a note of 1 to 200 characters that is not only spaces, show how many characters are left, and refuse any other note, saving nothing.
- **FR-C5-03**: The system shall refuse a note on an order that is Received, Preparing or Cancelled, or Collected on an earlier day in restaurant time, save nothing, and show the current status.
- **FR-C5-04**: The system shall save a note once, even when Send is pressed again or the same note is resent after a lost answer.
- **FR-C5-05**: The system shall allow one problem note per order, and refuse a second one, saving nothing.
- **FR-C5-11**: The system shall, once a Collected order's note window has ended and no note was sent, show "To report a problem, contact the restaurant: {contact}" in place of the note field.
- **FR-C5-06**: The system shall show the customer the note they sent on the order, with the time sent and "Sent. The restaurant will look at it." until it is handled.
- **FR-C5-07**: The system shall show "The restaurant has seen your note" within 5 seconds after staff mark the note handled.
- **FR-C5-08**: The system shall not show the customer who handled a note, when it was handled, or any reply text.
- **FR-C5-09**: The system shall, when a note cannot reach the restaurant, say "Not sent. Try again." and keep the typed text in the field.
- **FR-C5-10**: The system shall not ask for the customer's name, phone, email or any other personal detail with a note.

#### Accessibility on the tracking page

- **FR-AX-01**: The system shall let every action on the tracking page (read the order, tap "I got it", write and send a note, try again) be done with a keyboard alone, with visible focus.
- **FR-AX-02**: The system shall announce to screen readers, without a page load, a status change, the "Updates unavailable" warning and its clearing, a saved or refused "I got it", a sent or refused note, and "The restaurant has seen your note".
- **FR-AX-03**: The system shall show each status in words, not by color alone.

### Screen States (tracking page `/track/{token}`)

| State | What the customer sees |
|---|---|
| Loading | "Loading your order…" in place of the order. |
| Can't load | "Can't load your order right now. Trying again." No order data. |
| Link not valid | "This link is not valid" and a hint to check the link from the confirmation. No order data. |
| Received | Number, time placed, lines, total, "Received", "The restaurant has your order and will start it soon", "Last checked {time}". |
| Preparing | As Received, with "Preparing", "Preparing since {time}" and "The kitchen is working on your meal". |
| Ready | "Ready", "Ready since {time}", "Your order is ready for pickup", the number in large text, the pickup instructions, "Pay at pickup: {total}", "I got it", and the note field. |
| Ready, tapped | As Ready, with "Thanks. You said you got it at {time}. The restaurant will mark it collected." in place of the button. |
| Collected | "Collected", "Collected at {time}", "You picked up your order. Enjoy your meal", the order, and the note field. |
| Cancelled | "Cancelled", "Cancelled at {time}", "The restaurant cancelled your order", the reason, the restaurant contact, the order. No "I got it" and no note field; a note sent before the cancel still shows with its state. |
| Stale | The last status kept and marked as possibly out of date, with "Updates unavailable. Last checked {time}". "I got it" and Send stay available if the last status allows them. Also shown at once when the page comes back from the background with a last check older than 5 seconds. |
| Note form | "Problem with your order?", a field (1 to 200 characters, with a count) and Send. |
| Note refused | The field kept, with what to fix ("Write what went wrong" or "Keep it under 200 characters"). |
| Not sent | "Not sent. Try again.", the typed text or the button kept. |
| Note sent | The note, the time sent and "Sent. The restaurant will look at it." |
| Note seen | The note, the time sent and "The restaurant has seen your note". |
| Note window closed | On a Collected order from an earlier day with no note: "To report a problem, contact the restaurant: {contact}". |

All states are designed for desktop (1280 px) first and then phone (390 px), as the constitution requires.

### Baseline Changes

This feature keeps everything one-pager C and the C1 to C3 diagrams promise. It adds two things from the Project 3 additions the constitution approved; neither removes or weakens a baseline promise:

| Change | Approved | Reason |
|---|---|---|
| An "I got it" tap for the customer on a Ready order. It only confirms; staff still mark Collected. | Ian Hu Pacheco, 2026-11-28 (constitution, approved additions) | Staff see that the customer already has the order. |
| Problem notes on Ready and Collected orders, with "The restaurant has seen your note" once handled. The C3 diagram says Collected has "nothing left to do"; now it has the note field. | Ian Hu Pacheco, 2026-11-28 (constitution, approved additions); the "seen" message from the staff spec clarify, 2026-11-29 | A customer can report a missing item without an account or a call. |
| One note per order, and on a Collected order only until the end of the day it was collected (restaurant time). | Ian Hu Pacheco, 2026-11-29 (`/speckit-specify`, Q1 and Q2) | Matches "send one" in the constitution and the staff board's today-only Collected filter, so staff can still find the order. |

### Key Entities

- **Order**: from customer ordering. Number, tracking token, time placed, status, total, cancellation reason, and when the customer tapped "I got it".
- **Status change**: from staff order management. Only the time of the latest change is sent to the tracking page, never the employee or earlier changes.
- **Order line**: dish name and quantity saved when the order was accepted (price is not shown here).
- **Problem note**: a customer's note on one order. Text, time sent, and whether it is handled. Who handled it is saved for staff but never sent to the tracking page.
- **Restaurant**: setup data. Time zone, pickup instructions, contact.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 100 tracking pages open on working connections, 95% of saved staff status changes show on the customer's page within 5 seconds. (One-pager C, NFR 1)
- **SC-002**: In reconnection tests, the page shows the current status and clears the warning within 5 seconds after the connection comes back, in every test. (One-pager C, NFR 1)
- **SC-003**: At least 9 of 10 test users with basic smartphone skills say the current status and whether to go pick up the order within 15 seconds, without help. (One-pager C, NFR 2)
- **SC-004**: In access tests, 100% of missing, unknown, changed and cut-short tokens, and order numbers, return no order data. (One-pager C, NFR 3)
- **SC-005**: Every tracking token has at least 128 bits of randomness, and in 100% of tests no staff name appears in anything the tracking page receives.
- **SC-006**: In 100% of tests, the warning shows within 5 seconds after checks start failing, and is never cleared before a check that works.
- **SC-007**: In 100% of tests, an "I got it" tap never changes the status, and repeated taps or Sends save one tap and one note.
- **SC-008**: "The restaurant has seen your note" shows within 5 seconds after staff mark a note handled, in 95% of tests.

## Assumptions

- C4 and C5 are new story numbers for the approved Project 3 additions on the customer side. The staff side (seeing the tap, the problems list, marking notes handled) is in the staff order management feature (B4).
- The tracking link and its token are made by customer ordering (FR-A3-17). Recovering a lost link is out of scope.
- Anyone who has the link can see the order and use "I got it" and notes; the link is the only key, as the baseline says.
- A tracking link does not expire in this release.
- The tracking page shows dish names and quantities, not line prices; the total is shown. This keeps to "nothing more than C1 to C3 need".
- "I got it" cannot be undone by the customer.
- The pickup instructions and contact come from setup, with the demo values in the one-shot brief.
- Status comes from staff updates; the page does not predict preparation time and sends no notifications.
