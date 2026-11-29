<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0 (MINOR: new baseline guidance)
- Changed: the rules use shall and shall not instead of MUST; Ian is the only owner; the
  screen reader pass is done once per page before the hand-in (II and the done gate).
- Added: "Approved additions for Project 3" in Product Baseline and Requirements, and the
  items left for later in Scope.
- Removed sections: none
- Templates: not modified.
- Follow-up TODOs: none. Note: docs/project2/README.md points to `context/one-pagers/`; in
  this repo the one-pagers are at `docs/project2/one-pagers/`.

Earlier: template (unversioned) → 1.0.0, the first version from /speckit-constitution.
-->
# Mesa Tica Constitution

## Core Principles

### I. Test-First (NON-NEGOTIABLE)

- Every requirement shall have at least one test that names the requirement ID it checks.
- The test shall be written, run, and seen failing before any code that satisfies it is
  written. Then the code is written until the test passes, then refactored with tests green.
- Functional requirements shall be checked by automated tests run with `node --test`.
- Non-functional requirements shall be checked too: performance, freshness, reliability,
  concurrency and access-control requirements by automated scripts; requirements that need
  people (for example the usability targets in one-pagers A and C) by a written test procedure
  with a pass threshold, written before the code.
- A requirement without a test is not done. A test that never failed proves nothing and shall
  be rewritten.

Rationale: tests written first are the only proof that each "shall" is actually met.

### II. Accessible to Everyone

- Every page (menu `/`, staff `/staff`, tracking `/track/{token}`, and any page a feature adds)
  shall meet WCAG 2.2 level AA.
- Every action shall work with a keyboard alone: logical tab order, visible focus, no keyboard
  traps, no action that needs a mouse, hover or drag.
- Every page shall work with a screen reader: semantic HTML first, a label on every control,
  headings in order, `lang="en"`, and text alternatives for meaningful images.
- Changes that appear without a page load (cart total, Copy link result, order status, stale
  or "updates unavailable" warnings, conflict messages, new queue orders) shall be announced
  through an ARIA live region or by moving focus.
- Text contrast shall be at least 4.5:1 (3:1 for large text and UI parts). Meaning shall not rely
  on color alone. Motion shall respect `prefers-reduced-motion`.
- Each feature shall record a keyboard-only pass for every page it touches, alongside the
  automated checks. The screen reader pass (VoiceOver) is done once per page before the hand-in.

Rationale: customers and staff use phones, tablets and PCs in a hurry; nobody can be left out.

### III. Customer Privacy

- The system shall not ask customers for, or store, their name, phone number, email, address or
  any other personal identifier. Ordering stays guest-only with no customer accounts.
- Tracking tokens shall come from `node:crypto` with at least 128 bits of entropy. The token is
  the only key to an order: an order number alone shall open nothing, and a missing or invalid
  token shall return no order data.
- Tracking links shall stay private: responses for `/track/{token}` shall send
  `Referrer-Policy: no-referrer` and `Cache-Control: no-store`; pages shall not load any
  third-party resource (scripts, fonts, images, analytics); tokens shall not be written to logs.
- Tracking responses shall not include staff names or any data beyond what C1–C3 need.
- Staff passwords shall be stored only as salted hashes (`scrypt` from `node:crypto`). Staff
  sessions use HttpOnly cookies.

Rationale: a private link is the customer's only protection, so nothing may leak it.

### IV. Simple Stack

- The stack is Node 24 with built-in modules only: `node:http` for the server, `node:sqlite`
  for one SQLite file, `node:crypto` for tokens and hashes, `node:test` and `node:assert` for
  tests. Pages are plain HTML, CSS and JavaScript with no build step.
- Runtime npm dependencies shall stay at zero. No frameworks, no ORMs, no CSS frameworks.
- A dev-only tool may be added only when no built-in feature can do the job. It shall be
  justified in the plan's Complexity Tracking table and approved by Ian first.
- No external services: no payment, email, SMS, push or hosted analytics. Freshness uses
  polling every 2 seconds, as the baseline sets.

Rationale: every library is code we did not write and must still trust, update and explain.

### V. Design Quality, Desktop First

- Visual design is a deliverable equal to features. A feature that works but looks unfinished
  is not done.
- Each page shall be designed and built for desktop first (1280 px wide), then adapted to
  mobile (390 px wide). Both shall ship: no horizontal scrolling, no clipped text, and touch
  targets of at least 44 × 44 px on mobile.
- Colors, type sizes and spacing shall come from one shared set of CSS custom properties so all
  three pages look like one product. Fonts shall be system or self-hosted (see III).
- Every spec shall describe each screen's states, not only the happy path: empty, loading,
  error, closed, stale, conflict, Ready and Cancelled, as they apply.
- Each feature shall be reviewed in screenshots at both widths before it is called done.

Rationale: a restaurant is judged on care; the ordering page is the first thing customers see.

## Product Baseline and Requirements

- **Baseline.** `docs/project2/` is the starting point: the 12 diagrams with their
  `diagrams/README.md` (including every **Not drawn** item), one-pagers A, B and C, and the
  design choices in `docs/project2/README.md`. Every promise there is a requirement.
- **No silent drops.** A feature may add to the baseline. It shall not remove or weaken a
  baseline promise unless Ian approves it explicitly. Each approved change shall
  be listed in the spec under "Baseline changes" with the approval and the reason.
- **Approved additions for Project 3.** Ian approved these on 2026-11-28. They add to the
  baseline, and the specs do not need to ask again:
  - menu search by dish name and by ingredient (searching "chicken" finds the cordon bleu);
  - tags on dishes (vegan, vegetarian, gluten free, spicy, nuts) and a tag filter, where a dish
    shows only if it has every tag picked;
  - 1 to 99 of each dish in a cart, and never more than are left in stock;
  - a stock count per dish, set by hand by staff; at 0 the dish shows as sold out;
  - an end date for seasonal dishes; after that date customers no longer see the dish;
  - a menu admin page for staff: sold out, stock, end date, a dish's name and price, and new
    dishes;
  - the staff board in columns by status; the Collected, Cancelled and All filters list newest
    first, and the active queue stays oldest first;
  - staff sign-in lasts 8 hours, and a command takes an employee off the staff;
  - an "I got it" tap for the customer, which only confirms; staff still mark Collected;
  - problem notes: a customer can send one once the order is Ready or Collected; staff see a
    problems list with a badge and mark each note handled.
- **Scope.** One restaurant, pickup only, guest ordering, payment at collection. Staff accounts
  come from setup; there is no sign-up. Left for later: coupons, a light and dark switch, and a
  second restaurant.
- **Requirement language.** Each requirement is one sentence that starts with "The system
  shall" or "The system shall not", has a unique ID, and is testable. Each requirement traces
  to a baseline story (A1–C3) or is marked as new.
- **Language.** The app is English only. All visible text, messages and labels are in English.
  No translation layer or language switch is built.

## Development Workflow and Quality Gates

1. **Specify.** The spec lists "shall" requirements with IDs, the screen states (V), and any
   baseline changes.
2. **Plan.** The plan passes the Constitution Check against principles I–V before design
   starts and again after. Any exception goes in Complexity Tracking with its reason.
3. **Tasks.** For each requirement, the test task comes before the code task.
4. **Implement.** Red, green, refactor, one requirement at a time.
5. **Done gate.** A feature merges only when all of these hold:
   - every requirement ID maps to at least one passing test, and the full suite passes;
   - a keyboard pass is recorded for each touched page (the screen reader pass comes once per
     page before the hand-in);
   - no form or API asks for customer personal data, and the tracking privacy rules hold;
   - runtime dependencies are still zero, and any new dev tool was approved;
   - desktop and mobile screenshots were reviewed;
   - no baseline promise was dropped without approval.

## Governance

- This constitution overrides any other practice, template or prompt in this repository.
- Only Ian Hu Pacheco can change this constitution. Each change is recorded in this file with a
  Sync Impact Report and committed on its own.
- Versioning follows semantic versioning: MAJOR for removing or redefining a principle, MINOR
  for adding a principle or section or materially expanding guidance, PATCH for wording fixes.
- Compliance is checked in every plan's Constitution Check and at the done gate before merge.
  A failed check blocks the merge until it is fixed or an amendment is approved.

**Version**: 1.1.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-11-28
