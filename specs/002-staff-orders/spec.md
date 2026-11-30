# Feature Specification: Staff Order Management

**Feature Branch**: `02-spec-staff`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Staff order management for Mesa Tica. This is one-pager B (docs/project2/context/one-pagers/B.md) and stories B1 to B3. Staff sign in, see the orders, open one, and move it through its statuses. What I want: Staff sign in with a username and password made at setup. There is no sign-up and only one kind of staff. A sign-in lasts 8 hours. A wrong sign-in gives the same message whether the username exists or not. The board shows the orders grouped by status. The active orders (Received, Preparing, Ready) go oldest first. The Collected, Cancelled and All filters go newest first. New orders and changes from other staff show up on their own, with the time of the last update. If updates stop, the board says so. Opening an order shows its number, time, items, quantities, prices, total, status and who changed what and when. Staff move an order Received, Preparing, Ready, Collected, and can cancel it before Collected with a reason the customer will see. Collected and Cancelled are final. If two staff change the same order at the same time, only one change wins, and the other person sees what happened. When a customer taps "I got it", staff see it on the order. Staff still mark it Collected. Problem notes from customers go to a problems list with a badge. Staff mark each note handled. A command takes an employee off the staff. They can't sign in after that. Write every requirement as "The system shall" or "The system shall not"."

**Baseline**: One-pager B (`docs/project2/context/one-pagers/B.md`), the diagrams `B1-view-queue`, `B2-inspect-order` and `B3-update-status` with their **Not drawn** lists in `docs/project2/diagrams/README.md`, the staff sign-in design choice in `docs/project2/README.md`, and the Project 3 additions approved in the constitution on 2026-11-28.

## Stories in this feature

| Story | Title | Source |
|---|---|---|
| B1 | Sign in and view the order board | Baseline, one-pager B |
| B2 | Inspect an order | Baseline, one-pager B |
| B3 | Move an order through its statuses | Baseline, one-pager B |
| B4 | See customer pickups and problem notes | New (approved Project 3 addition) |
| B5 | Take an employee off the staff | New (approved Project 3 addition) |

## Clarifications

### Session 2026-11-29

- Q: When a staff member marks a problem note handled, should the customer see anything on their tracking page? → A: Yes. The tracking page shows "The restaurant has seen your note" once it is handled, with no staff name and no reply text.
- Q: What should each order card on the board show, beyond the number and the time it was placed? → A: Each line's dish name and quantity (for example "2 × Iced tea"), plus the total. Prices stay in the opened order.
- Q: Collected is final, so should Mark collected ask "Mark #12 collected?" before it saves, the way Cancel already asks for a reason? → A: Yes. A confirmation step ("Mark #12 collected?" with Confirm and Go back) comes before Collected is saved.
- Q: Should the system limit wrong sign-in attempts, and if so, by what? → A: Yes, by network address. After 10 wrong attempts from one address within 15 minutes, attempts from that address are refused for 15 minutes with "Too many tries. Wait 15 minutes.", the same message whether the username exists or not. Usernames are never locked.
- Q: When an active order was placed on an earlier day, how should its card show the time it was placed? → A: Time only for today's orders; the day and time for older ones ("Yesterday 20:55", "27 Nov 20:55").

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in and view the order board (Story B1, Priority: P1)

It is the lunch rush. Luis signs in on the counter computer with the username and password made at setup. He sees the board: one column each for Received, Preparing and Ready, oldest order first, so the kitchen works in the order customers arrived. New orders and changes made by Elena appear on their own. The board shows when it last updated, and warns him when updates stop.

**Why this priority**: Without the board, staff are back to handwritten tickets. Everything else in this feature starts here.

**Independent Test**: Seed orders in every status, sign in, and check the columns, the order inside each column, each filter, the last update time, the stale warning when the server stops answering, and that every staff action without a valid sign-in returns no data.

**Acceptance Scenarios**:

1. **Given** Luis's account was made at setup, **When** he signs in with the right username and password, **Then** he sees the board with the Received, Preparing and Ready columns and the time of the last update.
2. **Given** a wrong password for `luis`, or the username `nobody`, **When** someone tries to sign in, **Then** both attempts show the same message, "Wrong username or password", and no order data.
3. **Given** orders #12 (11:02), #13 (11:05) and #14 (11:09) are all Received, **When** Luis looks at the board, **Then** the Received column shows #12, #13, #14 in that order, and the #12 card reads "1 × Chicken casado, 1 × Cheese empanada, 2 × Iced tea" with the total ₡7,900.
4. **Given** Collected orders #12 (11:02) and #14 (11:09), **When** Luis picks the Collected filter, **Then** #14 shows before #12. The same newest-first order holds for the Cancelled and All filters.
5. **Given** order #9 was collected yesterday and order #10 from yesterday is still Preparing, **When** Luis opens the board today, **Then** #10 shows in the Preparing column and under All with "Yesterday" before its time, and #9 does not show under Collected or All.
6. **Given** Luis picked the Cancelled filter, **When** the board updates on its own, **Then** the Cancelled filter stays picked.
7. **Given** the board is open, **When** a customer places order #15 or Elena moves #12 to Preparing, **Then** Luis sees it on his board within 5 seconds without doing anything, and the last update time changes.
8. **Given** the board is open, **When** the server stops answering, **Then** the board keeps the last orders it had, shows "Updates stopped. Last update {time}", and clears the warning after the next update that works.
9. **Given** Luis signed in at 08:00, **When** he acts at 16:00 or later, **Then** he is asked to sign in again and sees no order data until he does.
10. **Given** Luis is signed in on the counter computer, **When** he presses Sign out, **Then** the sign-in screen shows, and the next staff request from that browser gets no data until someone signs in again.

---

### User Story 2 - Inspect an order (Story B2, Priority: P1)

Luis opens an order to check what the kitchen has to make. He sees its number, when it was placed, each item with its quantity and price, the total, the current status and the history of who changed what and when.

**Why this priority**: The kitchen cannot make the right meal without the items and quantities.

**Independent Test**: Open orders in each status and compare every field with the stored order, then change a dish's name and price on the menu and check that the opened order still shows the name and price from when it was placed.

**Acceptance Scenarios**:

1. **Given** order #12 was placed at 11:02 with 1 Chicken casado (₡4,500), 1 Cheese empanada (₡1,400) and 2 Iced tea (₡1,000 each), **When** Luis opens it, **Then** he sees #12, 11:02, each line with its quantity, unit price and subtotal, the total ₡7,900 and the status Received.
2. **Given** the Chicken casado's price changed to ₡4,800 after #12 was placed, **When** Luis opens #12, **Then** the line still shows ₡4,500 and the total is still ₡7,900.
3. **Given** Luis moved #12 to Preparing at 11:10 and Elena moved it to Ready at 11:25, **When** anyone opens #12, **Then** the history shows "Placed 11:02", "Received → Preparing, Luis, 11:10" and "Preparing → Ready, Elena, 11:25".
4. **Given** #12 was cancelled, **When** Luis opens it, **Then** he sees the cancellation reason, who cancelled it and when.
5. **Given** Luis has #12 open, **When** Elena changes its status, **Then** the open order shows the new status and history within 5 seconds.

---

### User Story 3 - Move an order through its statuses (Story B3, Priority: P1)

When the kitchen starts an order, Luis marks it Preparing. When it is packed, Ready. After handoff, Collected. If the restaurant cannot make it, he cancels it with a reason the customer will see. If Elena changed the order first, Luis sees what she did and chooses again only if his change still makes sense.

**Why this priority**: Customers follow these statuses on their tracking page. A wrong or lost status means a cold meal or a customer waiting for nothing.

**Independent Test**: Try every move from every status, with and without a reason, and send two changes on the same order version at the same moment 100 times. Check that only allowed moves are saved, each saved move records the employee and the time, and exactly one of each pair wins.

**Acceptance Scenarios**:

1. **Given** #12 is Received, **When** Luis presses Start preparing, **Then** it is Preparing and the history records Luis and the time. **Then** Mark ready works the same way.
2. **Given** #12 is Ready, **When** Luis presses Mark collected, **Then** he sees "Mark #12 collected?" with Confirm and Go back. **When** he presses Confirm, **Then** it is Collected and the history records Luis and the time. **When** he presses Go back instead, **Then** nothing is sent and #12 stays Ready.
3. **Given** #12 is Received, **When** Luis tries to move it straight to Ready or Collected, **Then** nothing changes and he sees that the order must go to Preparing first.
4. **Given** #12 is Preparing, **When** Luis cancels it with the reason "We ran out of fish today", **Then** it is Cancelled, the reason is saved for the customer's tracking page, and the history records Luis and the time.
5. **Given** #12 is Ready, **When** Luis tries to cancel it with an empty reason or only spaces, **Then** nothing changes and he is asked for a reason.
6. **Given** #12 is Collected or Cancelled, **When** Luis looks at it, **Then** no status control is offered, and a change sent anyway is refused with nothing saved.
7. **Given** Luis and Elena both see #12 as Received, **When** Elena marks it Preparing and Luis then marks it Preparing from the same version, **Then** only Elena's change is saved, and Luis sees "Elena changed this order to Preparing at 11:10", the current status and history, and nothing is resent for him.
8. **Given** the conflict in scenario 7, **When** Luis still wants #12 to move on, **Then** he can choose Mark ready on the current version, and that change is checked again before it is saved.
9. **Given** Luis typed a cancel reason and Elena changed the order first, **When** Luis sees the conflict, **Then** his typed reason is kept so he can cancel again on purpose if the order is not yet Collected.
10. **Given** #12 is Ready and Luis typed a cancel reason, **When** he presses Confirm cancel and the request gets no answer, times out or gets a server error, **Then** #12 still shows Ready with Mark collected and Cancel, his reason stays in the field, and he sees "Not saved. Check the connection."

---

### User Story 4 - See customer pickups and problem notes (Story B4, new, Priority: P2)

A customer taps "I got it" on the tracking page after picking up. Luis sees that on the order and still marks it Collected himself. Another customer sends a note that a drink was missing. A badge shows Luis there is a new problem. He opens the problems list, sorts it out, and marks the note handled.

**Why this priority**: It closes the loop with customers, but the order flow works without it.

**Independent Test**: Record an "I got it" and several problem notes on Ready and Collected orders, then check the order view, the board card, the badge count, the problems list and marking notes handled, including two staff marking the same note at once.

**Acceptance Scenarios**:

1. **Given** #12 is Ready, **When** the customer taps "I got it" at 11:31, **Then** within 5 seconds the #12 card and the opened order show "Customer says picked up, 11:31", and the status stays Ready.
2. **Given** the customer tapped "I got it" on #12, **When** Luis marks it Collected, **Then** it moves to Collected as usual.
3. **Given** there are no unhandled notes, **When** a customer sends a problem note on #12, **Then** within 5 seconds the board shows a problems badge with "1".
4. **Given** two unhandled notes, **When** Luis opens the problems list, **Then** he sees each note's order number, text and time sent, oldest first, with a link to open the order.
5. **Given** an unhandled note, **When** Luis marks it handled, **Then** it records Luis and the time, it leaves the unhandled list, the badge goes down by 1, and the customer's tracking page shows "The restaurant has seen your note" with no staff name.
6. **Given** Luis and Elena both mark the same note handled at the same moment, **When** both answers arrive, **Then** the note is handled once, by whoever was first, and the other person sees who handled it.
7. **Given** no unhandled notes, **When** Luis looks at the board, **Then** no badge number shows and the problems list says "No open problems".

---

### User Story 5 - Take an employee off the staff (Story B5, new, Priority: P3)

An employee leaves the restaurant. The owner runs a command on the server with the employee's username. From then on, that person cannot sign in, and any sign-in they still had stops working. Their name stays in the history of the orders they changed.

**Why this priority**: It matters for security, but it is rare and the board works without it.

**Independent Test**: Run the command for an employee who is signed in, then check that their open session gets no data, a new sign-in fails with the usual message, and old history still shows their name.

**Acceptance Scenarios**:

1. **Given** Elena is on the staff, **When** the command removes `elena`, **Then** a sign-in as `elena` with her correct password shows "Wrong username or password".
2. **Given** Elena was signed in when she was removed, **When** her board asks for its next update or she changes a status, **Then** she gets no order data, nothing is saved, and she sees the sign-in screen.
3. **Given** Elena moved #12 to Ready before she was removed, **When** Luis opens #12, **Then** the history still says "Preparing → Ready, Elena, 11:25".
4. **Given** the command is run with a username that does not exist or was already removed, **When** it finishes, **Then** it says so and changes nothing.

---

### Edge Cases

- **Sign-in ends while a change is on its way**: the change is refused, nothing is saved, Luis sees the sign-in screen, and after signing in again the change is not resent for him.
- **Board with no active orders**: each column says it is empty ("No orders Received"), not a blank page.
- **Filter with no orders**: "No Collected orders" (or the filter's name), not a blank page.
- **Two orders placed at the same second**: the lower order number comes first in the active columns and second in the newest-first filters.
- **Order moves while a filter is open**: an order that leaves the picked filter disappears from it on the next update, and an order that joins it appears.
- **Conflict where the wanted move is no longer possible**: if Elena cancelled #12 while Luis was marking it Ready, Luis sees the cancel and its reason and is offered no move, because Cancelled is final.
- **Two cancels at the same moment**: one wins with its reason. The other person sees the saved reason and who cancelled.
- **Very long cancel reason**: the reason field takes up to 200 characters and says how many are left.
- **Sign-in attempts after 8 hours**: the 8 hours count from the sign-in, not from the last action. Signing in again starts a new 8 hours.
- **"I got it" on a Cancelled order**: the tracking page does not offer it; if one arrives anyway, staff do not see it as a pickup.
- **A problem note on an order that is later cancelled or collected**: the note stays in the list until someone marks it handled.
- **Updates come back after a gap**: the next update that works shows the current board, including every order placed during the gap, and clears the warning.
- **Wrong sign-ins from the counter computer**: all staff in the restaurant may share one network address, so 10 wrong tries there block sign-in for everyone on it for 15 minutes. Staff who are already signed in keep working. Successful sign-ins do not count toward the 10.
- **Two browser tabs signed in as Luis**: both work and both show the same board.

## Requirements *(mandatory)*

Every requirement names its story. B4 and B5 are new stories from the approved Project 3 additions.

### Functional Requirements

#### B1. Sign in and view the board

- **FR-B1-01**: The system shall let staff sign in only with a username and password created at setup.
- **FR-B1-02**: The system shall not offer a sign-up, an account screen or a way to create staff accounts from the staff page.
- **FR-B1-03**: The system shall give every signed-in employee the same permissions.
- **FR-B1-04**: The system shall show the same message, "Wrong username or password", for a wrong password, an unknown username and a removed employee, and shall show no order data.
- **FR-B1-05**: The system shall not reveal whether a username exists through the time a refused sign-in takes.
- **FR-B1-06**: The system shall end a sign-in 8 hours after it starts, whatever the employee does in between.
- **FR-B1-07**: The system shall refuse every staff request without a valid sign-in, return no order or problem data, and show the sign-in screen.
- **FR-B1-08**: The system shall show the board in columns by status, with the Received, Preparing and Ready columns shown by default.
- **FR-B1-09**: The system shall list orders in the Received, Preparing and Ready columns oldest first by time placed, then by order number.
- **FR-B1-10**: The system shall offer the filters Active (the default), Collected, Cancelled and All, and shall list orders newest first by time placed, then by order number, in the Collected, Cancelled and All filters.
- **FR-B1-11**: The system shall show under the Collected and Cancelled filters only orders placed today in restaurant time, and under the All filter today's orders plus every Received, Preparing or Ready order from any day.
- **FR-B1-18**: The system shall show every Received, Preparing and Ready order in the active columns, whatever day it was placed.
- **FR-B1-12**: The system shall show on each order card its number, the time placed, each line's dish name and quantity (for example "2 × Iced tea") and the total, and shall not show line prices on the card.
- **FR-B1-13**: The system shall show new orders and status changes on an open board within 5 seconds, without staff action, and keep the picked filter.
- **FR-B1-14**: The system shall show the time of the last successful update on the board.
- **FR-B1-15**: The system shall, when an update fails or takes more than 5 seconds, keep the last board on screen and show "Updates stopped" with the time of the last successful update.
- **FR-B1-16**: The system shall clear the "Updates stopped" warning only after the next successful update, and that update shall show the current board.
- **FR-B1-17**: The system shall offer a Sign out control that ends the sign-in at once, so the next request from that browser gets no data and shows the sign-in screen.
- **FR-B1-19**: The system shall, after 10 refused sign-ins from one network address within 15 minutes, refuse every sign-in from that address for the next 15 minutes, even with a correct password, and show "Too many tries. Wait 15 minutes." whether the username exists or not.
- **FR-B1-20**: The system shall not lock a username because of wrong sign-ins.
- **FR-B1-21**: The system shall refuse a staff change sent from another website, even with a valid sign-in.

#### B2. Inspect an order

- **FR-B2-01**: The system shall show for an opened order its number, the time placed, each line's dish name, quantity, unit price and subtotal, the total and the current status.
- **FR-B2-02**: The system shall show each line's dish name and price as saved when the order was accepted, so later menu changes do not change it.
- **FR-B2-03**: The system shall show the order's history: when it was placed, and for every status change the old status, the new status, the employee's name and the time.
- **FR-B2-04**: The system shall show for a cancelled order its cancellation reason, who cancelled it and when.
- **FR-B2-05**: The system shall show status changes and new "I got it" taps on an opened order within 5 seconds, without staff action.
- **FR-B2-06**: The system shall show every time to staff in restaurant time (America/Costa_Rica).
- **FR-B2-07**: The system shall show the time placed as the time alone ("20:55") for orders placed today in restaurant time, as "Yesterday 20:55" for yesterday, and as the date and time ("27 Nov 20:55") for earlier days, on cards and on the opened order.

#### B3. Move an order through its statuses

- **FR-B3-01**: The system shall allow only these moves: Received to Preparing, Preparing to Ready, Ready to Collected, and Received, Preparing or Ready to Cancelled.
- **FR-B3-02**: The system shall refuse any other move, including skips, backward moves and any move out of Collected or Cancelled, save nothing, and say why.
- **FR-B3-03**: The system shall offer on each order only the moves allowed from its current status, and no move on a Collected or Cancelled order.
- **FR-B3-04**: The system shall require a cancellation reason of 1 to 200 characters that is not only spaces, and refuse a cancel without one, saving nothing.
- **FR-B3-05**: The system shall save the cancellation reason with the order so the customer's tracking page can show it.
- **FR-B3-06**: The system shall record, for every saved status change, the old status, the new status, the employee who made it (taken from their sign-in) and the time.
- **FR-B3-07**: The system shall accept a status change only when it is based on the order's current version, and give the order a new version with each saved change.
- **FR-B3-08**: The system shall, when two status changes on the same order version arrive at the same time, save exactly one.
- **FR-B3-09**: The system shall, when it refuses a change because the order changed first, save nothing, show the current status and history, and say who changed the order, to what and when.
- **FR-B3-10**: The system shall not resend a refused change on its own, and shall not overwrite a newer change.
- **FR-B3-11**: The system shall let the employee choose a move again after a conflict, as a new change on the current version, checked again against the allowed moves.
- **FR-B3-12**: The system shall keep a typed cancellation reason on screen after a conflict until the employee sends it again or leaves the order.
- **FR-B3-13**: The system shall ask "Mark #{number} collected?" with Confirm and Go back before it sends a move to Collected, and shall send nothing when the employee presses Go back.
- **FR-B3-14**: The system shall, when a staff save (a status move, Mark handled or sign-in) gets no answer, times out or gets a server error, keep what was typed, change nothing on screen, and show "Not saved. Check the connection."

#### B4. Customer pickups and problem notes (new)

- **FR-B4-01**: The system shall show on the order card and on the opened order that the customer tapped "I got it", with the time.
- **FR-B4-02**: The system shall not change an order's status when the customer taps "I got it"; only staff mark an order Collected.
- **FR-B4-03**: The system shall show a problems badge on the staff page with the number of unhandled problem notes, and no number when there are none.
- **FR-B4-04**: The system shall list unhandled problem notes oldest first, each with its order number, its text, the time sent and a way to open the order.
- **FR-B4-05**: The system shall show an order's problem notes, handled or not, on the opened order.
- **FR-B4-06**: The system shall let staff mark a problem note handled, and record the employee and the time.
- **FR-B4-07**: The system shall mark a problem note handled only once, and show the other employee who handled it and when if two mark it at the same time.
- **FR-B4-08**: The system shall show new problem notes and the updated badge on an open staff page within 5 seconds, without staff action.
- **FR-B4-09**: The system shall make a handled note show as "The restaurant has seen your note" on the customer's tracking page, and shall not send the customer the name of the employee who handled it or any reply text.

#### B5. Take an employee off the staff (new)

- **FR-B5-01**: The system shall provide a server command that takes an employee off the staff by username.
- **FR-B5-02**: The system shall not let a removed employee sign in.
- **FR-B5-03**: The system shall end every sign-in a removed employee still has, so their next request gets no data and saves nothing.
- **FR-B5-04**: The system shall keep a removed employee's name in the history of the orders and problem notes they changed.
- **FR-B5-05**: The system shall, when the command is given an unknown or already removed username, say so and change nothing.

#### Accessibility on the staff page

- **FR-AX-01**: The system shall let every action on the staff page (sign in, sign out, pick a filter, open an order, change a status, cancel with a reason, open the problems list, mark a note handled) be done with a keyboard alone, with visible focus.
- **FR-AX-02**: The system shall announce to screen readers, without a page load, a new order on the board, the "Updates stopped" warning and its clearing, a saved status change, a refused change, a conflict message and a change in the problems badge.
- **FR-AX-03**: The system shall show each status in text on cards and columns, not by color alone.

### Screen States (staff page `/staff`)

| State | What staff see |
|---|---|
| Sign in | Username and password fields and a Sign in control. |
| Sign-in refused | "Wrong username or password", the username kept, the password cleared. |
| Too many tries | "Too many tries. Wait 15 minutes." The Sign in control stays on, and every try in those 15 minutes is refused. |
| Sign-in ended | The sign-in screen with "Your sign-in ended. Sign in again." |
| Signed out | The sign-in screen with "You signed out." |
| Loading | A loading message in place of the columns. |
| Board | The Received, Preparing and Ready columns, the filters, "Last update {time}", the problems badge. Each card shows the number, time placed, each dish with its quantity, and the total. |
| Empty column | "No orders {status}" inside the column. |
| Empty filter | "No {filter} orders". |
| Stale | The last board kept, with "Updates stopped. Last update {time}". |
| Order open | Number, time placed, lines, total, status, history, notes, "I got it" if tapped, and the allowed moves. |
| Ready | The order with Mark collected and Cancel offered, and "Customer says picked up, {time}" when tapped. |
| Collected | The order with its full history and no moves offered. |
| Cancelled | The order with the reason, who cancelled and when, and no moves offered. |
| Collect confirm | "Mark #{number} collected?" with Confirm and Go back. |
| Cancel form | A reason field (1 to 200 characters, with a count), Confirm cancel and Keep order. |
| Change refused | The order unchanged and why (for example "Move it to Preparing first" or "Enter a reason"). When a move, Mark handled or sign-in gets no answer, times out or gets a server error: the screen unchanged, what was typed kept, and "Not saved. Check the connection." |
| Conflict | "{Name} changed this order to {status} at {time}", the current order and history, the moves still allowed, and any typed reason kept. |
| Problems list | Each unhandled note with order number, text, time sent, Open order and Mark handled. |
| No problems | "No open problems". |
| Note already handled | "{Name} already handled this at {time}". |

All states are designed for desktop (1280 px) first and then phone (390 px), as the constitution requires.

### Baseline Changes

This feature keeps everything one-pager B and the B1 to B3 diagrams promise. The first three changes come from the Project 3 additions the constitution approved on 2026-11-28; the rest I approved while writing and clarifying this spec:

| Change | Approved | Reason |
|---|---|---|
| A sign-in lasts 8 hours instead of the brief's 12. | Ian Hu Pacheco, 2026-11-28 (constitution, approved additions) | 8 hours matches one shift. |
| The board is in columns by status. The active columns stay oldest first, but the Collected, Cancelled and All filters show the newest first instead of oldest first. | Ian Hu Pacheco, 2026-11-28 (constitution, approved additions) | Staff look up finished orders by how recent they are; the kitchen still works oldest first. |
| A command takes an employee off the staff. | Ian Hu Pacheco, 2026-11-28 (constitution, approved additions) | Someone who leaves must lose access. |
| The Collected and Cancelled filters show only today's orders (restaurant time); active orders show whatever day they were placed. | Ian Hu Pacheco, 2026-11-29 (`/speckit-specify`, Q1) | Short lists that match a shift, without hiding an order still in progress. |
| Wrong sign-ins are limited to 10 per network address in 15 minutes; the baseline had no limit. | Ian Hu Pacheco, 2026-11-29 (`/speckit-clarify`) | The staff page is on the public internet, and a limit by address stops guessing without letting a stranger lock out a staff account. |
| A Sign out control is added; the baseline had no account screen or sign-out. | Ian Hu Pacheco, 2026-11-29 (`/speckit-specify`, Q2) | On a shared counter computer, the next person must not act under the last person's name. |

### Key Entities

- **Employee**: a staff account made at setup. Username, display name, password (saved only as a salted hash), and whether they are still on the staff.
- **Refused sign-in**: one wrong attempt. Network address and time, kept long enough to count the last 15 minutes. No password is kept.
- **Sign-in session**: one employee's sign-in. Which employee, when it started, when it ends (8 hours later).
- **Order**: from customer ordering. Number, time placed, status, version, total, cancellation reason, and when the customer tapped "I got it".
- **Order line**: dish name, price and quantity saved when the order was accepted.
- **Status change**: one saved move. Old status, new status, employee, time, and the reason for a cancel.
- **Problem note**: a customer's note on one order. Text, time sent, whether handled, who handled it and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 10 staff signed in at once, 200 active orders and connections of at least 10 Mbps, 95% of board loads finish within 2 seconds. (One-pager B, NFR 1)
- **SC-002**: In the same setup, 95% of new orders and saved status changes show on every matching open board within 5 seconds. (One-pager B, NFR 1)
- **SC-003**: In automated access tests, 100% of staff requests without a valid sign-in, with an ended sign-in, or from a removed employee get no data and change nothing. (One-pager B, NFR 2)
- **SC-004**: In 100 tests where two employees change the same order version at the same moment, exactly one change is saved each time, the other sees the conflict with the current state, and nothing is resent on its own. (One-pager B, NFR 3)
- **SC-005**: In every test, no move outside Received → Preparing → Ready → Collected, or Cancel with a reason before Collected, is ever saved.
- **SC-006**: Every saved status change and every handled note shows the employee and the time, in 100% of tests.
- **SC-007**: A refused sign-in looks the same for a wrong password, an unknown username and a removed employee, in message and in time taken (no difference above the normal spread across 100 tries of each).
- **SC-008**: When updates come back after a failure, the board shows the current orders and clears the warning within 5 seconds.
- **SC-009**: In automated tests, the 11th wrong sign-in from one address within 15 minutes, and a correct one right after it, are refused with "Too many tries. Wait 15 minutes.", and a sign-in from another address still works.

## Assumptions

- B4 and B5 are new story numbers for the approved Project 3 additions: B4 is "I got it" and problem notes on the staff side, B5 is taking an employee off the staff. One-pager B only has B1 to B3.
- The customer's "I got it" tap and sending a problem note are built in the order tracking feature (one-pager C). This feature shows them to staff, lets staff mark notes handled, and gives the tracking page the handled mark (FR-B4-09); the tracking feature shows it.
- Setup creates the two staff accounts from the Project 2 brief, `luis` (Luis) and `elena` (Elena), with the same permissions. Adding staff after setup is out of scope.
- "Newest first" and "oldest first" use the time the order was placed, with the order number to break ties.
- The removal command is run by whoever runs the server; there is no staff screen for it. A removed employee cannot be put back in this release.
- The menu admin page (stock, sold out, end dates, dish name and price) is a separate feature.
- Staff can change statuses at any hour, including after closing.
