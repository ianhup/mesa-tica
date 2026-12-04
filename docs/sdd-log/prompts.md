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

### 7.2 Review fixes and staff orders

Branches: `07-review-fixes` and `08-implement-staff`, headless Claude Code runs (`claude -p`) from one script, `run-build.sh`, while I was away. The script made one branch per step, ran each prompt, committed after each run, and ran `npm test` after each feature. It stopped at the first failed run or the first red `npm test`. It stopped twice during staff orders, so I started it again twice, with `run-build-resume.sh` and `run-build-resume2.sh`. The second resume went on to build 7.3 to 7.5.

Before the script, I closed T060 to T064 of customer ordering by hand (`5bd31a8`): the menu screenshots reviewed, Open approved, the keyboard pass done and the quickstart fixed. The script checked that the tree was clean and started from there on 2026-11-30 at 16:14.

Every implement prompt in 7.2 to 7.5 ends with the same rules, which the script keeps in `$RULES`:

```text
Work in order, write each test before its code and see it fail, and tick each task in tasks.md when it is done. Some tasks may already be done from an earlier attempt that lost its connection: check the ticks in tasks.md and the files, and go on from there. Run npm install and npx playwright install chromium when you need them. Skip every task that needs Ian: approving screenshots or writing reference images, the keyboard-only pass, running the quickstart by hand, and the VoiceOver pass. Leave those unticked. Never write Ian as the reviewer or approver of anything, and never change an approved row in screenshot-review.md. Don't run git. If a task can't be done, leave it unticked, say why at the end, and go on. End with which tasks are done, which tests pass, and which fail.
```

The first attempt at staff run 1 had the same rules without the second sentence. I added it after the internet dropped.

#### Review fixes

Before building staff orders, we reviewed customer ordering at 1280 and 390. The spec and the plan were right, so I put the fixes in the tasks (`52eb4d0`, 16:14 to 16:18):

```text
We ran a review of customer ordering at 1280 and 390 before building staff orders. The spec and the plan are right, so I want the fixes in the tasks, not in the plan. Fix these:
1. Customer ordering, FR-A5-02. At 390, when the customer presses Add past the stock left or past 99, nothing shows on the screen. "Only 3 left" only goes to the screen reader. Add a task to specs/001-customer-ordering/tasks.md: a browser test at 390 that fails now, then the fix, so the message shows on the dish card next to Add.
2. Staff orders, T092. It checks cancelled order #5, but order #5 only exists after T101. Move T092 after T101, or let T092 make its own cancelled order.
3. Staff orders, failed save. No task tests "Mark handled" when the connection fails. Add a test task next to T109 that expects "Not saved. Check the connection."
4. Design system. Rows 1 and 4 of specs/005-design-system/contracts/browser-checks.md still describe the old checks. Change them to match the browser tests we have now.
5. Customer ordering, keyboard. After Place order by keyboard, focus drops to the page body, so nothing shows where you are. Add a task to specs/001-customer-ordering/tasks.md: a browser test that fails now, then the fix, so focus moves to the confirmation, the way Remove and Dismiss already move focus.
Keep every task ID; a new task takes the ID before it plus a letter. Then do tasks 1 and 5, test first. Run npm test and npm run test:browser and tell me what fails. Don't change spec.md or plan.md. Don't run git.
```

All five are done. The three new browser tests failed first, for the reasons the review found.

| # | What the run did |
|---|---|
| 1 | New T059a (test) and T059b (fix). A refused Add shows its message on the dish card at every width, and still announces it. The test checks "Only 3 left" on the Beef empanada and "Enter a whole number from 1 to 99" on a line at 99. |
| 2 | T092 cancels #5 itself through `openDb` and puts it back afterwards. The run chose this over moving T092, so the order panel checks don't wait for T101. |
| 3 | New T109a. A failed Mark handled expects "Not saved. Check the connection.", the note still unhandled and the badge still "1". |
| 4 | Rows 1 and 4 of `browser-checks.md` match the tests: axe-core runs with `page.evaluate`, and the overlap check skips fixed boxes whenever the page is taller than the window. |
| 5 | New T045a (test) and T045b (fix). After Place order by keyboard, focus moves to "Order #n" at 1280 and 390. |

`npm test`: 77 of 77 pass. Browser tests: 68 of 68 pass, with the approved Open images. Left: T019 still says axe-core loads with `page.addScriptTag`. The prompt only named rows 1 and 4, so the run left it.

#### Staff orders

Run 1, first attempt (16:18 to 16:33):

```text
/speckit-implement Build staff orders (specs/002-staff-orders), tasks T065 to T090 only: setup, the shared base and story B1. Customer ordering (001) is built. $RULES
```

The internet dropped at 16:33, in the middle of this run, and the script stopped. Its work stayed in the tree, not committed. Its log was overwritten by the second attempt. I started `run-build-resume.sh` at 19:16. It starts on `08-implement-staff` with that partial work, and a run that loses the connection waits 2 minutes and tries again, up to 3 times.

Run 1, second attempt (`2b0b467`, 19:16 to 19:26):

```text
/speckit-implement Build staff orders (specs/002-staff-orders), tasks T065 to T090 only: setup, the shared base and story B1. Customer ordering (001) is built. An earlier run did part of this before the internet dropped. $RULES
```

Run 2, stories B2 and B3 (`a5a38dd`, 19:26 to 20:02):

```text
/speckit-implement Build staff orders (specs/002-staff-orders), tasks T091 to T107 only: stories B2 and B3. T065 to T090 are done. $RULES
```

Run 3, stories B4 and B5 and polish (`26d4b87`, 20:02 to 20:18):

```text
/speckit-implement Build staff orders (specs/002-staff-orders), tasks T108 to T124 only: stories B4 and B5 and the polish phase. T065 to T107 are done. $RULES
```

Then `npm test` failed at 20:19, only on the SC-001 load test from customer ordering. The staff runs had already seen it fail now and then with ECONNRESET, and run 1 showed it failed without their changes too. I wrote a fix and started `run-build-resume2.sh` at 20:26. Its first step fixed the test (`3bc1fdc`, 20:26 to 20:28):

```text
The SC-001 load test in test/sc-load.test.js fails now and then with ECONNRESET. Each of the 100 loads asks for /, the CSS, the JS and /api/menu all at once, so the test opens about 400 connections together, and macOS only queues 128 (kern.ipc.somaxconn). The reset comes from my Mac, not from the app. Change the test so each of the 100 users loads /, the CSS, the JS and /api/menu one after another on one kept-alive connection, like a browser does. Keep the SC-001 target: p95 under 2 s for 100 users at once. Check test/sc-staff-load.test.js for the same problem and fix it the same way if it has it. Run npm test three times and tell me the results. Don't change spec.md or plan.md. Don't run git.
```

The load test is fixed. Each user now has one kept-alive connection, so the test opens 100 connections at once, not about 400. It fails if a request does not reuse its user's connection. The target is the same. `sc-staff-load.test.js` never comes near 128 connections, so it stayed as it was.

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 1 | T065 to T090, all 26. The first attempt had done T065 to T079, and written T080 to T083 without ticking them. | 115 of 115 pass | 95 pass, 25 fail: Board at both widths on check 12 only (no reference image until T120), the 11 B2 to B4 states at both widths, and the "states never checked" error |
| 2 | T091 to T107, all 17 | 133 tests. SC-001 failed in 3 of 4 full runs. | 122 of 135 pass. 13 fail: Board, Ready and Cancelled on check 12, the three B4 states at both widths, and the "states never checked" error |
| 3 | T108 to T118, the new T109a, and T124. T119 to T123 left. | 150 of 151 pass. SC-001 failed. | 136 of 142 pass. 6 fail: Board, Ready and Cancelled on check 12 only |
| Load test fix | — | 151 of 151 pass, three times. SC-001 takes about 270 ms. | — |

Where the build went past the tasks, from the runs' own reports:

| Change | Why |
|---|---|
| `saveStatus(number, version, from, to, reason, employee, at)` takes the version and the old status | The task's signature had no way to give the version check or the history row's old status. |
| T098 tests 6 allowed moves, not 7 | The lifecycle table has three forward moves and three cancels. |
| While an order is open, the board behind it is not drawn | Checks 4 and 6 count the layers underneath as covering the dialog. |
| The empty All filter says "No orders today" | The spec's pattern would give "No All orders". |
| The Ready state shows the pickup line | The spec's screen table asks for it. |

Left for me after staff orders: T119 (review all 42 staff screenshots; run 3 looked only at the six B4 changed), T120 (approve and write the reference images), T121 (keyboard pass), T122 (quickstart by hand) and T123 (Railway). Run 3 saw one thing for the review: Ready at 390 shows a cream band above the panel in the full-page screenshot.

### 7.3 Order tracking

Branch: `09-implement-tracking`, two headless runs from `run-build-resume2.sh`.

Run 1, setup, base, C1 and C2 (`4d4ebf4`, 20:28 to 20:50):

```text
/speckit-implement Build order tracking (specs/003-order-tracking), tasks T125 to T145 only: setup, the shared base and stories C1 and C2. Features 001 and 002 are built. $RULES
```

Run 2, C3, C4, C5 and polish (`07d42dd`, 20:50 to 21:30):

```text
/speckit-implement Build order tracking (specs/003-order-tracking), tasks T146 to T171 only: stories C3, C4 and C5 and the polish phase. T125 to T145 are done. $RULES
```

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 1 | T126 to T145. T125 left: the staff reference images did not exist yet. | 169 of 169 pass | 161 pass, 31 fail: 6 staff images and tracking Received at both widths on check 12, the 11 states C3 to C5 set up at both widths, and the "states never checked" error |
| 2 | T146 to T166 and T171. T167 to T170 left. | 199 of 199 pass | 204 pass, 12 fail: the 6 tracking and 6 staff key states, on check 12 only |

After run 2, `npm test` passed 199 of 199. Two C1 tests passed before any tracking code existed (SC-004 and SC-005), because the router's 404 and the token code from 001 already did it. They stay as guards.

Where the build went past the tasks:

| Change | Why |
|---|---|
| The tracking route takes the token exactly as sent, not decoded. SC-004 also tries a percent-encoded token. | The router decoded every path segment, so a percent-encoded token could have opened a real order. |
| The status label wraps on a 390 px phone at 200% text | It pushed the page sideways, and shrinking the text would defeat the zoom. |
| The page redraws only when the order changes, and gives focus back | Redrawing every 2 s took focus off "I got it" and would wipe a half-typed note. |
| `canSendNote(order, now, zone)` takes the zone | It can't stay pure without it. The field and the server's check use the same function. |
| The 100-pair tests send their pairs 25 at a time | 200 connections at once overflow the 128 that macOS queues, as in the load test. |

Left for me: T125 (the starting point, once the staff images exist), T167 (approve the tracking images), T168 (keyboard pass), T169 (quickstart by hand), T170 (Railway). The SC-003 procedure is in `specs/003-order-tracking/usability-procedure.md`, marked "not measured".

### 7.4 Menu admin

Branch: `10-implement-menu-admin`, two headless runs from `run-build-resume2.sh`.

Run 1, setup, base, M1 and M2 (`d10e5dd`, 21:31 to 22:03):

```text
/speckit-implement Build menu admin (specs/004-menu-admin), tasks T172 to T197 only: setup, the shared base and stories M1 and M2. Features 001 to 003 are built. $RULES
```

Run 2, M5, M3, M4 and polish (`53864c0`, 22:03 to 22:48):

```text
/speckit-implement Build menu admin (specs/004-menu-admin), tasks T198 to T228 only: stories M5, M3 and M4 and the polish phase. T172 to T197 are done. $RULES
```

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 1 | T173 to T197, it said. T172 left: the staff and tracking images were missing. | 232 of 232 pass | 252 pass, 27 fail: 12 staff and tracking images, List at both widths (T224), the 6 M3 to M5 states at both widths, and the "states never checked" error |
| 2 | T198 to T223 and T228. T224, T224a and T225 to T227 left. | 284 of 284 pass | 328 pass, 14 fail, all on missing reference images: List (2), staff (6), tracking (6) |

After run 2, `npm test` passed 284 of 284. Run 1 said it ticked T173 to T197, but it left T177 unticked. I ticked it on 2026-12-01 (`0e5ef54`).

Where the build went past the tasks:

| Change | Why |
|---|---|
| The customer menu answer strips the dish `version` | Adding `version` to `readMenu()` would have sent it to customers. |
| 002's remove-staff test also undoes step 3 and expects `user_version` 3 | Migration step 3 broke it. |
| The FR-M2-07 test sends "25", not "20" | M3 already has 20 in stock, so "20" would save nothing. |
| Name and Ingredients are two-row text boxes. Enter in Name still saves. | The long-text set showed a 60-character name cut off on a phone. |
| The "sign-in ends during a save" check ends the session in the database | A faked 401 left the session live. |

The run chose three things the spec left open: the History panel's field labels ("Status", "Stock", "Nuts warning"), the price in the edit form as plain digits (`4500`), and Escape closing the end date field like Cancel.

Left for me: T172 (the starting point), T224 (approve List), T224a (approve the staff images again, with the Menu link), T225 (keyboard pass), T226 (quickstart by hand), T227 (Railway).

### 7.5 Design system

Branch: `11-implement-design`, three headless runs from `run-build-resume2.sh`.

Run 1, setup, base, D1 and D2 (`f089eb9`, 22:49 to 23:19):

```text
/speckit-implement Build the design system (specs/005-design-system), tasks T229 to T245 only: setup, the shared base and stories D1 and D2. Features 001 to 004 are built. $RULES
```

Run 2, D3 and D4 (`5ddd2dd`, 23:19 to 23:56):

```text
/speckit-implement Build the design system (specs/005-design-system), tasks T246 to T258 only: stories D3 and D4. T229 to T245 are done. $RULES
```

Run 3, D5, D6 and polish (`40c60bd`, 23:56 to 00:24 on 2026-12-01):

```text
/speckit-implement Build the design system (specs/005-design-system), tasks T259 to T277 only: stories D5 and D6 and the polish phase. T229 to T258 are done. $RULES
```

Most new design tests passed on their first run, because 001 to 004 had already built that part. For each one, the runs took out the rule it checks, saw the test fail and put the rule back.

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 1 | T230 to T245. T229 left: 14 of the 16 reference images did not exist, and the review file had 36 rows, not 156. | 294 of 294 pass | 354 of 370 pass. 16 fail on check 12: 14 images not written yet, and menu Open, which no longer matched because the band and the green Add buttons changed the page. |
| 2 | T246 to T258, all 13 | 294 of 294 pass | 486 pass, 17 fail of 503: the 16 images, and 003's step test, which T258 broke. The run fixed that test and ran it alone, but not the whole suite again. |
| 3 | T259 to T272 and T277. T273 to T276 and T275a left. | 298 of 299 pass. FR-D6-07 fails: it needs 156 review rows. | 501 pass, 16 fail, all on the 16 key images |

The browser run grew to 503 tests because the menu, tracking and staff pages now check every state with the long-text set too.

`npm test` failed at 00:25 on FR-D6-07, which waits for my review. The gate stopped on any red test, so the script ended there, after the last commit, and the final browser run did not happen. In iteration 2 the gate lets FR-D6-07 through.

Where the build went past the tasks:

| Change | Why |
|---|---|
| The header and the band are full width | The band is the window's width at every size. |
| Menu admin has Problems with its badge, linking to `/staff#problems` | FR-D1-12 asks for it on both staff pages. |
| Staff sign-in shows "Enter your username" or "Enter your password" under an empty field | FR-D2-07 needs a refused field, and the browser's own pop-up covered it. |
| A refused cancel reason shows twice: under the field and in the panel message | FR-D2-07 puts it under the field, and 002's tests put it in the panel. The run left the choice to me. |
| The privacy test accepts the SVG `xmlns` line | FR-D1-08 names it as the one exception. It still fails on any real outside link. |
| The FR-D3-10 test uses `page.ariaSnapshot()` | Playwright 1.65 no longer has `page.accessibility.snapshot()`. |
| Hover does not animate, panels fade and slide, and a status label fades only on a real change. Reduced motion is the last rule in `parts.css`. | The D6 motion rules. |
| Check 13 looks at the open dialog when one covers the page | The page behind a dialog is hidden on purpose. |

Four build runs (staff 3, tracking 2, menu admin 2 and design 1) ran one read-only `git status` before they noticed "Don't run git". Nothing was written.

### 7.6 My screenshot review

On 2026-12-01 at 17:31 I looked at all 156 screenshots and the grayscale strip of the status labels in a review page. They came from commit `0e5ef54`. Everything looked good. Claude Code wrote the 156 review rows from my words, and I approved the 16 key screenshots, so their reference images were written (`ae51988`). That closed T119, T120, T167, T224, T224a, T273 and T274.

| What | Result |
|---|---|
| Review rows in `specs/005-design-system/screenshot-review.md` | 156, all pass, reviewer Ian, 2026-12-01 |
| Approved rows | 16: menu Open, tracking Received, Ready and Cancelled, staff Board, Ready and Cancelled, and menu admin List, each at 1280 and 390, each with the image's hash |
| Reference images | 15 are byte for byte the screenshots I reviewed. Staff Ready at 390 differs in 24 of 459,030 pixels, the corners of the focus ring on "Back to board". |
| Menu Open | I had approved it on 2026-11-30 at 15:55 and said it needed a little work on design later. The 2026-12-01 rows replace those. |

What was left after the review:

| Task | What is left |
|---|---|
| T121, T168, T225, T275 | The keyboard-only passes for staff, tracking, menu admin and all four pages |
| T275a | The VoiceOver pass on the four pages |
| T122, T169, T226, T276 | The quickstarts by hand from a fresh clone |
| T123, T170, T227 | The Railway runs |
| T125, T172, T229 | The starting-point checks, which failed while the reference images were missing |

## 8. Iteration 2

Everything passed my review, but I wanted more. Three things started iteration 2:

| Reason | Where it came from |
|---|---|
| The look was too plain | My screenshot review on 2026-12-01. On 2026-11-30 I had already said the menu needed more work on design. |
| I wanted dish photos | The menu looked too plain without them. |
| Anyone could send many fake orders, and the restaurant would cook food nobody picks up | Another team showed it in the peer review on 2026-11-30. |

Branches: `12-iteration-2-specs` for the constitution, the specs and analyze, `13-implement-iteration-2` for the build, and `14-iteration-2-fixes` for the fixes. Two scripts ran them as headless runs: `run-iteration-2.sh` from 18:57 to 20:53, and `run-fixes.sh` from 21:12. They work like the build script: they commit after each run, wait and try again when the connection drops, and run `npm test` after each build. The gate now lets FR-D6-07 through, because new screens wait for my review. Any other red test stops the script.

The iteration 2 prompts use three shared texts:

`$NOGIT`:

```text
Never write Ian as the reviewer or approver of anything, and never change an approved row in screenshot-review.md. Don't run git.
```

`$NEWIDS`:

```text
New tasks take IDs after the highest task ID in any specs/*/tasks.md, written before the code they test. Keep every existing task ID.
```

`$RULES`:

```text
Work in order, write each test before its code and see it fail, and tick each task in tasks.md when it is done. Run npm install and npx playwright install chromium when you need them. Skip every task that needs Ian: approving screenshots or writing reference images, the keyboard-only pass, running the quickstart by hand, and the VoiceOver pass. Leave those unticked. $NOGIT If a task can't be done, leave it unticked, say why at the end, and go on. End with which tasks are done, which tests pass, and which fail.
```

### 8.1 Constitution 1.5.0

Branch: `12-iteration-2-specs`, from `ae51988`.

```text
/speckit-constitution One change, as version 1.5.0. Staff may add one photo to each dish in menu admin. Photos are kept by our own server with the rest of the data, never loaded from another site. There is still no runtime library: the browser makes the photo smaller before it is sent. Every photo has text for screen readers, the dish name. Change nothing else.
```

Result (`9ad2889`, 18:57): version 1.5.0, a minor bump. The approved additions have one new item, the dish photo, approved on 2026-12-01. Principles I to V, the scope, the done gate and governance did not change.

### 8.2 The three spec changes

Menu admin (`954a4b2`, 18:57 to 19:06):

```text
In specs/004-menu-admin/spec.md, dish photos are no longer out of scope (keep categories and dish order out of scope). Add these requirements, with acceptance scenarios and their screen states in the screen states table:
1. Staff can add, replace or remove one photo per dish from the dish's edit form.
2. The photo can be JPEG, PNG or WebP. The browser makes it at most 1200 px wide before sending it, and the server refuses anything over 1 MB or not one of those types with 'Use a JPEG, PNG or WebP photo under 1 MB.'
3. A photo change is saved like any other dish change: one history entry, the dish version goes up, and a save on an old version gets the same conflict as other fields.
4. The customer menu shows the new photo after the next refresh.
Write every requirement as 'The system shall' or 'The system shall not'. Then add the tests and code to plan.md, research.md, data-model.md, contracts/ and tasks.md. $NEWIDS $NOGIT
```

Customer ordering (`884052b`, 19:06 to 19:16):

```text
Two changes to specs/001-customer-ordering/spec.md, with acceptance scenarios and their screen states:
1. Photos. Each dish card shows the dish photo when it has one, with the dish name as its screen reader text, and a designed placeholder when it has none. Photos load lazily and the menu still meets SC-001.
2. Order limit. This came from the peer review on 2026-11-30: another team showed that anyone can send many fake orders and the restaurant cooks food nobody picks up. The system shall accept at most 5 orders from one network address in 15 minutes, and refuse the next with 'Too many orders from this connection. Try again in a few minutes.' A retry of the same submission is not a new order and does not count. The count is kept in memory only. The system shall not store the address in the database, in the order or in any log, and the count is gone after a restart. Behind Railway's proxy the address is the first X-Forwarded-For address; locally it is the connection's address.
Write every requirement as 'The system shall' or 'The system shall not'. Then add the tests and code to plan.md, research.md, data-model.md, contracts/ and tasks.md. $NEWIDS $NOGIT
```

Design (`d515d0c`, 19:16 to 19:25):

```text
I reviewed all 156 screenshots on 2026-12-01. Everything passes, but the look is too plain. Change specs/005-design-system/spec.md for a warmer look, like a real soda menu:
1. Dish cards have the photo on top, or the placeholder from customer ordering, the same size, so the grid stays even.
2. Dish names and prices are bigger and bolder.
3. Deep green and terracotta are used as fills (the header, primary buttons, picked filters), not only as borders.
4. The header is stronger, with the oxcart band bigger.
5. More space between cards and sections.
Keep WCAG 2.2 AA contrast, system fonts, the same design tokens (change values, not names, where you can) and calm motion. Remove 'There are no dish photos'. Add the new screens from customer ordering and menu admin (photos, refused photo, too many orders) to the screen states tables, and update the states count and the registry where the specs and tests use it. The 16 reference images will need my approval again (FR-D6-09); leave them. Then update plan.md, data-model.md, contracts/ and tasks.md. $NEWIDS $NOGIT
```

| Spec | What the run added |
|---|---|
| 004 Menu admin | Story M6 (P3): FR-M6-01 to FR-M6-13, 11 scenarios, SC-012 and SC-013. New states Photo, Preparing photo, Photo not saved yet and Photo refused, and Dish with photo on the menu. A photo is saved through the existing save route as one more field. A new `DishPhoto` table, and a public `GET /photos/{id}`. The server reads the file's first bytes to tell the type and refuses more than 1,048,576 bytes. The browser shrinks the photo on a canvas. Research R16 to R21. Tasks T278 to T297. |
| 001 Customer ordering | Photos: FR-A1-11 to FR-A1-14. SC-001 now counts the page, its styles and scripts and the menu data, and still holds while every photo loads. Order limit: FR-A3-28 to FR-A3-34 and SC-010. The check runs inside the order transaction after the retry lookup, so a retry is never counted, and a refused order does not count either. A 6th order gets `429 too_many_orders` and the cart stays. New states Dish without photo and Refused: too many orders. Tasks T298 to T315. |
| 005 Design | A 4:3 photo frame at the top of every card (FR-D3-21, FR-D3-22, FR-D2-23, SC-010). Dish names 24 px bold and card prices 20 px bold (FR-D2-24). The header filled deep green, with the name in light text at 7.8:1 (FR-D1-15, FR-D1-16). The band at least 24 px tall (FR-D1-13). 24 px between cards and 32 px between sections (FR-D1-17). Only token values changed. 85 states and 170 screenshots. Tasks T316 to T332. |

The runs raised these questions. Analyze picked them up as findings:

| Run | Question |
|---|---|
| 004 | The screenshot test accepts only `Ian` as the reviewer. 001's `ordering-api.md` does not list the new `photo` field. |
| 001 | The first X-Forwarded-For address can be faked. Staff sign-in uses the last one for that reason. The placeholder goes against 004, which said a dish with no photo shows nothing. The order limit needs my approval in Baseline Changes. |
| 005 | 004's T282 and 001's T299 would add the registry rows a second time. |

Two spec runs ran read-only git commands before they noticed "Don't run git": the 001 run one `git diff --stat`, and the 005 run two `git show`. Nothing was written.

### 8.3 Analyze

```text
/speckit-analyze Check only the iteration 2 changes in specs/001-customer-ordering, specs/004-menu-admin and specs/005-design-system: the new requirements and every task after T277. Look for requirements with no task, tasks with no requirement, contradictions between the three specs and with constitution 1.5.0, and anything that breaks the privacy or no-library rules. Write the report to docs/sdd-log/analyze/iteration-2.md. Change no other file. Don't run git.
```

Result (`09cfebd`, 19:25 to 19:30): `docs/sdd-log/analyze/iteration-2.md`. All 46 new or changed requirements have a task, across the 55 tasks from T278 to T332. FR-D2-23 is only partly covered. 18 findings: 3 critical, 5 high, 4 medium and 6 low.

| Finding | What it found | What happened |
|---|---|---|
| C1 | The order limit weakens one-pager A, and its Baseline Changes row says "Not recorded yet" | Fixed in the spec (8.5) |
| C2 | The limit keeps a raw network address in memory, and the constitution says nothing that identifies a customer is stored | I allowed it in constitution 1.6.0 (8.5) |
| C3 | T292 and T310 use mermaid-cli, which no plan lists | I approved it in constitution 1.6.0 (8.5) |
| H1 | The first X-Forwarded-For entry can be faked to get around the limit | Fixed in the spec and the code (8.5) |
| H2 | T298 misses 004's `plan.md` and `data-model.md` | The build had mostly fixed it. The fix run added both files to T298 and fixed 004 research R16. |
| H3 | T282, T294 and T299 would add the registry rows again and lower the counts | The build did T282 and T299 as checks. The fix run set T294 to 21 menu states and 170 screenshots. |
| H4 | FR-D2-23 puts a placeholder in the edit form, but the state tables show "No photo" | FR-D2-23 now covers the menu card only. New T335 checks the edit form. |
| H5 | T285 does not cite `DishChange.field` | T285 now cites it. The code already had it. |
| M1 to M4, D1, L1 to L5 | Medium and low | Left as they are |

### 8.4 The build

Branch: `13-implement-iteration-2`, three headless runs from `run-iteration-2.sh`. Analyze's critical findings were still open, so each prompt told the run to read the report first.

Menu admin photos (`4cc4c72`, 19:30 to 20:13):

```text
/speckit-implement Build only the iteration 2 tasks in specs/004-menu-admin/tasks.md (the ones after T277): dish photos in menu admin. Read docs/sdd-log/analyze/iteration-2.md first and fix any critical finding that blocks these tasks. Store photos under the data folder so Railway's volume keeps them. Dishes in the demo data have no photo. $RULES
```

Customer ordering photos and the order limit (`5f22b64`, 20:13 to 20:37):

```text
/speckit-implement Build only the iteration 2 tasks in specs/001-customer-ordering/tasks.md (the ones after T277): photos on the dish cards and the order limit. Menu admin photos are built. Read docs/sdd-log/analyze/iteration-2.md first. $RULES
```

The fresher look (`72ec569`, 20:37 to 20:49):

```text
/speckit-implement Build only the iteration 2 tasks in specs/005-design-system/tasks.md (the ones after T277): the fresher look on all four pages. Photos and the order limit are built. Read docs/sdd-log/analyze/iteration-2.md first. $RULES
```

| Run | Tasks done | `npm test` | Browser tests |
|---|---|---|---|
| 004 photos | T278 to T291, T293 and T296. T282 was done as a check, because of H3. T292, T294, T295 and T297 left. | 320 of 321 pass. FR-D6-07 fails. | 543 pass, 9 fail: the two new 001 states, which had no setup yet, and the "states never checked" error |
| 001 photos and limit | T298 to T309, T311 and T314. T299 was done as a check. T310, T312, T313 and T315 left. | 331 of 332 pass. FR-D6-07 fails: 14 new screenshots have no review row. | 559 of 561 pass. Menu Open fails at both widths: the cards now show placeholders. |
| 005 fresher look | T316 to T328 and T332. T329 to T331 left. | 332 of 333 pass. FR-D6-07 fails. | 554 pass, 16 fail: 15 key images differ because of the new header, and FR-A1-13, which the run fixed and passed three times alone |

At the end the script ran the whole browser suite (20:53): 555 pass and 15 fail, all on the key images that wait for my approval. Staff Cancelled at 1280 still matches, because its open panel hides the header. The tree was clean.

Where the build went past the tasks:

| Change | Why |
|---|---|
| After a conflict in the edit form, untouched fields take the current values | Save sent back the old value of every field, which undid the other person's change. The photo conflict test found this bug from before iteration 2. |
| A WebP the browser can't save as WebP is saved as JPEG, and the unsaved preview has the dish name as its alt text | Low findings L4 and L5 from analyze |
| T298 also updated 004's `plan.md` and `data-model.md` | Finding H2 |
| The load test gives each user one connection for its photos | 100 users with 12 photo connections each overflowed the macOS queue. |
| A new plate, fork and knife icon, `dish.svg`, for the placeholder | The placeholder needed a shape of our own. |
| Tracking cards are 24 px apart | T327 says 24 px, while `layouts.md` says 32 px. The run followed the task. |

T292 and T310 drew no diagrams: the runs updated the `.mmd` text but did not render it, because mermaid-cli was not approved yet (C3).

### 8.5 The fixes

Branch: `14-iteration-2-fixes`, from `72ec569`, four headless runs from `run-fixes.sh`. I said yes to all three critical findings. The fix prompts use their own `$RULES`:

```text
Write each test before its code and see it fail, and tick each task in tasks.md when it is done. New tasks take IDs after the highest task ID in any specs/*/tasks.md. Skip every task that needs Ian (screenshot approvals, keyboard pass, quickstart by hand, VoiceOver) and leave it unticked. $NOGIT End with what you changed, which tests pass and which fail.
```

Constitution 1.6.0, C2 and C3 (`52c67d8`, 21:12):

```text
/speckit-constitution Two changes, as version 1.6.0. Both come from docs/sdd-log/analyze/iteration-2.md and I approve both.
1. C2, Principle III. The order limit keeps a network address in memory only, for at most 15 minutes, to count orders. That doesn't count as storing personal data. It is never written to the database, an order or a log, and it is gone after a restart.
2. C3, Principle IV. I approve mermaid-cli as a development tool, only to draw the diagrams from the .mmd files. It never runs in the app and adds no runtime dependency.
Change nothing else.
```

Customer ordering spec, C1 and H1 (`d505f5b`, 21:12 to 21:14):

```text
Two fixes in specs/001-customer-ordering from docs/sdd-log/analyze/iteration-2.md.
1. C1. Add the order limit to the Baseline Changes table: one-pager A promised guest ordering with no limit, and I approved the limit on 2026-12-01 because of the peer review on 2026-11-30 (fake orders the restaurant cooks and nobody picks up).
2. H1. FR-A3-31 is wrong: a customer can send their own X-Forwarded-For and get around the limit with a fake first entry. On Railway the limit shall use the last X-Forwarded-For entry, the one Railway's edge adds, the same way staff sign-in does (002 research R3). Locally it stays the connection's address. Fix the requirement, research R24, plan.md, data-model.md if it says it, and tasks.md: add a test task that sends a fake first entry and still gets refused on the 6th order, then the code task.
Don't change other requirements. $NOGIT
```

Build H1 (`b045f34`, 21:14 to 21:16):

```text
/speckit-implement Build only the new H1 tasks in specs/001-customer-ordering/tasks.md: the order limit uses the last X-Forwarded-For entry on Railway, like staff sign-in. Test first: a fake first entry must still be refused on the 6th order. Use the same helper as staff sign-in if you can, so both read the address the same way. $RULES
```

The open high findings (`04a1ce4`, 21:17 to 21:24):

```text
Read docs/sdd-log/analyze/iteration-2.md. For each HIGH finding (H2 to H5), check if the iteration 2 build already fixed it. Fix the ones still open in the specs, plans, tasks and code, test first when code changes, and don't change behaviour beyond what the finding asks. Leave the medium and low findings as they are. At the end, add a short 'What happened to each finding' list to the bottom of docs/sdd-log/analyze/iteration-2.md: C1 to C3 and H1 are fixed by this run's earlier commits; say for H2 to H5 what you did, and for M1 to L5 that they are left. $RULES
```

| Run | What it did | Tests |
|---|---|---|
| Constitution 1.6.0 | Principle III: the order limit may keep an address in memory only, for at most 15 minutes. It is never written to the database, an order or a log. Principle IV: mermaid-cli is approved, only to draw the diagrams. A minor bump. | — |
| C1 and H1 in the spec | The Baseline Changes row's Approved cell says "The spec's owner, 2026-12-01, after the peer review of 2026-11-30", with no name, because `$NOGIT` says never to write me as approver. FR-A3-31 now uses the last X-Forwarded-For entry. A clarification of 2026-12-01 records it. R24 is rewritten: orders use `clientAddress(req)`, like staff sign-in. The plan, data model and `ordering-api.md` match. New T333 (test) and T334 (code). | — |
| Build H1 | T333 failed first: a 6th order with a new fake first entry got `200`. T334 deletes `orderAddress` and passes `clientAddress(req)`. SC-010 now sends `10.0.0.1, {address}`. | `a3-order-limit`: 11 of 11. `npm test`: 332 of 333. FR-D6-07 fails. |
| H2 to H5 | As in the table in 8.3. No app code changed. The new H4 check (T335) passed on its first run, because the edit form already worked that way. The list "What happened to each finding" is at the end of the analyze report. | `npm test`: 332 of 333. FR-D6-07 fails. Browser tests: 555 pass, 15 fail, all on the key images. |

### 8.6 This log and what is left

The last step of `run-fixes.sh` writes this log, sections 7.2 to 8:

```text
Update docs/sdd-log/prompts.md. Keep sections 1 to 6 and 7.1 as they are and write the rest in the same voice and shape: short plain sentences in first person (I), the exact prompts quoted in full in text blocks, a table of what each run did, test numbers, and what was left for me. Add:
- 7.2 to 7.5: the review fixes and the builds of staff orders, order tracking, menu admin and the design system, from $RUNLOGS/2026-11-30/run-build.sh, run-build-resume.sh, run-build-resume2.sh and $RUNLOGS/2026-11-30/build-run/ (the internet dropped once at 16:33 and the flaky load test was fixed; say so).
- My screenshot review on 2026-12-01: all 156 reviewed and 16 key images approved (specs/005-design-system/screenshot-review.md).
- 8. Iteration 2: why (my review said the look was too plain, I wanted dish photos, and the peer review on 2026-11-30 showed fake orders), the constitution 1.5.0 and 1.6.0 changes, the three spec changes, the analyze report and the fixes, and the builds, from $RUNLOGS/2026-12-01/run-iteration-2.sh, $RUNLOGS/2026-12-01/iteration-run/, $RUNLOGS/2026-12-01/run-fixes.sh and $LOGS/.
Use only what the scripts, logs and git log say. Use the commit hashes from git log (reading git is fine). Change no other file. Don't run any git command that writes.
```

The script commits it and then runs the browser tests.

What is left for me:

| Task | What is left |
|---|---|
| T294, T312, T329 | Review the 14 new screenshots, 170 in all, and write their rows. The test accepts only rows with me as reviewer. |
| T330 | Approve the 16 key images again. 15 of them fail now, because of the new header and the placeholders. |
| T292, T310 | Draw the diagrams with mermaid-cli and check that no lines cross. Principle IV still wants a Complexity Tracking row for it in the plans, and 004's plan says it adds no development tools. |
| Baseline Changes | The order limit's Approved cell has no name. The done gate checks that table for my approval, so a later analyze may flag it. |
| T295, T313, T331 | The keyboard passes for the photo field, the photo cards and the new header, with T121, T168, T225 and T275 from 7.6 |
| T275a | The VoiceOver pass |
| T122, T169, T226, T276 | The quickstarts by hand |
| T123, T170, T227, T297, T315 | The Railway runs. T315 also checks on Railway that a fake first X-Forwarded-For entry is still refused. |
| T125, T172, T229 | The starting-point checks |
| 7.5 | Pick one place for a refused cancel reason: under the field or in the panel message |
| M1 to M4, D1, L1 to L5 | The medium and low findings from analyze |

### 8.7 The address on Railway

On 2026-12-02 I ran the Railway checks for both limits, on deployment `9a38a8e5` (commit `42ed05d`). Both failed:

| Check | What happened |
|---|---|
| T315, the order limit (`specs/001-customer-ordering/status.md`), 13:35 to 13:39 | From one computer, 7 orders with no header of mine were all accepted. An 8th with a fake `X-Forwarded-For: 192.0.2.1` got `200` too. Railway's HTTP log shows the same source address for every one of them. |
| T123, the sign-in limit (`specs/002-staff-orders/status.md`), 13:34 to 13:39 | 10 wrong sign-ins each got `401`. The 11th got `401`, not `429`, and a correct sign-in right after got `200`. Nobody was blocked. |

So on Railway the last X-Forwarded-For entry is not one fixed address per computer. It changes from one request to the next, and no count ever reaches the limit. The H1 fix in 8.5 read the wrong entry, for orders and for sign-in.

What Railway says, as I read it on 2026-12-02 (research R24):

| Source | What it says |
|---|---|
| The docs, [Specs and limits](https://docs.railway.com/networking/public-networking/specs-and-limits) | Under Request Headers: "X-Real-IP for identifying client's remote IP." Nothing about X-Forwarded-For, and nothing on whether a value the client sends is replaced. |
| The docs, [Edge networking](https://docs.railway.com/networking/edge-networking) | The edge proxy "adds headers", then traffic goes over Railway's internal network to the app. So there are more hops after the edge. |
| The forum, not the docs, [a question from 2026-09-14](https://station.railway.com/questions/supported-way-to-obtain-a-trusted-client-e09bae3b) | A user's test found a sent X-Real-IP replaced with the real client address, a sent X-Forwarded-For replaced with two entries, and the connection's own address changing within `100.64.0.0/10`. A moderator says X-Real-IP is overwritten at the edge. |

I chose X-Real-IP. On Railway both limits read it. Without Railway, or when it is missing or empty, they use the connection's address. X-Forwarded-For isn't read at all. The docs don't promise that a client can't fake X-Real-IP, so the live check after the deploy is the proof.

Branch: `14-iteration-2-fixes`, at `57a76e4`. One headless script, `run-railway-address.sh`, ran it from 15:02. It waits and tries again when the connection drops, like `run-fixes.sh`, but it makes no commits: I read the diff and commit myself. It is test first. After the tests step it runs the two test files and stops unless FR-A3-31 and FR-B1-19 fail. Then it saves a checksum of the test files and stops if the code step changes one. After the code it runs `npm test`, and only FR-D6-07 may fail. `$NOGIT` is the same text as in 8. `$RUNLOGS` is my run log folder, and `$LOGS` is `$RUNLOGS/2026-12-02/address-run`.

Research R24 and 002's R3 (15:02 to 15:03):

```text
The live check on Railway today failed for both limits (specs/001-customer-ordering/status.md, T315, and specs/002-staff-orders/status.md, T123). From one computer, 8 orders in a row were accepted, the 8th with a fake X-Forwarded-For, and the 11th wrong sign-in got 401, not 429. Railway's HTTP log had the same source address for every request. So the last X-Forwarded-For entry isn't one Railway adds for the customer. It changes from one request to the next.
This is what Railway says, as I read it on 2026-12-02:
- Their docs, https://docs.railway.com/networking/public-networking/specs-and-limits, under Request Headers: "X-Real-IP for identifying client's remote IP." The page doesn't mention X-Forwarded-For, and doesn't say if a value the client sends is replaced.
- Their docs, https://docs.railway.com/networking/edge-networking: "The edge proxy (tcp-proxy) terminates TLS, adds headers, and looks up routing information", then "Traffic is forwarded over Railway's internal network to your deployment." So there are more hops after the edge.
- Their forum, not the docs, https://station.railway.com/questions/supported-way-to-obtain-a-trusted-client-e09bae3b (2026-09-14): a user's test found a sent X-Real-IP replaced with the real client address, a sent X-Forwarded-For replaced with two entries, the client and another proxy hop, and the connection's own address changing within 100.64.0.0/10. A moderator there says X-Real-IP is overwritten at the edge.
I choose X-Real-IP. Rewrite research R24 in specs/001-customer-ordering/research.md and the address part of R3 in specs/002-staff-orders/research.md with this evidence and the links. The decision for both: on Railway the address is the X-Real-IP header, trimmed; without Railway, or when the header is missing or empty, the connection's address. X-Forwarded-For isn't read at all. One helper, clientAddress(req), for both limits. Say plainly that the docs don't promise a client can't fake X-Real-IP, so the live check after the deploy is the proof: every order and every wrong sign-in sends a different fake X-Real-IP and X-Forwarded-For, and the 6th order and the 11th sign-in still get 429. Under alternatives, add the last X-Forwarded-For entry (the decision from 2026-12-01 until this live check, and why it failed) and the connection's address on Railway (an internal address that changes), and keep the first entry. Nothing else changes: the order count stays in memory only, for 15 minutes, and the address is never stored or logged (R22, R23, constitution 1.6.0 Principle III), and R3's RefusedSignIn table stays as it is. Change only R24 and R3. $NOGIT
```

The specs and tasks (15:03 to 15:05):

```text
Research R24 and 002's R3 now say the address on Railway is X-Real-IP. Change the specs and tasks to match.
In specs/001-customer-ordering:
1. FR-A3-31 becomes: 'The system shall, behind Railway's proxy, take the network address from the X-Real-IP header, the one Railway's proxy sets, and otherwise from the connection.' Add a Session 2026-12-02 under Clarifications: the live check showed the last X-Forwarded-For entry changes on every request on Railway, so the limit uses X-Real-IP and doesn't read X-Forwarded-For. It replaces the 2026-12-01 answer.
2. Make plan.md, data-model.md, contracts/ordering-api.md and quickstart.md say the same.
3. In tasks.md, add a section 'X-Real-IP, the address Railway sets (live check 2026-12-02)' after the H1 section, with two tasks. T336, the test first: in test/helpers.js, placeOrder and signIn send address as X-Real-IP, and a new forwardedFor option sends a fake X-Forwarded-For. In test/a3-order-limit.test.js, FR-A3-31 behind Railway: 5 orders with the same X-Real-IP and a different fake X-Forwarded-For each time get 200, a 6th with another fake gets 429 too_many_orders, and another X-Real-IP gets 200. Without Railway, 5 orders each with a different fake X-Real-IP and X-Forwarded-For get 200 and the 6th gets 429, because only the connection counts. SC-010 sends its 3 addresses as X-Real-IP with a fake X-Forwarded-For. FR-A3-33 still finds neither address in the database files or the server output. Run it and see it fail. T338, the code: clientAddress(req) in src/server.js reads X-Real-IP on Railway, else the connection's address, for both limits. Nothing else changes.
4. Rewrite T315's Railway check the same way: every order sends a different fake X-Real-IP and X-Forwarded-For, the 6th still gets 429, and so does a 7th with no header. Keep the rest of T315 and leave it unticked.
In specs/002-staff-orders:
5. In tasks.md, under the same heading, T337, the test first: in test/b1-sign-in.test.js, FR-B1-19 on the Railway server: 10 wrong sign-ins with the same X-Real-IP and a different fake X-Forwarded-For each time get 401, the 11th gets 429, and a correct sign-in from another X-Real-IP gets 200. Its code task is T338 in 001.
6. Quickstart section 6 step 3 and T123's text: 10 wrong sign-ins, each with a different fake X-Real-IP and X-Forwarded-For, then the 11th gets 429. Leave T123 unticked. The 002 spec doesn't name a header, so leave it.
T335 is the highest task ID now, so T336 to T338 are free. Don't change other requirements or other tasks. $NOGIT
```

The tests first, T336 and T337 (15:05 to 15:07):

```text
/speckit-implement Build only T336 in specs/001-customer-ordering/tasks.md and T337 in specs/002-staff-orders/tasks.md: the X-Real-IP tests, before the code. Don't touch anything in src/. Run test/a3-order-limit.test.js and test/b1-sign-in.test.js and see the new tests fail, because the code still reads the last X-Forwarded-For entry. Tick T336 and T337 when they're written and fail for that reason. Leave T338 for the next step. $NOGIT End with which tests fail and why.
```

The code, T338 (15:07 to 15:10):

```text
/speckit-implement Build only T338 in specs/001-customer-ordering/tasks.md: clientAddress(req) in src/server.js reads X-Real-IP on Railway, trimmed, else the connection's address, and doesn't read X-Forwarded-For. Fix its comment too. The order limit and staff sign-in both use it. Nothing else changes: the order limit keeps the address in memory only, and nothing new writes or logs it. Don't change any test: T336 and T337 were written first and are right. If one looks wrong, stop and say why. Run npm test, and tick T338 when it passes. $NOGIT End with what you changed, which tests pass and which fail.
```

This log (from 15:10):

```text
Add section 8.7 to docs/sdd-log/prompts.md, after 8.6: the address on Railway. Keep everything above it as it is, and use the same voice and shape: short plain sentences in first person (I), the exact prompts quoted in full in text blocks, a table of what each run did with test numbers, and what is left for me. Say why: the live checks on 2026-12-02 failed (specs/001-customer-ordering/status.md, T315, and specs/002-staff-orders/status.md, T123), what Railway's docs say (research R24), and that I chose X-Real-IP. Quote every prompt in $RUNLOGS/2026-12-02/run-railway-address.sh in order, the last one too, though it runs after you. Take times and test numbers from $LOGS/ only. Nothing is committed yet, I commit after the run, so give no commit hash for this part. What is left for me: commit and push, check that Railway deploys it, and run T315 and T123 again on Railway with fake X-Real-IP and X-Forwarded-For headers. Change no other file. Don't run any git command that writes.
```

The notes on the start checks, after this log:

```text
The start checks for T125 in specs/003-order-tracking/tasks.md, T172 in specs/004-menu-admin/tasks.md and T229 in specs/005-design-system/tasks.md ran on 2026-12-02. npm test passed every time: T125 151 tests, T172 199, T229 284. npm run test:browser failed every time: T125 6 tests, T172 12, T229 14, all on check 12 in test/browser/checks.js (FR-D6-08, matches the reference image), because the reference images only came in ae51988. So the three checks didn't pass as written. Add one short note under each of the three tasks with its own numbers and that reason. Don't tick them, and change nothing else. $NOGIT
```

| Run | What it did | Tests |
|---|---|---|
| Research | R24 is rewritten: the decision, the three sources with their links, why the last entry failed, that the docs don't promise X-Real-IP can't be faked, and the alternatives (the last entry, the connection's address on Railway, the first entry). It also says FR-A3-31 has to change before the code. 002's R3 has the same rule and points to R24. The `RefusedSignIn` table is the same. | — |
| Specs and tasks | FR-A3-31 now names X-Real-IP. A Session 2026-12-02 clarification replaces the 2026-12-01 answer. `plan.md`, `data-model.md`, `ordering-api.md` and both quickstarts say the same. New T336 and T338 in 001, and T337 in 002, all unticked. T315 and T123 are rewritten with fake X-Real-IP and X-Forwarded-For headers, and stay unticked. | — |
| Tests first | `placeOrder` and `signIn` in `test/helpers.js` send the address as X-Real-IP, and a new `forwardedFor` option sends a fake X-Forwarded-For. FR-A3-31, SC-010 and FR-B1-19 are rewritten. T336 and T337 ticked. | Red: 31 tests, 28 pass and 3 fail. FR-A3-31: the 6th order got `200`, not `429`. SC-010: the 3 addresses share one fake X-Forwarded-For, so the code counted them as one and got `429`, not `200`. FR-B1-19: the 11th wrong sign-in got `401`, not `429`. FR-A3-33 passes: no address in the database files or the server output. |
| The code | `clientAddress(req)` in `src/server.js` reads X-Real-IP on Railway, trimmed, and otherwise the connection's address. It doesn't read X-Forwarded-For. Its comment is rewritten. No test changed. T338 ticked. | `npm test`: 332 of 333. FR-D6-07 fails: 14 screenshots wait for my review. |

Where the runs went past the prompts:

| Change | Why |
|---|---|
| 001's quickstart got a new step 5 in section 5 | Section 5 had no order limit check. |
| T336 and T338 are also in 001's Dependencies order and the Iteration 2 file list | The run said these are order notes, not tasks. |
| T337's heading in 002 comes after T090 | 002's tasks have no H1 section. |
| T338 is ticked though its text says `npm test` still passes | FR-D6-07 still fails, but not because of this code. |

The spec run ran one `git diff --stat` before it noticed "Don't run git". Nothing was written.

What is left for me:

| Task | What is left |
|---|---|
| Commit and push | Nothing is committed yet. I read the diff, then commit and push `14-iteration-2-fixes`. |
| The deploy | Check that Railway deploys the new commit. |
| T315 | Run it again on Railway: every order sends a different fake X-Real-IP and X-Forwarded-For, and the 6th and a 7th with no header must get `429`. |
| T123 | Run step 3 again on Railway: 10 wrong sign-ins, each with a different fake X-Real-IP and X-Forwarded-For, and the 11th must get `429`. A `200` or `401` means X-Real-IP doesn't hold on Railway either. |

## 9. Iteration 3: the screen-reader check

On 2026-12-03 my assistant, Syl, ran an automated screen-reader check on the four pages, on commit `744ea4d`. It read what Chrome hands to a screen reader (the accessibility tree), ran axe-core, and walked each page with Tab. Nobody listened to anything, so it is not the VoiceOver pass (T275a), which is still open. All 62 states had 0 axe violations, but `/` at 390 px, `/staff` and `/staff/menu` failed on two serious issues that axe doesn't test:

| Issue | What the check found |
|---|---|
| Messages in dialogs aren't announced | `#announce` and `#alert` sit outside the dialogs. While the phone cart, the order panel, the problems list or the dish form is open, Chrome hides them, so nothing written to them reaches a screen reader. |
| Focus is lost after a refused save | Place order and the move buttons are off while they save, and focus isn't put back after a refusal, so it drops to the page body. |

I said "Fix it, and no more fixes." Syl wrote the prompt below from its report and gave it to one helper run in Claude Code (Claude Opus 5.5) on a new branch, `15-accessibility-fix`, from `744ea4d`. The run makes no commits: it leaves the changes and a commit script, and I commit and push. `$REPORT` is the check report, which is outside the repo. The rest of the prompt gave the run its rules: fix only these two issues, test first, the commit order, no visual change (every screenshot must stay the same, or the run stops and says why), the app on port 4313 with a data folder outside the repo, and no Railway or GitHub.

```text
THE TWO ISSUES (from an automated screen-reader check today; full details, elements and evidence in `$REPORT`, so read it first):

1. **Dialog announcements are silent.** The two live regions `#announce` and `#alert` sit outside the dialogs. While any modal dialog is open, everything outside it is hidden from the accessibility tree, so the messages are never exposed to screen readers. Affected:
   - the 390 px phone cart: cart total, quantity correction, "Placing your order…", the confirmation, "menu changed";
   - the staff order panel: status change, "Enter a reason", the conflict message;
   - the problems panel;
   - the menu admin dish editor: refused-field alerts, "photo refused", the conflict message.

   This breaks 001 FR-AX-02 at 390 px, 002 FR-AX-02, 004 FR-AX-03 and constitution principle II. Fix it so the messages are exposed while a dialog is open, e.g. a polite and an assertive live region inside each dialog, or moving the shared regions into the open dialog. Use whichever fits the existing code best, with the smallest change.

2. **Focus is lost after a refused save.** The button is disabled while saving and focus isn't put back, so after a staff move conflict, Confirm cancel with no reason, or "menu changed" on `/` at both widths, focus drops to the body. Put focus back on a sensible element per the specs' focus rules: the field with the problem, or the button.
```

The requirements were already there (001 FR-AX-02, 002 FR-AX-02, 004 FR-AX-03 and constitution II), so no requirement changed. For issue 1 the run added tasks T339 and T340 in 001, T341 and T342 in 002, and T343 and T344 in 004, each test task before its code task, and one sentence in research R10 of 001 and R13 of 002 and 004.

Issue 2 stopped before any task was written. The run first tried the fix on the side: on `/`, focus back on Place order, or on the cart heading when Place order is off; on `/staff`, focus back on the reason field, the pressed button, or the order heading when that button is gone. Then it ran the 12 refused states of the screenshot set. 8 of their review screenshots changed, each by the focus ring where focus now goes back: Not confirmed yet, Menu changed (conflict), Refused: closed and Refused: too many orders at 390, and staff Change refused and Conflict at 1280 and 390. `checkState` puts focus back where it was after its Tab walk, so a focused control always shows its ring in the screenshot, and a fix that leaves focus on the page body is no fix. The prompt says to stop when a screenshot can't stay the same, so the trial was taken out, and this branch has nothing for issue 2.

What the run did for issue 1:

| Step | What it did | Tests |
|---|---|---|
| Tasks | T339 to T344 and the three research sentences, all unticked. | — |
| Tests first | Four browser tests, one per dialog, with the names in T339, T341 and T343. Each reads Chrome's accessibility tree over CDP (`Accessibility.getFullAXTree`) while its dialog is open. T339, T341 and T343 ticked. | Red: 4 of 4 fail. Each found no live region at all at its first step: "Cart total ₡8,000", "Order #6 is now Preparing", "Note on #4 marked handled" and "Enter a name". |
| The code | A polite region (`div.vh`) in the phone cart, and a polite and a `role="alert"` region in the order panel, the problems list and the dish form. `announce` and `alertText` still write to `#announce` and `#alert`, and also to the region in the open dialog. A dialog's regions are emptied when it closes. No CSS changed. T340, T342 and T344 ticked. | Green: 4 of 4 pass. |

Both suites, before and after:

| Suite | Before (`744ea4d`) | After |
|---|---|---|
| `npm test` | 332 of 333. FR-D6-07 fails: screenshots wait for my review. | 332 of 333, the same failure. |
| `npm run test:browser` | 555 pass and 15 fail, in two runs. All 15 fail check 12 (FR-D6-08, matches the reference image). | 559 pass and 15 fail. The 4 new tests pass. The same 15 fail check 12, with the same sizes and pixel counts. |

No reference image changed, and no snapshot was updated. The 171 review screenshots don't come out the same twice, even on the old code: six runs of the dish form states on `744ea4d` drew 12 of them in two versions each. So the run counted a screenshot as the same when the old code also draws it. In the full run after the fix, 169 of 171 screenshots are pixel for pixel one the old code drew. The other 2, Add form at 1280 and 390, differ from one by 7 and 22 pixels, each by 1 or 2 steps of 255, on the rounded corners of input fields. Six more runs of the dish form with the fix were the same: every new version is within 43 pixels and 4 steps of an old one. Nothing visible changed.

Where the run went past the prompt:

| Change | Why |
|---|---|
| A screenshot counts as the same when the old code also draws it | The old code doesn't draw the same pixels twice. |
| The commit script stages the first versions of the task files and this log from two patches next to it | So each commit has the tasks ticked as they were at that step. |
| The history and confirm dialogs on `/staff/menu` got no regions | The check lists no message in them. |

What is left for me:

| Task | What is left |
|---|---|
| Commit and push | Nothing is committed. I read the diff, then run `commit-iteration-3.sh` from the report folder. It makes four commits and pushes `15-accessibility-fix`. |
| Issue 2 | I decide: leave focus as it is, or let the focus fix change the 8 screenshots and review them again (FR-D6-07). |
| T275a | The VoiceOver pass is still open. It should listen to the cart, the panels and the dish form too. |

## 10. Iteration 3: focus after a refused save

Section 9 left issue 2 to me. On 2026-12-03 I chose the fix, knowing that it changes 8 review screenshots by the focus ring. I said "fix it" for issue 2 and "no more fixes" beyond it. Syl wrote the prompt below and gave it to one helper run in Claude Code (Claude Opus 5.5) on the same branch, `15-accessibility-fix`, from `3cb6f1f`. The run makes no commits: it leaves the changes and a commit script, and I commit and push. The details of the issue are in the check report from section 9, outside the repo. The rest of the prompt gave the run its rules: fix only this issue, test first, the commit order, no snapshot update and no change to `specs/005-design-system/screenshot-review.md` (my approval of the changed screens is written later, after I look at them), the app on port 4313 with a data folder outside the repo, no Railway or GitHub, and a short page outside the repo with every changed screenshot before and after.

```text
ISSUE 2, the only thing to fix: focus is lost after a refused save. The button is disabled while saving and focus isn't put back, so focus drops to the page body. Seen after:
- a staff move conflict;
- Confirm cancel with no reason;
- "menu changed" on `/` at both widths.

Put focus back per the specs' focus rules: the field with the problem, or the button. A previous attempt found that this adds a visible focus ring to 8 review screenshots:
- at 390: Not confirmed yet, Menu changed (conflict), Refused: closed, Refused: too many orders;
- at 1280 and 390: staff Change refused, staff Conflict.

That is now accepted, because Ian chose the fix. Don't fix other focus losses or anything else; list them instead.
```

The requirements were already there (001 FR-AX-01 and FR-AX-02, 002 FR-AX-01 and FR-AX-02), so no requirement changed. The run added tasks T345 and T346 in 001 and T347 and T348 in 002, each test task before its code task, and one sentence in research R18 of 001 and R13 of 002.

What the run did:

| Step | What it did | Tests |
|---|---|---|
| Tasks | T345 to T348 and the two research sentences, all unticked. | — |
| Tests first | Three browser tests with the names in T345 and T347: `/` at 1280, `/` at 390, and the staff order panel. Each reads `document.activeElement` after each refused save. T345 and T347 ticked. | Red: 3 of 3 fail. Each found focus on the page body at its first step: "menu changed" at 1280, "menu changed" at 390, and Confirm cancel with a reason of spaces. |
| The code | On `/`, after any answer but a confirmation, focus goes to Place order, or to the cart heading when Place order is off. On `/staff`, a refused reason puts focus in the reason field. Any other refusal, a conflict or no answer puts it on the button for the same move if it still shows, else on the order heading. No CSS changed. T346 and T348 ticked. | Green: 3 of 3 pass. |

Both suites, before and after:

| Suite | Before (`3cb6f1f`) | After |
|---|---|---|
| `npm test` | 332 of 333. FR-D6-07 fails: screenshots wait for my review. | 332 of 333, the same failure. |
| `npm run test:browser` | 559 pass and 15 fail. All 15 fail check 12 (FR-D6-08, matches the reference image). | 562 pass and 15 fail. The 3 new tests pass. The same 15 fail check 12, with the same sizes and pixel counts. |

The run also started the app on port 4313, with a data folder outside the repo and the demo passwords, and used real answers from the server, with no routes. A real "menu changed" (the price raised through the staff API) left focus on Place order at 1280 and at 390. Confirm cancel with a reason of spaces left it in the reason field. Start preparing after Elena's move (a real `409`) left it on the order heading. Then the server was stopped and the folder deleted.

No reference image changed, and no snapshot was updated. The full browser run drew the 171 review screenshots again, and the run compared them with the Dec 1 set, counting a screenshot as the same when the old code also draws it (section 9). 8 changed, each by the focus ring where focus now goes back. They are the 8 the first trial found, pixel for pixel the same as the trial's:

| Page | Screenshot | Width | The ring is on |
|---|---|---|---|
| `/` | Not confirmed yet | 390 | Place order |
| `/` | Menu changed (conflict) | 390 | Place order |
| `/` | Refused: closed | 390 | the cart heading (Place order is off) |
| `/` | Refused: too many orders | 390 | Place order |
| `/staff` | Change refused | 1280 and 390 | the reason field |
| `/staff` | Conflict | 1280 and 390 | the order heading (Start preparing is gone) |

None of them is a key reference image. On `/` at 1280 the four refused screenshots didn't change: the test checks focus there too, but the screenshot at that width shows no ring, as in the trial. One more, menu admin Refused at 1280, came out 11 pixels off Dec 1 in the full run, each by one step of 255 in one color, on the rounded corners of a dish row. The menu admin page loads none of the changed files, and with the fix that state drew the Dec 1 pixels in 15 of 16 runs on its own, so the run didn't count it. The 8 are on a review page outside the repo, before and after, numbered. `screenshot-review.md` was not touched.

Where the run went past the prompt:

| Change | Why |
|---|---|
| Focus goes back only when it was dropped: when it is on the page body or on a control that is off | So someone who moved on while the answer was on its way isn't pulled back. The refused reason always gets focus, as the first refused field does in the dish form. |
| The commit script stages the first versions of the task files and this log from two patches next to it | So each commit has the tasks ticked as they were at that step, as in section 9. |

Other focus losses the run saw in the code and didn't fix, as the prompt said:

| Where | What |
|---|---|
| `/staff`, problems list | A Mark handled that fails to save (no answer or a server error). Every Mark handled is off while it saves, and focus isn't put back. |
| `/staff/menu`, dish form | Save with no answer ("Not saved. Check the connection."). Save is off while it saves, and focus isn't put back. |
| `/staff/menu`, dish rows | A row save with no answer (Mark sold out, the stock Save, the end date Save or Remove). The busy button is drawn off, and focus isn't put back. |

What is left for me:

| Task | What is left |
|---|---|
| Commit and push | Nothing is committed. I read the diff, then run `commit-iteration-3b.sh` from the report folder. It makes four commits and pushes `15-accessibility-fix`. |
| The 8 screenshots | I look at the review page and say "approved" or name the ones that are wrong. Then their rows in `screenshot-review.md` are written (FR-D6-07). |
| T275a | The VoiceOver pass is still open. It should also listen to where VoiceOver lands after a refused order and a refused change. |

## 11. My screenshot review of iterations 2 and 3

On 2026-12-03 I reviewed all 170 screenshots in two review pages, outside the repo, and approved them:

| When | What I looked at | What I said |
|---|---|---|
| 16:52, by voice | All 170 screenshots and the grayscale strip of the status labels: the 156 that iteration 2 changed, the 14 new ones of the 7 new states, and the 16 key images, old and new. They came from the browser run of 2026-12-01 at 21:30 on `14-iteration-2-fixes`, the same look as `744ea4d`. | "The screenshots are approved. I stated that they are approved." |
| About 18:55, typed | The 8 screenshots that the focus fix changed (section 10), before and after | "all good i did everything and all is good and done" |

Syl gave my words to one helper run in Claude Code (Claude Opus 5.5) on `15-accessibility-fix`, from `484dd13`, to write the review rows and lock the key images again. The run makes no commits: it leaves the changes and a commit script, and I commit and push. Its rules: the rows in the format of `specs/005-design-system/screenshot-review.md`, the 8 focus screenshots recorded in their new form, each image's hash taken from the file the update writes, no approved row changed, nothing deleted, and no Railway or GitHub.

What the run did:

| Step | What it did | Tests |
|---|---|---|
| T329, with 001 T312 and 004 T294 | The 156 pass rows have the date 2026-12-03. 14 new pass rows, with me as reviewer, are for the 7 new states at both widths: menu Dish with photo, Dish without photo and Refused: too many orders, and menu admin Photo, Preparing photo, Photo not saved yet and Photo refused. The rows of the 8 focus screenshots are for their new form, with the ring. No approved row changed. | — |
| T330 | `npx playwright test --update-snapshots` ran once. It wrote again the 15 reference images that failed. Staff Cancelled at 1280 still passed inside the tolerance, so its image of 2026-12-01 stayed, as the review page said. Then 16 new approved rows, each with the SHA-256 of the file in the repo. | The update run: 577 passed. |
| Ticks and notes | T329 and T330 in 005, T294 in 004 and T312 in 001. Two new notes in `screenshot-review.md` with my words, the times and where the screenshots came from. | — |

The reference images against the screenshots I reviewed:

| Image | Against the screenshot I reviewed |
|---|---|
| 14 of the 15 written | Byte for byte the same |
| Staff Ready at 390 | 24 of 488,280 pixels differ, the corners of the focus ring on "Back to board", as on 2026-12-01 |
| Staff Cancelled at 1280 | Not written, so it is still the image of 2026-12-01. The screenshot I reviewed differs from it in 18,351 of 1,152,000 pixels, inside the test's tolerance. |

Both suites, before and after:

| Suite | Before (`484dd13`) | After |
|---|---|---|
| `npm test` | 332 of 333. FR-D6-07 fails: the screenshots wait for my review. | 333 of 333 in two runs. FR-D6-07 and FR-D6-09 pass. The first run, right after the update run, had 332 of 333: SC-001 FR-A1-14, the 100-user load test with photos, got `ECONNRESET`, the Mac's connection queue from 7.2. |
| `npm run test:browser` | 562 pass and 15 fail, all on check 12 (FR-D6-08) | 577 pass and 0 fail |

The 171 review screenshots don't come out the same twice (section 9), so the run compared the ones the full browser run drew with the ones I reviewed. 152 are byte for byte the same, and so are the 8 focus screenshots in the run before it. 12 differ by 2 to 57 pixels, each by 1 to 4 steps of 255. In Note seen and Note window closed on the tracking page, at both widths, the order number is 2 higher than in the ones I reviewed (#9 for #7, #10 for #8), because those states place a new order, and its number depends on how many orders the tests before them placed. The other 3 changed more, and each one comes and goes from run to run:

| Screenshot | What changed | Seen before |
|---|---|---|
| Menu admin Photo at 390 | Part of the dish form is not drawn | The other of its two versions. `744ea4d` drew this one in 5 of 6 runs on 2026-12-03, and a short run of 8 states drew the one I reviewed. |
| `/` Refused: closed and Refused: too many orders at 1280 | The message box in the cart is drawn empty | `3cb6f1f`, before the focus fix, drew Menu changed (conflict) at 1280 the same way when the machine was busy. Run alone, Refused: closed drew the one I reviewed 3 of 3 times. A later run of the menu tests drew both as I reviewed them, and Confirmed at 1280 with its box empty the same way. |

No test compares these screenshots. Each state is reached and checked before its screenshot is taken, the message text included, and every check passed.

Where the run went past the tasks:

| Change | Why |
|---|---|
| The 16 approved rows were written after the update, not before it as T330's order says | The staff Ready image at 390 differs from run to run, so only the hash of the file the update wrote matches it. The rows and the images go in the same commit. |
| Staff Cancelled at 1280 has a new approved row, though its image didn't change | I approved it with the other 15. Its row has the hash of the image that stayed. |

What is left for me:

| Task | What is left |
|---|---|
| Commit and push | Nothing is committed. I read the diff, then run `commit-approval.sh` from the report folder. It makes two commits and pushes `15-accessibility-fix`. |
| T275a | The VoiceOver pass, as in sections 9 and 10 |
| 18 more | The keyboard passes (T121, T168, T225, T275, T295, T313, T331), the quickstarts by hand (T122, T169, T226, T276), the start checks (T125, T172, T229) and the Railway rows (T123, T227, T297, T315) |
