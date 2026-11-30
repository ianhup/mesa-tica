# Spec Kit prompts

The Spec Kit commands used for Mesa Tica, with the full prompt and the context each one was given.

Model: Claude Opus 5.5, high effort, in Claude Code. Spec Kit 1.4.5.

## 1. Constitution

Branch: `01-constitution`

```text
/speckit-constitution Write the constitution for Mesa Tica, a pickup ordering app for one restaurant. The starting point is our Project 2 work in docs/project2/ (the 12 diagrams and the one-pagers A to C). Features can add to it, but they should not drop anything it promises unless I say so. These are the rules I want:
1. Tests first. Every requirement gets a test, and the test is written before the code.
2. Accessibility. Every page works with a keyboard and a screen reader.
3. Privacy. We never ask customers for their name, phone or email, and tracking links stay private.
4. Simple stack. Use as few libraries as possible.
5. A good look. The design matters as much as the features. Desktop first, then mobile.
Requirements are written as "The system shall" and "The system shall not". The app is in English only.
```

Context: `docs/project2/`, which is the Project 2 hand-in as it was: the 12 diagrams with their README, the one-pagers A to C, and the Project 2 README with the design choices.

Default output: `.specify/memory/constitution.md` version 1.0.0, five principles, a baseline section, quality gates and governance.

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `aa245f4` | MUST became shall and shall not | My requirements use shall, so the rules use the same words. |
| `254af2f` | I am the only owner | The project is solo. |
| `39a0f66` | Screen reader pass once per page, before the hand-in | A VoiceOver pass for every feature repeats the same check many times. |
| `1675ae7` | Version 1.1.0: my Project 3 additions are approved | The specs do not have to ask again for search, tags, stock and the rest. |
| `dcfce4c` | Added the Project 2 prompts folder | The diagrams README points to it for the API routes. |
| `57f2707` | Moved the one-pagers to `docs/project2/context/one-pagers/` | The Project 2 README paths now work as they are. |
| `a57d8b6` | Class diagram: new fields and ProblemNote | The additions need fields Project 2 did not have. |
| `dcfd910` | Version 1.1.1: rewritten in my own words | Same rules and numbers, plainer words. |
| `0ef7a40` | Version 1.2.0: "nut free" filter tag and a "Contains nuts" warning | Clarify for customer ordering showed that a "nuts" filter would show a nut-allergic customer only the dishes they must avoid. |
| `d929ff7` | Version 1.3.0: staff also edit a dish's description, ingredients, tags and "Contains nuts" warning, and each accepted order lowers the stock | The menu admin spec and its clarify answers rely on those edits, and customer ordering Q1 made orders lower the stock. The constitution still said "name and price" and "set by hand". |

## 2. Specify

### 2.1 Customer ordering

Branch: `02-spec-ordering`. Output: `specs/001-customer-ordering/spec.md`.

```text
/speckit-specify Customer ordering for Mesa Tica. This is one-pager A (docs/project2/context/one-pagers/A.md) and stories A1 to A5. A customer opens the menu, finds what they want, builds a cart and places a pickup order without an account. What I want:
- The menu shows each dish's name, description, price in colones and tags.
- Customers can search by dish name or by ingredient. Searching "chicken" finds the cordon bleu.
- Customers can filter by tags. A dish shows only if it has every tag picked.
- Sold-out dishes stay on the menu, marked, and cannot be added. Seasonal dishes disappear after their end date.
- The page says if the restaurant is open. When it is closed, it says the next opening day and time, and ordering is off.
- Customers pick 1 to 99 of each dish, and never more than are left.
- The cart shows each line's subtotal and the total, with no extra fees.
- An order is accepted only when the restaurant is open and the cart matches the current menu and prices. If something changed, the customer sees what changed before ordering.
- Each order gets a unique number and a private tracking link. The customer pays at pickup.
- Pressing the button twice or retrying never makes two orders.
- We never ask for the customer's name, phone or email, and an order cannot be changed or cancelled by the customer after it is placed.
Write every requirement as "The system shall" or "The system shall not".
```

Context: one-pager A from Project 1, the A1 to A3 diagrams with their Not drawn lists, the Project 2 build brief (seed menu, check values, retry rules), and the Project 3 additions in the constitution. I listed what I wanted in plain words so the spec starts from my decisions, not only from Project 1.

Default output (`eba9130`): 59 requirements in five stories. A1 to A3 come from one-pager A, and A4 (search and tags) and A5 (stock and seasonal dishes) are new. It asked one question: does an accepted order lower the stock?

What I changed after the default (`18159f0`):

| Change | Why |
|---|---|
| Q1: an accepted order lowers the stock, and a cancel does not give it back (FR-A5-04, new FR-A5-09) | "Never more than are left" has to hold while orders come in. Staff fix the count by hand on the menu admin page. |
| FR-A1-02: the price shown is the final price, no taxes or fees added | The default said prices include taxes, but my Project 2 brief says "No taxes or fees". |
| User Story 2, scenario 3 ends at ₡6,500 | "The total is recalculated" cannot be tested. ₡6,500 is the check value in the brief. |
| FR-A3-17: the tracking token has at least 128 bits of randomness | "Cannot be guessed" cannot be tested. The constitution gives the number. |

### 2.2 Staff order management

Branch: `02-spec-staff`. Output: `specs/002-staff-orders/spec.md`.

```text
/speckit-specify Staff order management for Mesa Tica. This is one-pager B (docs/project2/context/one-pagers/B.md) and stories B1 to B3. Staff sign in, see the orders, open one, and move it through its statuses. What I want:
- Staff sign in with a username and password made at setup. There is no sign-up and only one kind of staff. A sign-in lasts 8 hours.
- A wrong sign-in gives the same message whether the username exists or not.
- The board shows the orders grouped by status. The active orders (Received, Preparing, Ready) go oldest first. The Collected, Cancelled and All filters go newest first.
- New orders and changes from other staff show up on their own, with the time of the last update. If updates stop, the board says so.
- Opening an order shows its number, time, items, quantities, prices, total, status and who changed what and when.
- Staff move an order Received, Preparing, Ready, Collected, and can cancel it before Collected with a reason the customer will see. Collected and Cancelled are final.
- If two staff change the same order at the same time, only one change wins, and the other person sees what happened.
- When a customer taps "I got it", staff see it on the order. Staff still mark it Collected.
- Problem notes from customers go to a problems list with a badge. Staff mark each note handled.
- A command takes an employee off the staff. They can't sign in after that.
Write every requirement as "The system shall" or "The system shall not".
```

Context: one-pager B from Project 1, the B1 to B3 diagrams with their Not drawn lists, the Project 2 build brief (sign-in, sessions, status rules), the constitution's approved additions, and the customer ordering spec.

Default output (`43e7720`): 51 requirements in five stories. B1 to B3 come from one-pager B, B4 ("I got it" and problem notes) and B5 (taking an employee off the staff) are new. It asked two questions.

What I changed after the default (`af8b831`):

| Change | Why |
|---|---|
| Q1: Collected and Cancelled show only today's orders; active orders show whatever day they were placed (new FR-B1-18) | Short lists that match a shift, but an order left Ready at closing must not disappear. |
| Q2: a Sign out control that ends the sign-in at once | On a shared counter computer, the next person must not act under the last person's name. |

### 2.3 Order tracking

Branch: `02-spec-tracking`. Output: `specs/003-order-tracking/spec.md`.

```text
/speckit-specify Order tracking for Mesa Tica. This is one-pager C (docs/project2/context/one-pagers/C.md) and stories C1 to C3. A customer opens the private link from their confirmation and follows the order until pickup. What I want:
- The private link opens only that order, with no sign-in. A wrong or broken link shows no order at all.
- The page shows the order number, the items and quantities, the total, the time it was placed and the status.
- The status updates on its own, with the time of the last check. If updates stop, the page says updates are unavailable, so an old status never looks current.
- Each status says what it means. Ready shows the pickup instructions and that payment is at pickup. Cancelled shows the reason the staff wrote and the restaurant's contact.
- The page never shows staff names.
- When the order is Ready, the customer can tap "I got it". It only confirms; staff still mark the order Collected.
- Once the order is Ready or Collected, the customer can send a short problem note, for example if something was missing. When staff mark it handled, the page says "The restaurant has seen your note".
- The link keeps working after the order is Collected or Cancelled.
Write every requirement as "The system shall" or "The system shall not".
```

Context: one-pager C from Project 1, the C1 to C3 diagrams with their Not drawn lists, the tracking rows of the Project 2 build brief, the constitution's approved additions, and the customer ordering and staff specs (the tracking link comes from ordering, the "seen" message from the staff clarify).

Default output (`6149ce3`): 47 requirements in five stories. C1 to C3 come from one-pager C, C4 ("I got it") and C5 (problem notes) are new. It asked two questions about problem notes.

What I changed after the default (`0546bc9`):

| Change | Why |
|---|---|
| Q1: one problem note per order | The constitution says a customer can send one, and 200 characters is enough to say what went wrong. |
| Q2: a note can be sent until the end of the day the order was collected | It matches the staff board, which shows only today's Collected orders. |
| After that window, the page shows the restaurant's contact in place of the note field (new FR-C5-11) | Without it, a problem found the next morning has no way to be reported from the page. |

### 2.4 Menu admin

Branch: `02-spec-menu-admin`. Output: `specs/004-menu-admin/spec.md`.

```text
/speckit-specify Menu admin for Mesa Tica. This is new in Project 3 and approved in the constitution. Staff manage the menu from a page on the staff side. What I want:
- Only signed-in staff can open the menu admin page, with the same sign-in as the staff board.
- Staff see every dish with its name, description, ingredients, price, tags, the "Contains nuts" warning, stock, sold-out mark and end date.
- Staff can mark a dish sold out or back in stock.
- Staff set by hand how many of a dish are left. At 0 the dish shows as sold out on its own.
- Staff can set or remove an end date for a seasonal dish. After that date customers no longer see it.
- Staff can change a dish's name, description, ingredients, price and tags, and add new dishes.
- A change to a dish never changes orders already placed.
- The customer menu shows a change the next time it loads.
- Every change records who made it and when.
- If two staff edit the same dish at the same time, only one change wins, and the other person sees what happened.
Write every requirement as "The system shall" or "The system shall not".
```

Context: the constitution's approved additions, the customer ordering spec (stock, tags, "Contains nuts", end dates) and the staff spec (sign-in). Project 2 left menu maintenance out ("handled separately"), so every story here is new.

Default output (`7ac06ef`): 50 requirements in five new stories, M1 to M5. It asked two questions. A first run of this prompt went into an old Claude session by mistake; I set it aside and kept this clean run as the default.

What I changed after the default (`4e4e9d3`):

| Change | Why |
|---|---|
| Q1: a typed stock count is refused if orders took some since the page loaded, with "2 were ordered since you opened this. 3 left now." | Otherwise an order can be counted twice or lost without anyone noticing. |
| Q2: staff set or clear "Contains nuts"; a new dish needs a yes or no; removing it asks first | Allergic customers rely on that warning, so it must never be missing or removed by accident. |

### 2.5 Design

Branch: `02-spec-design`. Output: `specs/005-design-system/spec.md`.

```text
/speckit-specify Design for Mesa Tica. This is its own feature in Project 3, from constitution principle V. It sets one look for every page: the menu (/), the tracking page (/track/{token}), the staff board (/staff) and menu admin (/staff/menu). What I want:
- The look of a Costa Rican soda, warm and friendly: a cream background, deep green for the main buttons, terracotta for highlights.
- One shared set of colors, text sizes and spacing that every page uses. System fonts only.
- The same buttons, fields, cards, messages and status labels on every page. Each order status has its own label with text, never color alone.
- Tags and the "Contains nuts" warning look the same wherever they show.
- Each page is designed for desktop first (1280 px), then for a phone (390 px), with no sideways scrolling and no cut-off text.
- On desktop the cart sits beside the menu. On a phone it is a bar at the bottom that opens the cart.
- The tracking page shows the status big at the top, with the steps Received, Preparing, Ready and Collected.
- Every screen state in the other specs is designed too: empty, loading, error, closed, stale, conflict, Ready and Cancelled.
- Motion is small, and there is none when the device asks for reduced motion.
- Every page passes the contrast rules and is checked in screenshots at both widths.
Write every requirement as "The system shall" or "The system shall not".
```

Context: constitution principles II (contrast, keyboard, reduced motion) and V (a good look, desktop first), and the Screen States tables of the four other specs. The Project 2 baseline says nothing about the look, so every story here is new.

Default output (`b633a13`): 79 requirements in six new stories, D1 to D6. One table lists all 78 screen states of the four pages, so the done gate is 156 screenshots. It proposed starting colors, all checked for contrast on the cream. It asked no questions.

What I changed after the default (`dd689d7`):

| Change | Why |
|---|---|
| I approved Playwright as a development-only tool for the screenshots and the automated checks; it never ships with the app | 156 screenshots and the checks for sideways scrolling and contrast need a real browser. By hand they would take a whole day. |
| Removed SC-009 to SC-011, the checks with test users | I work alone and have no test users. The look is checked by my screenshot review and the automated checks. |

## 3. Clarify

### 3.1 Customer ordering

Branch: `02-spec-ordering`, same Claude Code session as the spec.

```text
/speckit-clarify Look for anything in the customer ordering spec that is still unclear and would change what we store, what the customer sees, or the tests we write.
```

It asked five questions, one at a time, each with a recommended answer. I picked the answer every time (`d8e0cc2`).

| # | Question | Recommended | My answer | Why |
|---|---|---|---|---|
| 1 | Can the cart be edited while an order is "Not confirmed yet"? | A: lock it | A | If the first try was accepted, the confirmation has to match the cart on screen. |
| 2 | What does the "nuts" tag mean? | B: rename it "nut free" | **C**: a "nut free" filter tag and a "Contains nuts" warning | With only the filter, a dish with nuts has no warning for someone who never uses the filter. This also changed the constitution (1.2.0). |
| 3 | Is the confirmation kept after a reload? | A: keep it until Dismiss | A | One reload before copying the link would lose the order for good. |
| 4 | Is the stock count shown? | A: "Only {n} left" at 5 or fewer | A | Customers see it before they hit a refusal, and the menu stays clean. |
| 5 | Do dish cards list ingredients? | A: yes | A | A search for "chicken" has to show why the cordon bleu came up. |

Result: 66 requirements, no open markers, checklist 16 of 16.

### 3.2 Staff order management

Branch: `02-spec-staff`, same Claude Code session as the spec.

```text
/speckit-clarify Look for anything in the staff order management spec that is still unclear and would change what we store, what staff see, or the tests we write.
```

Five questions. I took the recommended answer each time, after checking each one (`825025d`).

| # | Question | My answer | Why |
|---|---|---|---|
| 1 | Does the customer see anything when staff mark a problem note handled? | B: "The restaurant has seen your note", no staff name | The customer learns the note did something, and nothing new is stored. |
| 2 | What does an order card on the board show? | B: each dish and its quantity, plus the total | In a rush the kitchen reads the board, not each order. Prices stay in the opened order. |
| 3 | Does Mark collected ask before it saves? | B: "Mark #12 collected?" with Confirm and Go back | Collected is final, so one slip on a busy counter cannot be undone. |
| 4 | Are wrong sign-ins limited? | B: 10 wrong tries from one network address in 15 minutes block it for 15 minutes; usernames never lock | It stops guessing, and a stranger cannot lock Luis out by typing his username. |
| 5 | How does a card show the time of an order from an earlier day? | B: "Yesterday 20:55" or "27 Nov 20:55" | An old forgotten order must not look new. |

### 3.3 Order tracking

Branch: `02-spec-tracking`, same Claude Code session as the spec.

```text
/speckit-clarify Look for anything in the order tracking spec that is still unclear and would change what we store, what the customer sees, or the tests we write.
```

It asked three questions and then said nothing else was unclear (`b0b15a6`).

| # | Question | My answer | Why |
|---|---|---|---|
| 1 | Does the page show when the order reached its status? | A: the current status only ("Ready since 11:25"), no staff names | Helen can tell if her food has been waiting, with one time and nothing about staff. |
| 2 | What shows when the page comes back from the background? | A: check at once, and warn if the last check is over 5 seconds old | An old status must never look current, even for a moment. |
| 3 | Do "I got it" and Send work while updates are unavailable? | A: yes, with "Not sent. Try again." if they fail | Signal at a counter is often bad, and the server still checks the real status when they arrive. |

### 3.4 Menu admin

Branch: `02-spec-menu-admin`, same Claude Code session as the spec.

```text
/speckit-clarify Look for anything in the menu admin spec that is still unclear and would change what we store, what staff see, or the tests we write.
```

It asked three questions and then said nothing else that mattered was still open (`754a32a`).

| # | Question | My answer | Why |
|---|---|---|---|
| 1 | Does a save of the edit form change and check only the fields the employee edited, or every field? | A: only the changed fields, one history entry for each, one new version of the dish per save; a save with no changes sends nothing | A price change must not be refused for an end date or a stock count Luis never touched. |
| 2 | Is Place order refused when a dish in the cart got "Contains nuts" or a new name, like a price change? | B, plus removed diet tags: refused when the dish got "Contains nuts", a new name, or lost vegan, vegetarian, gluten free or nut free (not spicy) | A dish that loses its gluten free tag is the same safety problem for someone with celiac disease. |
| 3 | Does every vegan dish also count as vegetarian? | A: picking vegan checks vegetarian too; clearing vegetarian on a vegan dish asks "Remove vegan as well?" | A customer who filters by vegetarian must see every vegan dish. |

What I changed after clarify (`ab4b515`):

```text
Three fixes, then update the checklist:
1. Set the Feature Branch line to 02-spec-menu-admin, like the other specs.
2. Put the FR-M4-16 and FR-M4-17 rule into specs/001-customer-ordering/spec.md: widen FR-A3-10, add the name, warning and diet tags to its cart line, and add a scenario and a success check.
3. In this spec and in specs/002-staff-orders/spec.md, add: "The system shall refuse a staff change sent from another website, even with a valid sign-in."
```

| Change | Why |
|---|---|
| The Feature Branch line says `02-spec-menu-admin` | Clarify set it to `004-menu-admin`, but every other spec names the branch it is on. |
| Customer ordering gets the Q2 rule: FR-A3-10 widened, new FR-A3-27, the cart line keeps the name, warning and diet tags, A3 scenario 8 and SC-009 | The rule changes what customer ordering refuses, so its own spec and tests must say it. A later step fixed an earlier spec. |
| FR-B1-21 in staff orders and FR-M1-10 in menu admin: a staff change sent from another website is refused, even with a valid sign-in | Otherwise a bad website could change prices or orders through a staff member who is signed in. The constitution does not cover it. |

### 3.5 Design

Branch: `02-spec-design`, same Claude Code session as the spec.

```text
/speckit-clarify Look for anything in the design spec that is still unclear and would change what the pages look like, what the screenshots check, or the tests we write.
```

It asked five questions (`b6633a8`).

| # | Question | My answer | Why |
|---|---|---|---|
| 1 | Do approved screenshots become reference images that fail a later test run? | C (Spec Kit suggested A): only 8 key states at both widths, 16 images; the rest are reviewed only | I change the CSS a lot while I build. With 156 references, every small change would break dozens of tests, and the times on screen would break them on every run. |
| 2 | What runs the automated contrast check? | B (Spec Kit suggested A): axe-core, a second development-only tool | It is the standard WCAG checker, and it also checks labels, headings and ARIA. A contrast script of my own would take hours and prove less. |
| 3 | Is there one decoration that says "Costa Rican soda"? | B: a thin band like the painted oxcarts of Sarchí along the bottom of the header | It gives every page the soda feel, and it never sits behind text, so it can't break contrast. |
| 4 | What data do the screenshots and checks use? | B: screenshots use the demo data and a fixed clock; the checks also run on the longest text | The machine checks long names and totals, and I still review only 156 screenshots. |
| 5 | Does the phone cart open full screen or as a sheet? | A: full screen | It is the simplest to build and test, nothing behind it can be reached by mistake, and it matches the staff panels. |

## 4. Plan

### 4.1 Customer ordering

Branch: `03-plan-ordering`, a new Claude Code session.

```text
/speckit-plan Plan customer ordering (specs/001-customer-ordering) as the first part of one web app that the other four features will build on. The tech choices are already made:
- Node 24 with only its built-in parts: node:http for the server, node:sqlite for one SQLite file, node:crypto for the tracking tokens, node:test for the tests. No frameworks and no runtime dependencies.
- Plain HTML, CSS and JavaScript pages with no build step. Every color, text size and spacing comes from the shared design values in specs/005-design-system.
- One server process serves the pages and a small JSON API. It runs on Railway, with the SQLite file on a Railway disk.
- The server clock decides open and closed in America/Costa_Rica. Tests and the demo server use a fake clock.
- Tests first. Playwright and axe-core are the only development tools, both approved in the design spec; list them under Complexity Tracking.
Map the classes in docs/project2/diagrams/03-class.mmd that this feature uses (MenuPage, Cart, OrderingController, RestaurantStore, OrderStore, Dish, Order, OrderLine) to modules, and make accepting an order one transaction (OrderStore.transaction).
```

Context: the customer ordering spec, the design spec for the shared design values, constitution 1.3.0, and `docs/project2/diagrams/03-class.mmd` and `A3-place-order.mmd`. I gave the stack myself, from my Project 2 choices.

Default output (`3cfa19e`): `plan.md` with a class-to-module map, one transaction for accepting an order, a test plan by requirement and Complexity Tracking; `research.md` with 19 decisions; `data-model.md`; `contracts/ordering-api.md` and `contracts/cart-module.md`; `quickstart.md`. The Constitution Check passed before and after the design.

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `ef65659` | Class diagram: `Dish.containsNuts`, `Cart.isLocked()` and `Cart.unlock()` | The plan needed them and my diagram did not have them. Complexity Tracking is for rule breaks, not for gaps in a diagram. |
| `6db5b92` | `@playwright/test` for the browser tests instead of the plain library under `node --test` | Its `toHaveScreenshot` compares the reference images with a tolerance, so I don't write my own image diff. |

### 4.2 Staff order management

Branch: `03-plan-staff`, a new Claude Code session.

```text
/speckit-plan Plan staff orders (specs/002-staff-orders) on top of the customer ordering plan in specs/001-customer-ordering: same stack, same project layout, same database and migrations, same tests. Add only what this feature needs:
- Map StaffPage, StaffController and StaffStore from docs/project2/diagrams/03-class.mmd to modules, with the OrderStore methods this feature uses (listOrders, getOrder, saveStatus).
- A status change checks the version the employee saw and writes the status and its history in one transaction, as in B3-update-status.mmd.
- Passwords are stored with node:crypto scrypt. A sign-in lasts 8 hours in a cookie that is HttpOnly, SameSite=Strict, and Secure on Railway. Staff changes sent from another website are refused (FR-B1-21).
- The board and the problems list update within 5 seconds.
- Setup makes the staff accounts luis and elena, and a command takes an employee off the staff.
```

Context: the staff orders spec, the customer ordering plan it builds on, constitution 1.3.0, and `03-class.mmd`, `B1-view-queue.mmd`, `B2-inspect-order.mmd` and `B3-update-status.mmd`.

Default output (`60e1aca`): `plan.md` with the class-to-module map, one transaction for a status change, the sign-in check in the router, a test plan by requirement and no Complexity Tracking entries; `research.md` with 15 decisions; `data-model.md` with one migration step; `contracts/staff-api.md` and `contracts/staff-commands.md`; `quickstart.md`. It marked with † every name the class diagram did not have.

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `d2c6ab2` | Diagrams: `Employee`, `Session`, `RefusedSignIn` and the new methods in `03-class.mmd`; B1 to B3 show the server checking the sign-in before it calls `StaffController` | The plan needed these names. I kept the sign-in check in the router: one check covers every staff route, menu admin's too, so no route can forget it. |
| `da9cc94` | Plan: the † marks are gone | The diagram now has every name the plan uses. |

### 4.3 Order tracking

Branch: `03-plan-tracking`, a new Claude Code session.

```text
/speckit-plan Plan order tracking (specs/003-order-tracking) on top of the customer ordering and staff orders plans: same stack, layout, database, migrations and tests. Add only what this feature needs:
- Map TrackingPage and TrackingController from docs/project2/diagrams/03-class.mmd to modules, with OrderStore.findByToken, as in C1-open-tracking-link.mmd, C2-follow-status.mmd and C3-ready-or-cancelled.mmd.
- The page at /track/{token} finds the order only by its token. A wrong or broken token shows no order and gives away nothing about which orders exist.
- The page checks the status every 2 seconds and says updates are unavailable when a check fails or the last one is more than 5 seconds old.
- "I got it" and the problem note use the Order and ProblemNote tables the staff plan already made. This page never receives staff names.
- Any class or method the plan adds goes into 03-class.mmd and the C diagrams in this same run. Render them with npx @mermaid-js/mermaid-cli@12.2.0, look at the pictures, and make sure no lines cross.
```

Context: the order tracking spec, the two plans it builds on, constitution 1.3.0, and `03-class.mmd`, `C1-open-tracking-link.mmd`, `C2-follow-status.mmd` and `C3-ready-or-cancelled.mmd`. The last line of the prompt is new: after two plans where I had to ask for the diagram changes afterwards, I put them in the prompt.

Default output: `plan.md` with the class-to-module map, one transaction each for "I got it" and the note, the same 404 for every wrong token, a test plan by requirement and no Complexity Tracking entries; `research.md` with 13 decisions; `data-model.md` with no migration step; `contracts/tracking-api.md`; `quickstart.md` (`f02acfc`). In the same run it added the new methods to `03-class.mmd` and drew "I got it" and the note inside C3 (`16ddea7`).

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `3cb8447` | "I got it" and the problem note moved out of C3 into new C4 and C5 diagrams; C3 is back as it was | C3 had grown to three stories in one tall picture. One diagram per story is how A1 to C3 work. That makes 14 diagrams, and I stop there. |
| `60400e5` | The plan points to C4 and C5 | It still said C3 drew both flows. |

### 4.4 Menu admin

Branch: `03-plan-menu-admin`, a new Claude Code session.

```text
/speckit-plan Plan menu admin (specs/004-menu-admin) on top of the customer ordering, staff orders and order tracking plans: same stack, layout, database, migrations and tests. Add only what this feature needs:
- The page is /staff/menu. It uses the staff sign-in, the router's session check and the cross-site check from the staff plan.
- A dish save checks the version the employee saw, and writes only the changed fields and one history entry per field in one transaction. A typed stock count is refused when orders took some since the page loaded.
- A change never touches orders already placed, and the customer menu shows it on its next load.
- The menu admin list updates within 5 seconds, like the staff board.
- Any class or method the plan adds goes into 03-class.mmd in this same run. Make no new diagram files: describe the menu admin flows under Not drawn in the diagrams README instead. Render 03-class.mmd with npx @mermaid-js/mermaid-cli@12.2.0, look at the picture, and make sure no lines cross.
```

Context: the menu admin spec, the three plans it builds on, constitution 1.3.0, and `03-class.mmd`. Menu admin is new in Project 3, so no sequence diagram covers it. I decided to stop at 14 diagrams, so its flows are written in the README instead of drawn.

Default output: `plan.md` with the class-to-module map, one transaction per dish save, a test plan by requirement and no Complexity Tracking entries; `research.md` with 15 decisions; `data-model.md` with migration step 3; `contracts/menu-admin-api.md`; `quickstart.md` (`0f4967e`). In the same run it added the M group, `DishChange` and the new `RestaurantStore` methods to `03-class.mmd`, checked by eye and by a script that no lines cross, and wrote the flows into the README (`62d3092`).

What I changed after the default: nothing. I read its four review points and kept each one. Two links are left out of the class diagram because every layout crossed them; `DishChange` hangs off `RestaurantStore` like `Session` off `StaffStore`; the unique dish name is checked inside the save's transaction, which only one writer can be in at a time; and the shared polling loop moves code that is not written yet.

### 4.5 Design

Branch: `03-plan-design`, a new Claude Code session.

```text
/speckit-plan Plan the design (specs/005-design-system) on top of the four feature plans: same stack, layout and tests. Add only what this feature needs:
- It owns public/css/tokens.css and parts.css, which the customer ordering plan started. Every page uses them, and a test fails on any raw color, size or spacing outside tokens.css.
- The shared parts, the oxcart band along the header (one SVG file of our own), and the layouts at 1280 and 390 px for all four pages.
- The browser checks from the design spec: axe-core on every screen state at both widths, no sideways scrolling, target size, the long-text set, and the 16 reference images with toHaveScreenshot, using the fixed clock and the demo data.
- Any class or method the plan adds goes into 03-class.mmd in this same run, with no new diagram files. Render it with npx @mermaid-js/mermaid-cli@12.2.0, look at the picture, and make sure no lines cross.
```

Context: the design spec, the four feature plans, constitution 1.3.0, and `03-class.mmd`.

Default output (`69ccbeb`): `plan.md` with a test plan by requirement and no Complexity Tracking entries; `research.md` with 13 decisions; `data-model.md` with the design values, the two data sets and the screenshot review record; `contracts/tokens-and-parts.md`, `contracts/layouts.md` and `contracts/browser-checks.md`; `quickstart.md`. It checked every color pair for contrast and dropped one that failed. The design adds no class or method, so the class diagram stayed as it was. It listed changes the earlier plans needed but did not make them.

What I changed after the default:

| Commit | Change | Why |
|---|---|---|
| `ff8f0eb` | The customer ordering, staff, tracking and menu admin plans now say what the design plan says: the shared confirm dialog, the staff reference images, every page test through one shared check, the focus ring and the stale warning | No plan should say something different from another, or analyze and the build would follow the wrong one. |
| `ab19e12` | The design spec asked for two dishes that could not exist; it now names two real ones | A dish can't be nut free and contain nuts, or be sold out with some left. A later step fixed an earlier spec. |

## 5. Tasks

### 5.1 Customer ordering

Branch: `04-tasks-ordering`, a new Claude Code session.

```text
/speckit-tasks Make the tasks for customer ordering (specs/001-customer-ordering). It is the first feature built, so its first tasks set up the project the other four features build on: package.json, the server, the database and its migrations, setup, the shared design files the plan starts, and the test harness. Every requirement's test comes before its code, as the constitution says. Group the tasks by story (A1 to A5) so each story can be built and checked on its own, and mark the tasks that can run in parallel.
```

Context: the customer ordering plan, research, data model, contracts and quickstart, and the design plan's shared files.

Default output (`b6c8934`): `tasks.md` with 64 tasks: 4 for the project files, 18 for the shared base, then A1 (8), A2 (5), A3 (10), A4 (5), A5 (9) and 5 for polish. 32 are marked as able to run in parallel. Every story's tests come before its code, and every FR and SC in the spec appears in at least one task.

What I changed after the default: nothing. Its five choices all made sense to me: story labels A1 to A5 to match the spec, the long-text checks wait for menu admin (only menu admin can make those dishes), the shared design test files start here because this page is built first, one extra setup test that protects the database on Railway, and a status file for the keyboard pass.

Sample of 10 tasks:

| Task | What it shows |
|---|---|
| T001 | The project starts with no runtime libraries |
| T007 | A test is written before the database rule it checks |
| T011 | Migrations that are safe on Railway's disk |
| T019 | One shared check for design and accessibility |
| T036 | Place-order tests against a real server |
| T040 | One transaction per order |
| T048 | Search ignores accents ("pina" finds "piña") |
| T052 | Tests for two orders racing for the last stock |
| T056 | Stock is lowered inside the order |
| T061 | Reference images only after I approve them |

### 5.2 Staff order management

Branch: `04-tasks-staff`, a new Claude Code session.

```text
/speckit-tasks Make the tasks for staff orders (specs/002-staff-orders). It is built after customer ordering, so it starts where specs/001-customer-ordering/tasks.md ends and does not repeat the project setup. Every requirement's test comes before its code, as the constitution says. Group the tasks by story with the labels B1 to B5, so each story can be built and checked on its own, and mark the tasks that can run in parallel.
```

Context: the staff orders plan, research, data model, contracts and quickstart, and the customer ordering tasks it continues.

Default output (`7498ace`): `tasks.md` with 60 tasks, T065 to T124: 1 to check the starting point, 14 for the shared base, then B1 (11), B2 (7), B3 (10), B4 (8), B5 (3) and 6 for polish. 34 can run in parallel. Every FR and SC in the spec appears in a task.

What I changed after the default: nothing. Its six open choices made sense: the test clock is moved by a message only a test can send, later stories add their fields so their tests fail first, the demo orders wait for B3 to move them, the long-text checks wait for menu admin, the Menu link waits for menu admin, and the old setup test now expects database version 2.

Sample of 10 tasks:

| Task | What it shows |
|---|---|
| T072 | A test clock that only tests can move |
| T073 | Migration step 2, added after step 1 |
| T074 | Passwords stored as scrypt hashes |
| T080 | Sign-in tests first: the same message for a wrong user or a wrong password |
| T085 | Sessions and the wrong sign-in limit |
| T088 | The router checks the session and the website for every staff route |
| T098 | 100 pairs of changes sent at the same moment |
| T103 | The version check and the history inside one transaction |
| T111 | A note is marked handled only once |
| T118 | The command that takes an employee off the staff |

### 5.3 Order tracking

Branch: `04-tasks-tracking`, a headless Claude Code run (`claude -p`) from one script while I was away.

```text
/speckit-tasks Make the tasks for order tracking (specs/003-order-tracking). It is built after staff orders, so it starts where specs/002-staff-orders/tasks.md ends and does not repeat what 001 and 002 already set up. Every requirement's test comes before its code, as the constitution says. Group the tasks by story with the labels C1 to C5, so each story can be built and checked on its own, and mark the tasks that can run in parallel.
```

Context: the order tracking plan, research, data model, contract and quickstart, and the staff orders tasks it continues. The script ran it on 2026-11-29, from 16:44 to 16:49.

Default output (`91f66a8`): `tasks.md` with 47 tasks, T125 to T171: 1 to check the starting point, 6 for the shared base, then C1 (8), C2 (6), C3 (5), C4 (6), C5 (9) and 6 for polish. 27 can run in parallel. Every FR and SC in the spec appears in a task. It adds no migration, no new table and no new library.

What I changed after the default: nothing yet. Analyze, in the next section, checks these tasks. The run made three choices of its own, still to be checked. The stories are built in order: C1, then C2 and C3, then C4 and C5. The SC-001 load test is in C1, because C1 builds the server side it checks. C1 sends every field from the start, and each later story fills in its own.

Sample of 10 tasks:

| Task | What it shows |
|---|---|
| T130 | The usability test is written before any page code |
| T131 | All 16 tracking screens get the shared checks at both widths |
| T132 | Tests first: every wrong link gets the same "not found" |
| T141 | When checks fail, the page warns but keeps the last status |
| T147 | A cancel reason with code in it shows as plain text |
| T151 | Two taps at once on 100 orders save one time each |
| T154 | "I got it" is checked and saved in one transaction |
| T157 | A name or phone sent with a note is stored nowhere |
| T164 | A labelled form whose messages screen readers read out |
| T167 | Reference images only after I approve the screenshots |

### 5.4 Menu admin

Branch: `04-tasks-menu-admin`, a headless Claude Code run (`claude -p`) from one script while I was away.

```text
/speckit-tasks Make the tasks for menu admin (specs/004-menu-admin). It is built after order tracking, so it starts where specs/003-order-tracking/tasks.md ends and does not repeat what 001 to 003 already set up. Every requirement's test comes before its code, as the constitution says. Group the tasks by story with the labels M1 to M5, so each story can be built and checked on its own, and mark the tasks that can run in parallel.
```

Context: the menu admin plan, research, data model, contract and quickstart, and the order tracking tasks it continues. The script ran it on 2026-11-29, from 16:49 to 16:58.

Default output (`a29a299`): `tasks.md` with 57 tasks, T172 to T228: 1 to check the starting point, 8 for the shared base, then M1 (8), M2 (9), M5 (8), M3 (5), M4 (10) and 8 for polish. 32 can run in parallel. Every FR and SC in the spec appears in a task. The stories go in priority order, so M5 comes before M3 and M4.

What I changed after the default: nothing yet. Analyze, in the next section, checks these tasks. The run made three choices of its own, still to be checked. A tag given twice is refused as an unknown tag (T216). An end date that is not a real day is refused as a bad request (T208). The long-text checks on the menu, board and tracking pages wait for the design feature.

Sample of 10 tasks:

| Task | What it shows |
|---|---|
| T174 | Test first: migration step 3 keeps the orders already placed |
| T180 | All 23 menu admin screens get the shared checks |
| T183 | Sold out, ended, nuts and tags in words, not color alone |
| T190 | A change from another website is refused, even signed in |
| T194 | Each dish save is checked and written in one transaction |
| T198 | 100 pairs of saves at once: one saved, one refused |
| T201 | One history entry per changed field: old, new, who, when |
| T206 | Tests first: a dish ends at midnight, Costa Rica time |
| T211 | Tests: placed orders keep the old dish name and price |
| T224 | Reference images only after I approve the List screenshots |

### 5.5 Design

Branch: `04-tasks-design`, a headless Claude Code run (`claude -p`) from one script while I was away.

```text
/speckit-tasks Make the tasks for the design (specs/005-design-system). It is built last, after menu admin, so it starts where specs/004-menu-admin/tasks.md ends. The earlier features already started tokens.css, parts.css and the browser checks; these tasks finish them, and add the long-text set to every page now that menu admin can make those dishes. Every requirement's test comes before its code, as the constitution says. Group the tasks by story with the labels D1 to D6, so each story can be built and checked on its own, and mark the tasks that can run in parallel.
```

Context: the design plan, research, data model, three contracts and quickstart, the menu admin tasks it continues, and the parts of `tokens.css`, `parts.css` and the browser checks that the earlier features built. The script ran it on 2026-11-29, from 16:58 to 17:05.

Default output (`6922129`): `tasks.md` with 49 tasks, T229 to T277: 1 to check the starting point, 4 for the shared base, then D1 (5), D2 (7), D3 (9), D4 (4), D5 (7), D6 (6) and 6 for polish. 34 can run in parallel. D3 adds the long-text set to the menu, tracking and staff tests (T246 to T248). The earlier features built most of the CSS, so a test that passes on its first run has its rule taken out once, to see it fail. Not every FR and SC has a task here: 8 are left to the browser checks from customer ordering that every page test runs, and FR-D5-02 (no blank page in any state) is only in the last task, which checks that every ID has a test.

What I changed after the default: nothing yet. Analyze, in the next section, checks these tasks. The run made six choices of its own, still to be checked. The 11 icon files are in the shared base, because four stories use them. The check for outside links lets the SVG `xmlns` line through and skips JS comments. The grayscale screenshot test turns off the page's security rules for that one test, since they block inline styles. The confirm dialog gets no motion, because FR-D6-01 does not list it. The spacing rule also allows `auto`, `--band-height` and `--bar-height`, which the data model's wording does not (T234). An order the long-text menu test places gets #100000 or higher, past the spec's longest number, #99999.

Sample of 10 tasks:

| Task | What it shows |
|---|---|
| T230 | Test first: icon files are only shapes, with no color |
| T234 | Tests: nothing loads from another website, not even fonts |
| T235 | The painted band is hidden from screen readers and never moves |
| T239 | Status labels in grayscale, for me to tell apart by eye |
| T240 | Dialogs keep keyboard focus inside and give it back |
| T246 | The menu's screens checked again with the longest texts |
| T255 | On a small phone, the status shows without scrolling |
| T259 | A test that the 78 screen states match the spec |
| T266 | Every color pair is tested for readable contrast |
| T274 | New reference images only after I approve all 16 again |

## 6. Analyze

Branch: `04-tasks-design`, five headless Claude Code runs (`claude -p`) from the same script as the last three task runs, while I was away.

```text
/speckit-analyze Check specs/001-customer-ordering: its spec, plan and tasks against each other, against the constitution, and against the other four features. Report only. Change no files.
```

The script sent the same prompt for each feature, with its own folder in place of `001-customer-ordering`: `002-staff-orders`, `003-order-tracking`, `004-menu-admin` and `005-design-system`.

Context: each feature's spec, plan and tasks, constitution 1.3.0, and the other four features. The script ran the five on 2026-11-29, from 17:05 to 17:30.

Default output (`ca9f3a3`): five reports in `docs/sdd-log/analyze/`, one per feature. Each run says it changed no files. Together they list 94 findings:

| Feature | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|
| 001 Customer ordering | 19 | 2 | 3 | 7 | 7 |
| 002 Staff orders | 17 | 2 | 3 | 5 | 7 |
| 003 Order tracking | 18 | 0 | 2 | 7 | 9 |
| 004 Menu admin | 18 | 2 | 3 | 3 | 10 |
| 005 Design | 22 | 0 | 5 | 7 | 10 |
| Total | 94 | 6 | 16 | 29 | 43 |

Many findings show up in more than one report. Claude Code merged the duplicates and checked each finding against the files. That left 80 findings: 57 confirmed, 1 wrong (003 U2), 1 unclear (003 C1, whether Railway's own request logs keep the tracking token), and 21 low ones not checked.

What I chose to fix:

| Decision | Where |
|---|---|
| Browser tests count, and a written usability procedure counts until there are test users | Constitution 1.4.0 (6.1) |
| A staff save that fails on the network says so | Staff orders spec (6.2) |
| 28 fixes: the 13 that would break a test or stall the build, and 15 medium ones | Plans, research, data models, contracts and tasks (6.3) |

The spec wording findings and the other low ones are left for later. Three of them are marked critical: the FR-AX groups name no story (001 D2, 002 D2), and FR-M3-02 is two sentences (004 C2). None of them stops the build.

### 6.1 Constitution 1.4.0

Branch: `05-analyze-fixes`, a headless Claude Code run (`claude -p`) from a second script while I was away. The same script then made the changes in 6.2 and 6.3 and built customer ordering (section 7).

```text
/speckit-constitution Two changes, as version 1.4.0. 1. Principle I: a requirement may be tested with node --test, or with playwright test where it needs a real browser. 2. Principle I and the done gate: a usability target with no test users yet counts as met by a written procedure with a pass mark, written before the code, and is reported as not measured until it is run. Change nothing else.
```

Context: constitution 1.3.0. Principle I named only `node --test`, but analyze found about 10 requirements per feature that only a browser test checks (001 D1, 004 C1). It also found two usability targets, SC-002 in customer ordering and SC-003 in order tracking, that need 10 test users I don't have. The script ran it on 2026-11-29 at 22:27.

Result (`893f2c5`): version 1.4.0, a minor bump. Principle I now allows `playwright test` where a requirement needs a real browser. Principle I and the done gate now say a usability target with no test users yet counts as met by its written procedure, and is reported as not measured until it is run. Nothing else changed. The run noted that Principle IV still asks for a Complexity Tracking entry for each development tool. That rule stays as it is.

### 6.2 Staff orders: failed saves

Branch: `05-analyze-fixes`, the same script.

```text
In specs/002-staff-orders/spec.md, add one requirement: when a staff save (a status move, Mark handled, or sign-in) gets no answer, times out or gets a server error, the system shall keep what was typed, change nothing on screen, and show 'Not saved. Check the connection.' as part of the Change refused screen state. Add it to that screen state and add one acceptance scenario. Then add its test and its code to specs/002-staff-orders/plan.md (Test Plan) and specs/002-staff-orders/tasks.md (in the existing B3 browser test and page tasks, no new task IDs). Change no other file. Don't run git.
```

Context: analyze found that `/staff` shows nothing when a save fails on the network (002 D1, critical), and the constitution asks every page for an error state. The message goes inside the Change refused state, not a new state, which would change the state counts in five files. The script ran it at 22:28.

Result (`4ed708b`): FR-B3-14 in the spec, the Change refused state covers the case, and Story 3 has a new scenario 10. #12 is Ready, Luis presses Confirm cancel with a reason typed, and the request fails. #12 still shows Ready, his reason stays in the field, and he sees "Not saved. Check the connection." The plan's Test Plan, T100 (the B3 browser test) and T106 (the B3 page code) cover a move, a cancel and a sign-in, and every staff save gets a 5-second timeout. One gap is still open: Mark handled comes in B4, so no task tests it when the connection fails. The run says that check would go in T109.

### 6.3 The 28 fixes

Branch: `05-analyze-fixes`, the same script.

```text
Apply every fix in docs/sdd-log/analyze/fixes.md to the plan, research, data-model, contracts and tasks files of the five features in specs/. Change no spec.md and not the constitution. Keep every task ID; a new task takes the ID before it plus a letter, like T227a. Then check that each of the 28 fixes is done and list any you could not do, with the reason. Don't run git.
```

Context: `docs/sdd-log/analyze/fixes.md`, my list of the 28 fixes with the reason for each, and the files of the five features. The script ran it on 2026-11-29, from 22:29 to 22:36.

Result (`1c7498a`): all 28 done, none left. It changed 18 files across the five features, and no spec or constitution. Every task ID stayed. Two tasks are new, T224a and T275a, and T101 moved below T105.

| Feature | What changed |
|---|---|
| 001 Customer ordering | T021 runs the demo data on the open-clock server only. T036 raises the stock before it places many orders. After Place order, the confirmation always says "Received", any other answer unlocks the cart with "Something went wrong. Try again.", and the locked cart's controls point to the reason (T044, `cart-module.md`). |
| 002 Staff orders | T092 expects the times the demo data really has. T101 moved after T105, whose route it uses. The username check covers every character. A move locks the move buttons until it is answered. T082 raises the stock, on Railway too. |
| 003 Order tracking | The tracking states come right after the menu states, and "Ready tapped" is "Ready, tapped". The optional index is migration step 4, because 004 uses step 3. T133, T151 and T157 raise the stock. The 5-second stale rule applies only when the page comes back into view. |
| 004 Menu admin | Its states go last. Stock 0 on a dish on sale is saved; a save is refused only when it puts a dish on sale with 0 left. A new dish may start at stock 0. New T224a updates the 6 staff reference images after I approve them, because the Menu link changes the staff header. T225 adds a keyboard pass for `/staff`. |
| 005 Design | The Ready total is ₡2,800. The checkpoints let the 16 reference images fail until T274 replaces them. New T275a is the VoiceOver pass on the four pages. A 13th check finds blank pages. Dish cards have no quantity field. The long-text set gets ingredients, a seasonal dish and unique names. Two empty states are added, the status fade runs only on a real change, and each image approval holds the image's hash. |
| All five | Each done gate (T064, T124, T171, T228, T277) looks for its IDs only in its own feature's test files. |

The run made two choices of its own. For the stock on Railway, it chose a hand step on a test deploy: raise the stock with `railway ssh` and `openDb`, during opening hours. For the image approvals, it used a hash, not a date, because dates change when files are checked out.

What I changed after the fixes: nothing yet. The run saw two problems and left them. In 002, T092 also checks the cancelled order #5, which only exists after T101 (FR-B2-04). And the approval rows that T061, T120, T167 and T224 write have no hash, so this works only while T274 rewrites all 16 before the design tests run.

## 7. Implement

### 7.1 Customer ordering

Branch: `06-implement-ordering`, three headless Claude Code runs (`claude -p`) from the same script as the analyze fixes, while I was away. Each run built one part of the tasks, and the script committed after each one.

Context: `specs/001-customer-ordering` after the analyze fixes (tasks, plan, research, data model, contracts and quickstart), and the design contracts the tasks point to. The script ran the three on 2026-11-29, from 22:36 to 23:38.

Run 1, the project files and the shared base (`16aad85`, 22:36 to 22:49):

```text
/speckit-implement Build customer ordering (specs/001-customer-ordering), tasks T001 to T022 only: the project files and the shared base. Work in order, write each test before its code and see it fail, and tick each task in specs/001-customer-ordering/tasks.md when it is done. Run npm install and npx playwright install chromium when you need them. Don't run git. If a task can't be done, leave it unticked, say why at the end, and go on. End with which tasks are done, which tests pass, and which fail.
```

Run 2, stories A1 to A3 (`2260d4c`, 22:49 to 23:26):

```text
/speckit-implement Build customer ordering (specs/001-customer-ordering), tasks T023 to T045 only: stories A1, A2 and A3. T001 to T022 are already done. Work in order, write each test before its code and see it fail, and tick each task in specs/001-customer-ordering/tasks.md when it is done. Run npm install and npx playwright install chromium when you need them. Don't run git. If a task can't be done, leave it unticked, say why at the end, and go on. End with which tasks are done, which tests pass, and which fail.
```

Run 3, stories A4 and A5 (`e202b19`, 23:26 to 23:38):

```text
/speckit-implement Build customer ordering (specs/001-customer-ordering), tasks T046 to T059 only: stories A4 and A5. T001 to T045 are already done. Stop before T060, which needs Ian. Work in order, write each test before its code and see it fail, and tick each task in specs/001-customer-ordering/tasks.md when it is done. Run npm install and npx playwright install chromium when you need them. Don't run git. If a task can't be done, leave it unticked, say why at the end, and go on. End with which tasks are done, which tests pass, and which fail.
```

Each run says every test failed first, before its code.

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 1 | T001 to T022, all 22 | 16 of 16 pass | 36 of 36 fail, as T021 expects: no story has added its screen states yet |
| 2 | T023 to T045, all 23 | 58 of 58 pass | 50 pass, 9 fail: Open at both widths (no reference image until T061), the A4 and A5 states at both widths, and the shared "states never checked" error |
| 3 | T046 to T059, all 14 | 77 of 77 pass | 63 pass, 2 fail: Open at 1280 and 390, only on check 12, because the reference images wait for T061 |

After the third run the script ran `npm test` once more: 77 of 77 pass, 0 fail. `npm test` runs only the `node --test` files, not the browser tests.

Where the build went past the tasks, from the runs' own reports:

| Change | Why |
|---|---|
| `test/a2-cart.test.js`: the max_99 test now uses a dish with stock 999. It is the one existing test the build changed. | With the A5 stock limit, 99 of Chicken casado (stock 40) is refused with "only 40 left" before the 99 limit is reached. |
| The browser run rewrote the review screenshots in `test/browser/screenshots/menu/`. They now show the search bar. | A4 added the search field and the tag buttons. T060's review looks at these new versions. The folder is not committed. |
| `src/db.js`: `busy_timeout` is set before `journal_mode = WAL` | A second connection failed at once with "database is locked" instead of waiting. The A3 tests hit it, and it could happen in production too. |
| Check 1 loads axe-core with `page.evaluate`, not `page.addScriptTag` | The page's security policy blocks the added script. This way the policy stays on in the browser tests. |
| Check 4 lets the cart bar cover content whenever the page can scroll, not only once it is scrolled | A cart bar at the bottom of a long page covers some content even at the top. Check 6 still checks the end of the page. |

Rows 1 and 4 of `specs/005-design-system/contracts/browser-checks.md` still describe the old checks.

What I changed after the default: nothing yet. T060 to T064 are still open. The third run stopped before T060, as the prompt asked, and the five are unticked in `tasks.md`.

| Task | What is left |
|---|---|
| T060 | Run the browser tests and review every menu screenshot against the design checklist |
| T061 | After I approve the Open screenshots, write the two reference images and the review rows |
| T062 | The keyboard-only pass at 1280 and 390, recorded in `status.md` with SC-002 "not measured" |
| T063 | Quickstart sections 1 and 2 by hand, from a fresh clone |
| T064 | Check that every FR and SC ID has a test in this feature's own test files |
