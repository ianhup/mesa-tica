# Mesa Tica diagrams

Fourteen Mermaid diagrams: one context model, one architecture diagram, one class diagram, and one sequence diagram for each of the nine Project 1 stories, plus C4 and C5 for the two tracking stories that Project 3 added (specs/003-order-tracking). The stories and their requirements are in `../context/one-pagers/` (A, B and C).

How to read them:

- Every box in a sequence diagram, except the person on the left, is a class in `03-class.mmd` with the same name. Every call (solid arrow) is a method of that class, written exactly as in `03-class.mmd`. A person's action is written in words.
- The one exception is the **Server** box in B1 to B3: the router in `src/server.js`, which checks the staff session before it calls the controller. An arrow into it is an HTTP request, written as its route.
- A `critical` box is one database transaction, `OrderStore.transaction(work)`: the steps inside happen together or not at all.
- The pictures are kept small on purpose. Details that are not drawn are listed under **Not drawn** in each entry below. They are part of the design and are just as required as what is drawn.
- The letters A, B and C mark the three modules. They match the three one-pagers in every diagram. In `03-class` the letter M marks menu admin, the staff page that Project 3 added (specs/004-menu-admin, stories M1 to M5).

## 01-context: context model

**What it shows.** The system boundary: one restaurant, pickup only. It has three modules: A customer ordering, B restaurant order queue, C order tracking. It shows who uses each module (Maya, Luis, Helen), the shared data that links them, the setup data supplied before use, and what is outside this release.

**Why it is valuable.** It fixes the scope before any detail: what we build, who uses it, and what we do not build.

**Covers.** All three one-pagers (A, B, C).

## 02-architecture: architecture diagram

**What it shows.** Every runtime element, top to bottom:

- **Front end.** The browser (phone, tablet or PC) shows three plain HTML and JavaScript pages: A menu page `/` with the cart, B staff page `/staff`, C tracking page `/track/{token}`. No install.
- **Back end.** One Node 24 server on Railway. It serves the pages and a JSON API through three controllers, one per module. The opening-hours rule lives in `OrderingController`, and the status-order rule lives in `StaffController`.
- **Data layer.** Three stores: `RestaurantStore`, `OrderStore`, `StaffStore`.
- **Data.** One SQLite file, `mesa.sqlite`, opened with Node's built-in `node:sqlite`, on a Railway persistent volume.
- **Setup script.** `npm run setup` fills the file once with the restaurant, the menu and the staff accounts.

**Not drawn.**

- The browser keeps two things. The cart and its `submissionId` are in localStorage. The staff session is an HttpOnly cookie.
- The staff page and the tracking page ask the server every 2 seconds. The menu page asks only when Maya acts.
- The server uses `node:http` only: no frameworks, no npm dependencies.
- There are no external services: no payment, email, SMS or push.
- The API routes, one per controller method, are listed in `prompts/one-shot-brief.md`, section 3.
- Since Project 3 the staff side has a second page, menu admin `/staff/menu`, with its own `MenuAdminController` (see `03-class`). It uses the staff sign-in and `RestaurantStore`.

**Why it is valuable.** It names what gets deployed and where the data lives, so the code has one clear shape and runs on Railway.

**Covers.** All stories.

## 03-class: class diagram

**What it shows.** The 23 classes the sequences and the feature plans use, grouped by module:

- **A ordering.** `MenuPage`, `Cart`, `OrderingController` and `OrderLimit`.
- **C tracking.** `TrackingPage` and `TrackingController`.
- **B staff queue.** `StaffPage` and `StaffController`.
- **M menu admin.** `MenuAdminPage` and `MenuAdminController`.
- **Shared database handlers.** `RestaurantStore`, `OrderStore` and `StaffStore`.
- **Saved data.** `Dish`, `DishChange`, `DishPhoto`, `Order`, `OrderLine`, `StatusChange`, `ProblemNote`, `Employee`, `Session` and `RefusedSignIn`.

Project 3 added fields for the approved additions in the constitution: `Dish` got `ingredients`, `tags`, `stock` and `endDate`, `Order` got `customerConfirmedAt` for the "I got it" tap, and `ProblemNote` is new. Their methods come from each feature's plan. The tracking plan (specs/003-order-tracking) added `TrackingController.confirmPickup(token)`, `sendNote(token, text)` and `canSendNote(order, now)`, and `OrderStore.saveConfirmation(number, at)` and `saveNote(number, text, at)`. The menu admin plan (specs/004-menu-admin) added the M group, `RestaurantStore.addDish(values, employee, at)`, `updateDish(code, version, values, employee, at)` and `readChanges(code)`, `Dish.version`, and `DishChange`. `RestaurantStore` now saves dishes as well as reading them.

Iteration 2 added the order limit and dish photos. The order limit (specs/001-customer-ordering, research R25) added `OrderLimit` with `allows(address, now)`, `record(address, now)` and `forget(address, now)`, kept in memory only, and the `address` in `placeOrder(submissionId, items, address)`. Dish photos (specs/004-menu-admin, research R21) added `Dish.photoId`, `DishPhoto`, `RestaurantStore.readPhoto(id)` and `OrderingController.getPhoto(id)`.

Each class lists the methods the sequences call, plus the ones a feature plan added. C sits between A and B, so the shared `OrderStore` is in the middle. M sits next to A, so both reach `RestaurantStore` on the right, and no lines cross.

**Not drawn.**

- **The page methods.** A person's actions (open the menu, place order, copy link, sign in, choose a filter, open an order, change a status) are handled by the page. The sequences write them in words.
- **`Cart.getSubmission()`.** It makes a random `submissionId` the first time Place order is pressed. The id is kept in localStorage with the items, and the items carry the prices Maya reviewed. It is cleared only by `clear()`, after a confirmation. While it is set, Place order sends the same id again, even after closing.
- **Order rules.**
  - `Order.submissionId` is unique: one order per submission.
  - `Order.trackingToken` is random, at least 128 bits.
  - `Order.status` is one of Received, Preparing, Ready, Collected, Cancelled.
  - `Order.version` goes up by 1 on every status change.
- **Order lines.** `OrderLine` keeps the dish name and price from the moment of acceptance, so an accepted order never changes when the menu changes. `createOrder` writes the lines and computes the total from the current menu prices.
- **Status changes.** `saveStatus` adds one `StatusChange` row with the employee and the time. On a cancel, it also sets `Order.cancellationReason`.
- **Staff sessions.** Before every staff route except sign-in and sign-out, the server reads the session id from the HttpOnly cookie and calls `StaffStore.findSession(sessionId)`. No valid session: 401, no data, and no controller call. Otherwise it passes the employee to the controller, so `changeStatus` and `markHandled` take `employee`. `signIn` takes the network address for the wrong sign-in limit.
- **Transactions.** `OrderStore.transaction(work)` runs one SQLite transaction (`BEGIN IMMEDIATE` … `COMMIT`, `ROLLBACK` on error). A3 and B3 use it.
- **Setup data.** One more table holds the restaurant row that setup supplies: `name`, `timeZone`, `weeklyHours`, `collectionInstructions`, `contact`. It is not drawn as a class because no story changes it. `RestaurantStore.readRestaurant()` returns it, and `readMenu()` returns the `Dish` rows. The staff accounts that setup makes are drawn as `Employee`, because the remove command in specs/002-staff-orders changes them.
- **Left-out arrows.**
  - `TrackingController` also reads `RestaurantStore.readRestaurant()` (C3). That arrow is left out because it would cross `OrderingController → OrderStore`.
  - `MenuAdminController` also calls `OrderStore.transaction(work)` for every save. That arrow is left out for the same reason.
  - `DishChange` belongs to one `Dish` through `dishCode`, the way `StatusChange` belongs to an `Order`. It is drawn with a `saves` line from `RestaurantStore` instead of a `Dish *-- DishChange` line, because that line pushed a staff table to the right, where its line crossed two others.
  - `DishPhoto` belongs to one `Dish` through `Dish.photoId`. It is drawn with a `saves` line from `RestaurantStore`, like `DishChange`, for the same reason.
- **Menu admin (no sequence diagram).** The flows of specs/004-menu-admin, M1 to M5, with the names in this diagram:
  - **Sign in and the list (M1).** Luis opens `/staff/menu` from the Menu link on the board. Every request goes to `/api/staff/menu…`, so the server runs the same checks as for the board before `MenuAdminController`: a `POST` from another website gets 403, and no valid session gets 401 with no dish data. On 401 the page sends him to the board's sign-in screen, which brings him back after signing in. `listDishes()` calls `readMenu()` and returns every dish, sold out and ended ones too, in name order, with why it is sold out and whether its end date has passed. The page asks every 2 seconds, like the board (B1), gives up on a request after 5 seconds, and keeps the last list with "Updates stopped" when a request fails.
  - **One save (M2 to M5).** Mark sold out, Back in stock, a stock count, an end date and the edit form all send `saveDish(code, version, stockSeen, changes)`: the version Luis saw, the stock he saw, and only the fields he changed. The page sends nothing when nothing changed. In one transaction the server calls `readMenu()`. A different version gets one 409 with the current dish and the last save from `readChanges(code)`, which says who changed what and when, and the typed values stay in the form. Then `checkDish(dish, changes, today)` and the unique-name rule: problems get 422, each next to its field. Then, if the stock is among the changes and orders took some since Luis loaded it, 409 with how many were ordered and how many are left. Otherwise `updateDish` writes only the changed fields and `version + 1`, plus one `DishChange` per field with the same employee, time and version.
  - **Adding a dish (M4).** `addDish(fields)` runs `readMenu()`, `checkDish(null, fields, today)` and the unique-name rule in one transaction, and `RestaurantStore.addDish` saves the dish on sale with one "added" `DishChange`. Two dishes with the same name sent at once make one dish.
  - **What changes for customers.** Nothing in menu admin writes `Order` or `OrderLine`, so placed orders keep their names, prices and totals. `getMenu()` reads the dishes on every load, so the next load shows the change. An order lowers the stock but is not a staff change: no new version and no `DishChange`.
  - **History (M5).** `getHistory(code)` returns `readChanges(code)`, newest first, with the employee's name from `Employee`, so a removed employee's name stays.

**Why it is valuable.** It is the one list of names every sequence uses, so the code can have one class or function for each. Controllers and database handlers are classes too, as the assignment asks.

**Covers.** All stories. Group A for A1–A3, group B for B1–B3, group C for C1–C5, group M for M1–M5, and the shared handlers and saved data.

## A1-browse-menu

**What it shows.** Maya opens the menu. The server reads the dishes and the weekly hours. `openStatus(now)` decides open or closed. Each dish shows, and Add is off for unavailable dishes. Open: Place order is on. Closed: the next opening time, and Place order is off.

**Not drawn.**

- Each dish shows its name, description, price and availability.
- When closed, Maya can still browse and fill the cart.
- Only a submission already waiting for its answer can be resent after closing (see A3).
- **Photos (iteration 2).** Each card starts with a 4:3 frame: the dish photo from `/photos/{id}` on this server, loaded lazily, with the dish name as its text; or a designed placeholder, hidden from screen readers, when the dish has no photo or its photo can't load.

**Why it is valuable.** It shows where the open-or-closed decision comes from: the server clock in the restaurant's time zone, never the phone.

**Covers.** One-pager A, story A1.

## A2-edit-cart

**What it shows.** Maya adds a dish, changes a quantity or removes an item. The cart refuses 0, negative, fractional and non-numeric quantities, and Maya sees a correction message. The total is recalculated after every change.

**Not drawn.**

- A refused quantity leaves the cart unchanged.
- The cart checks the whole typed text, not only its first digits.

**Why it is valuable.** It puts quantity checking in one place, the `Cart`. It shows that the cart lives in the browser, so a reload keeps it.

**Covers.** One-pager A, story A2.

## A3-place-order

**What it shows.** Maya places her order with the `submissionId` the cart keeps. In one transaction the server first looks for an order with that id. Found: it is a retry, and the same order comes back, even after closing. New: `validate(items, now)` and then `createOrder`. Maya gets the order number, the tracking link, status Received and Copy link.

**Not drawn.**

- **What `validate` checks.** For a new id only:
  - the cart is not empty;
  - every quantity is a positive whole number;
  - the restaurant is open now (`openStatus(now)`);
  - every price and availability still matches `readMenu()`.
- **Refused.** 422 with the reason, and no order is created. Closed: the reason includes the next opening time. Changed prices or availability: the reason includes the current menu, the page calls `updatePrices(menu)`, and Maya reviews. The cart and its id are kept.
- **The order limit (iteration 2).** After `findBySubmission` and before `validate`, `OrderLimit.allows(address, now)`: when 5 orders were accepted from the same network address in the last 15 minutes, `429 too_many_orders`, nothing is saved or counted, and the page shows "Too many orders from this connection. Try again in a few minutes." with the cart kept and unlocked. After `createOrder`, `record(address, now)` counts the order; `forget` takes it back out if the `COMMIT` fails. A retry is never refused or counted. The address is kept only in memory and never saved or logged.
- **No answer.** The page says "not confirmed yet" and keeps the id. Place order sends the same id, and the server returns the same order.
- **Copy link.** It copies the link and confirms. If copying fails, the link is shown selected in a read-only field. A short tip says to paste the link into a note or bookmark the page.

**Why it is valuable.** It is the reliability rule: one order per submission, however many times the request is sent.

**Covers.** One-pager A, story A3.

## B1-view-queue

**What it shows.** Luis signs in with an account that setup created and gets a session cookie. Every 2 seconds the staff page asks for the queue with his filter. The server checks the session and lists the orders, oldest first. Answer arrives: the queue and the last refresh time. Offline: the last queue stays, with a stale-data warning.

**Not drawn.**

- A wrong username or password is refused with no data.
- The filter defaults to Received, Preparing and Ready, and it is kept across refreshes.
- After reconnection, the next answer refreshes the queue and clears the warning.
- There is no sign-up and no account screen.

**Why it is valuable.** It shows how staff access is checked on every request and how the queue stays fresh without any extra service.

**Covers.** One-pager B, story B1.

## B2-inspect-order

**What it shows.** Luis opens one order. After the session check, he sees its number, items, quantities and submission time. The names and prices come from the order lines saved at acceptance.

**Not drawn.** The current status and version are shown too. B3 needs the version.

**Why it is valuable.** It makes clear that an accepted order never changes when the menu changes.

**Covers.** One-pager B, story B2.

## B3-update-status

**What it shows.** Luis sends the next status, or Cancel with a reason, together with the version he saw. In one transaction the server reads the order.

- **Same version.** `canChange` checks the move, and `saveStatus` records it with his name.
- **Changed by someone else.** Luis gets one 409 with the current order. Nothing is saved, and nothing is resent automatically.

**Not drawn.**

- **Allowed moves.** Received → Preparing → Ready → Collected, or Cancel with a reason from Received, Preparing or Ready. Collected and Cancelled are final.
- **Refused moves.** `canChange` refuses everything else, including a cancel without a reason: 422 and nothing saved.
- **What `saveStatus` records.** The employee from the session and the time (one `StatusChange`). On a cancel, also the reason. The version goes up by 1.
- **Retrying.** If his change is still valid, Luis chooses it again. That is a new request with the new version.

**Why it is valuable.** It shows the single stale check that stops two employees from overwriting each other.

**Covers.** One-pager B, story B3.

## C1-open-tracking-link

**What it shows.** Helen opens her saved link. The server finds the order by its random token and returns its number and items. A missing or unknown token returns 404 and no order data.

**Not drawn.**

- No staff names are sent.
- An order number alone opens nothing.

**Why it is valuable.** It shows that the token is the only key to an order, which keeps every order private.

**Covers.** One-pager C, story C1.

## C2-follow-status

**What it shows.** The tracking page asks for the status every 2 seconds and shows the last successful check time. When a check fails, it shows an "updates unavailable" warning. The warning clears only after the next successful check.

**Not drawn.**

- A check that takes more than 5 seconds counts as failed.
- The warning also shows when the last successful check is more than 5 seconds old, for example when Helen comes back to a page that was in the background. The page then checks right away.
- A missing or unknown token answers 404 once, and the page stops checking.
**Why it is valuable.** Helen can never mistake an old status for the current one.

**Covers.** One-pager C, story C2.

## C3-ready-or-cancelled

**What it shows.** The tracking answer carries the status and the cancel reason from the order, plus the restaurant's collection instructions and contact.

- **Ready.** The collection instructions and the order number.
- **Cancelled.** The staff reason and the restaurant contact, so Helen can make other arrangements.

**Not drawn.**

- Received or Preparing: not ready yet, no collection instructions.
- Collected: no collection instructions. Since Project 3 it can still have the note field (C5).
- Ready also offers "I got it" (C4), and Ready or Collected today the note field (C5).
- Payment is at collection.

**Why it is valuable.** It shows which data each status needs and where that data comes from.

**Covers.** One-pager C, story C3.

## C4-confirm-pickup

**What it shows.** Helen taps "I got it" on a Ready order. In one transaction the server reads the order by its token. Still Ready: `saveConfirmation` saves the time of the tap. No longer Ready: nothing is saved. Helen gets the thanks with the time of the first tap, or the current status.

**Not drawn.**

- The tap never changes the status or the version. Only staff mark the order Collected, and the staff page shows the tap.
- A second tap, from the same phone or another, saves nothing and returns the first tap's time (200).
- A refused tap answers 422 with the current tracking answer, so the page shows, for example, Cancelled and the reason.
- No answer: the page says "Not sent. Try again." and keeps the button.

**Why it is valuable.** It shows that the customer's tap only confirms and can never move the order.

**Covers.** specs/003-order-tracking, new story C4 (approved Project 3 addition).

## C5-send-note

**What it shows.** Helen writes a problem note and sends it. In one transaction the server reads the order and its note by the token, `canSendNote(order, now)` checks the status and the day, and if it is allowed and there is no note yet, `saveNote` saves it. Helen sees her note and "Sent", or the current status with her text kept.

**Not drawn.**

- **When a note is allowed.** Ready, or Collected on the same restaurant day. Received, Preparing, Cancelled and Collected on an earlier day are refused (422) with the current status.
- **The text.** 1 to 200 characters after trimming, checked before the transaction. No name, phone or email is asked for.
- **One note per order.** The same text sent again returns the saved note (200). Different text is refused (422). Nothing is saved twice.
- `getTracking` also calls `canSendNote(order, now)` to decide whether the page shows the note field.
- When staff mark the note handled, the next check (C2) says "The restaurant has seen your note", with no staff name.
- Collected on an earlier day with no note: the page shows the restaurant contact in place of the note field.
- No answer: the page says "Not sent. Try again." and keeps the text.

**Why it is valuable.** It shows the one place a customer can write to the restaurant, and the rules that keep it to one short note per order.

**Covers.** specs/003-order-tracking, new story C5 (approved Project 3 addition).
