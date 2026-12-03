<!--
Sync Impact Report
- Version change: 1.5.0 → 1.6.0 (MINOR: two approved rulings from
  docs/sdd-log/analyze/iteration-2.md, C2 and C3)
- Modified principles:
  - III. Customer Privacy: the order limit may keep a network address in memory only, for at
    most 15 minutes, to count orders. That is not storing personal data. It is never written to
    the database, an order or a log, and it is gone after a restart (C2).
  - IV. Simple Stack: `mermaid-cli` is an approved development tool, only to draw the diagrams
    from the `.mmd` files. It never runs in the app and adds no runtime dependency (C3).
- Changed sections: none
- Added sections: none
- Removed sections: none
- Templates: not modified.
- Follow-up TODOs: none.

Earlier: 1.4.0 → 1.5.0 a photo for each dish joined the approved additions. 1.3.0 → 1.4.0 a requirement may be tested with `playwright test` where it needs a real
browser, and a usability target with no test users yet counts as met by a written procedure,
reported as not measured until it is run. 1.2.0 → 1.3.0 the approved additions grew to match
the specs (menu admin edits, stock lowered by each accepted order). 1.1.1 → 1.2.0 the "nuts" tag
became a "nut free" filter tag plus a "Contains nuts" warning that is not a filter. 1.1.0 →
1.1.1 every section in plainer words, same rules and numbers. 1.0.0 → 1.1.0 shall wording, one
owner, the screen reader pass once per page, and the approved Project 3 additions. Template →
1.0.0, the first version from /speckit-constitution.
-->
# Mesa Tica Constitution

These are the rules for building Mesa Tica. Every spec, plan, task and line of code follows them.

## Core Principles

### I. Tests First (no exceptions)

- Every requirement shall have at least one test, and the test names the requirement ID it
  checks.
- The test shall be written first and run to see it fail. Then the code is written until the
  test passes, and it is cleaned up while the tests stay green.
- Functional requirements shall be checked by automated tests with `node --test`, or with
  `playwright test` where the requirement needs a real browser.
- The other requirements shall be checked too. Speed, freshness, reliability, two people
  acting at the same time, and who is allowed to do what are checked by scripts. The ones that
  need real people, like the usability targets in one-pagers A and C, get a written test
  procedure with a pass mark, also written before the code. A usability target with no test
  users yet counts as met by that written procedure, and it is reported as not measured until
  the procedure is run.
- A requirement without a test is not done. A test that never failed proves nothing, so it
  shall be rewritten.

Why: writing the test first is the only way to know each "shall" really works.

### II. Everyone Can Use It

- Every page shall meet WCAG 2.2 level AA: the menu (`/`), the staff page (`/staff`), the
  tracking page (`/track/{token}`) and any page a feature adds.
- Everything shall work with only a keyboard. The tab order makes sense, focus is always
  visible, focus never gets stuck, and nothing needs a mouse, hover or drag.
- Every page shall work with a screen reader: real HTML elements first, a label on every
  control, headings in order, `lang="en"`, and text for every image that means something.
- When something changes without a page load, the screen reader shall say it, through an ARIA
  live region or by moving focus. For example: the cart total, the Copy link result, the order
  status, the "updates unavailable" warning, a conflict message, or a new order in the queue.
- Text contrast shall be at least 4.5:1, or 3:1 for large text and controls. Color shall not be
  the only way to show meaning. Animations shall follow `prefers-reduced-motion`.
- Each feature shall record a keyboard-only pass for every page it touches, next to the
  automated checks. The screen reader pass (VoiceOver) is done once per page before the hand-in.

Why: customers and staff use phones, tablets and computers in a hurry, and nobody should be
left out.

### III. Customer Privacy

- The system shall not ask customers for their name, phone number, email, address or anything
  else that says who they are, and shall not store it. Customers order as guests, with no
  accounts.
- The order limit may keep a customer's network address in memory only, for at most 15
  minutes, to count their orders. This does not count as storing personal data. The address
  shall never be written to the database, an order or a log, and it is gone after a restart.
- Tracking tokens shall come from `node:crypto` with at least 128 bits of randomness. The token
  is the only key to an order. An order number alone shall open nothing, and a missing or wrong
  token shall show no order data.
- Tracking links shall stay private. Responses for `/track/{token}` shall send
  `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. These pages shall not load
  anything from other sites (scripts, fonts, images or analytics), and tokens shall never be
  written to logs.
- The tracking page shall not show staff names or anything more than C1 to C3 need.
- Staff passwords shall be saved only as salted hashes, using `scrypt` from `node:crypto`.
  Staff sessions use HttpOnly cookies.

Why: the private link is the customer's only protection, so nothing can leak it.

### IV. Simple Stack

- The app uses Node 24 and its built-in modules only: `node:http` for the server,
  `node:sqlite` for one SQLite file, `node:crypto` for tokens and hashes, and `node:test` with
  `node:assert` for tests. Pages are plain HTML, CSS and JavaScript, with no build step.
- The app shall have zero npm dependencies at runtime. No frameworks, no ORMs and no CSS
  frameworks.
- A tool used only during development may be added only when nothing built in can do the job.
  The plan shall explain why in its Complexity Tracking table, and I approve it first.
- Approved development tool: `mermaid-cli`, only to draw the diagrams from the `.mmd` files. It
  never runs in the app and adds no runtime dependency.
- No outside services: no payments, email, SMS, push notifications or hosted analytics. The
  staff page and the tracking page check the server every 2 seconds, like in Project 2.

Why: every library is code I did not write, and I would still have to trust it, update it and
explain it.

### V. A Good Look, Desktop First

- The design counts as much as the features. A feature that works but looks unfinished is not
  done.
- Each page shall be designed and built for desktop first (1280 px wide), and then adapted to
  mobile (390 px wide). Both shall ship, with no sideways scrolling, no cut-off text, and touch
  targets of at least 44 × 44 px on mobile.
- Colors, text sizes and spacing shall come from one shared set of CSS custom properties, so
  every page looks like the same product. Fonts shall be system fonts or self-hosted (see III).
- Every spec shall describe each screen's states, not only when everything goes right: empty,
  loading, error, closed, stale, conflict, Ready and Cancelled, when they apply.
- Each feature shall be checked in screenshots at both widths before it is called done.

Why: people judge a restaurant on care, and the ordering page is the first thing customers see.

## Product Baseline and Requirements

- **Baseline.** The starting point is `docs/project2/`: the 12 diagrams and their
  `diagrams/README.md` (including every **Not drawn** item), the one-pagers A, B and C, and the
  design choices in `docs/project2/README.md`. Everything promised there is a requirement.
- **Nothing dropped quietly.** A feature may add to the baseline. It shall not remove or weaken
  anything the baseline promises unless I approve it. Each change I approve shall be listed in
  the spec under "Baseline changes", with my approval and the reason.
- **Approved additions for Project 3.** I approved these on 2026-11-28, and the dish photo on
  2026-12-01. They add to the baseline, so the specs do not need to ask again:
  - menu search by dish name and by ingredient (searching "chicken" finds the cordon bleu);
  - tags on dishes (vegan, vegetarian, gluten free, spicy, nut free) and a tag filter, where a
    dish shows only if it has every tag picked, plus a "Contains nuts" warning on every dish
    with nuts, which is not a filter;
  - 1 to 99 of each dish in a cart, and never more than are left in stock;
  - a stock count for each dish, set by hand by staff and lowered by each accepted order; at 0
    the dish shows as sold out;
  - an end date for seasonal dishes; after that date customers no longer see the dish;
  - a menu admin page for staff: sold out, stock, end date, a dish's name, description,
    ingredients, price and tags, setting or clearing its "Contains nuts" warning, and new
    dishes;
  - the staff board in columns by status; the Collected, Cancelled and All filters show the
    newest first, and the active queue stays oldest first;
  - staff sign-in lasts 8 hours, and a command takes an employee off the staff;
  - an "I got it" tap for the customer, which only confirms; staff still mark the order
    Collected;
  - problem notes: a customer can send one once the order is Ready or Collected; staff see a
    problems list with a badge and mark each note handled;
  - a photo for each dish: staff may add one photo to each dish in menu admin. Photos are kept
    by our own server with the rest of the data, never loaded from another site. There is still
    no runtime library: the browser makes the photo smaller before it is sent. Every photo has
    text for screen readers, the dish name.
- **Scope.** One restaurant, pickup only, guest ordering, and payment at pickup. Staff accounts
  come from setup, and there is no sign-up. Left for later: coupons, a light and dark switch,
  and a second restaurant.
- **How requirements are written.** Each requirement is one sentence that starts with "The
  system shall" or "The system shall not". It has its own ID and it can be tested. Each one
  points to a baseline story (A1 to C3) or is marked as new.
- **Language.** The app is in English only. Every text, message and label is in English. There
  is no translation layer and no language switch.

## How Each Feature Is Built

1. **Specify.** The spec lists the "shall" requirements with their IDs, the screen states (see
   V), and any baseline changes.
2. **Plan.** The plan passes the Constitution Check against principles I to V before the design
   starts, and again after. Any exception goes in Complexity Tracking with its reason.
3. **Tasks.** For each requirement, the test task comes before the code task.
4. **Implement.** Red, green, refactor, one requirement at a time.
5. **Done gate.** A feature is merged only when all of this is true:
   - every requirement ID has at least one passing test, and the whole test suite passes;
   - a usability target with no test users yet has its written procedure and pass mark, written
     before the code, and is reported as not measured until it is run;
   - a keyboard pass is recorded for each page it touches (the screen reader pass comes once
     per page before the hand-in);
   - no form or API asks customers for personal data, and the tracking privacy rules hold;
   - there are still zero runtime dependencies, and any new development tool was approved;
   - the desktop and mobile screenshots were checked;
   - nothing the baseline promises was dropped without my approval.

## Governance

- This constitution comes before any other practice, template or prompt in this repository.
- Only I, Ian Hu Pacheco, can change this constitution. Each change is written down in this
  file with a Sync Impact Report and committed on its own.
- Version numbers follow semantic versioning: MAJOR when a principle is removed or redefined,
  MINOR when a principle or section is added or the guidance grows in a real way, and PATCH for
  wording fixes.
- Every plan's Constitution Check and the done gate check these rules before a merge. If a
  check fails, the merge waits until it is fixed or I approve a change to this constitution.

**Version**: 1.6.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-12-01
