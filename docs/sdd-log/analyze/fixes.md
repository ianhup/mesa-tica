# Analyze fixes I chose (2026-11-29)

The five reports in this folder found 94 problems. Merged and checked against the files, 57 are real. I fix the 13 that would break a test or stall the build, and 15 medium ones. They are all in plan, research, data-model, contract and task files. My two other decisions change the constitution (1.4.0) and the staff spec, and each has its own commit before this one.

Task IDs: 001 is T001–T064, 002 is T065–T124, 003 is T125–T171, 004 is T172–T228, 005 is T229–T277. A new task takes the ID before it plus a letter, for example T227a, so no other ID moves.

## Would break a test or stall the build

1. **Screen state order.** `STATES` must list menu, tracking, staff, then menu admin, as the 005 spec and data model say. 003 T127 puts the tracking rows right after the menu rows, before the staff rows. 004 T179 puts the menu admin rows at the end.
2. **Stock 0 on a dish on sale.** 004 T194 refuses `stock_required` only when the save sets `available` to true and the stock after the save is 0, as 004 data-model says. Setting the stock to 0 on a dish on sale is saved (T189, FR-M2-04, FR-M2-06, SC-007).
3. **A new dish with stock 0.** Say in 004 data-model and `contracts/menu-admin-api.md` that a new dish may start with stock 0, and add that case to T211. 005's long-text sold-out dish is added this way (T221).
4. **The Menu link changes staff screenshots.** 004 T186 adds Menu to the staff header, which changes the 6 staff reference images from 002. Add a 004 polish task: after Ian approves the new screenshots, update the 6 images and their approval rows.
5. **The Ready total.** The `ready` demo order is #3, 2 × S2, so 005 T255 and the "Pay at pickup" line in 005 `contracts/layouts.md` say ₡2,800, not ₡7,900.
6. **Times in the staff browser test.** 002 T092 expects "Placed 11:02" and history at 11:10, but the browser clock is frozen at 11:30 and the history rows only exist after T101. Expect the times the demo data really has, or write the rows with `openDb` inside the test.
7. **005 checkpoints.** They say every 001–004 suite stays green. Say instead: green except the 16 reference images, which T274 replaces after Ian approves them.
8. **Done gates.** Each feature's last task (T064, T124, T171, T228, T277) looks for its IDs only in its own feature's test files, because the FR-AX and SC IDs repeat across features.
9. **State name.** "Ready tapped" in 003 T127 and T152 is "Ready, tapped", the spec's name.
10. **Stock for bulk tests.** Before placing many orders, 001 T036, 002 T082 and 003 T151 and T157 raise the stock with `openDb`. The tests that also run against Railway (T082, T133) say how they get stock there and that the restaurant must be open.
11. **Task order.** 002 T101 uses the status route that T105 adds, so T101 moves after T105.
12. **Migration number.** 003 research and 003 tasks call the optional `StatusChange` index "migration step 3". 004 uses step 3, so the index is step 4.
13. **Demo data on the closed server.** 001 T021 runs `demoSet` on the open-clock server only, because from 002 on it places orders.

## Medium

14. **VoiceOver pass.** The constitution asks for one per page before the hand-in, and no task has it. Add one 005 polish task for the four pages, recorded in each feature's `status.md`.
15. **No blank pages.** Add a 13th check to `checkState` for FR-D5-02: the main content isn't empty, and every message or block has its shared look (005 plan, `contracts/browser-checks.md`, T260).
16. **Confirmation status.** 001 T044 always shows and stores "Received" (FR-A3-18, FR-A3-25), even when a retry returns a later status.
17. **Other answers to Place order.** In 001 `contracts/cart-module.md` and T044, any answer other than 200, 422 or a network error unlocks the cart and shows "Something went wrong. Try again."
18. **Locked cart reason.** 001 T044 names the element the locked cart's controls point to with `aria-describedby` (check 8 of `checkState`).
19. **Dish cards.** In 005 `contracts/layouts.md`, dish cards have no quantity field; only cart lines do.
20. **Username check.** In 002 data-model the check covers every character (`NOT GLOB '*[^a-z]*'`), and T068 adds `lUIS` as a refused name.
21. **Double press on a move.** 002 T106 locks the move buttons while a move is being sent, using the shared busy button, with a test, so a double press can't make a conflict with yourself.
22. **Stale rule on the tracking page.** In 003 research R5 and T144, "more than 5 s since the last good check" applies when the page comes back into view. While it stays in view, only a failed or late check shows the warning (FR-C2-04, FR-C2-09).
23. **Staff keyboard pass.** 004 T225 also records a keyboard pass for `/staff`, which 004 changes.
24. **Long-text set.** In 005 data-model, every long-text dish has at least one ingredient, there is a seasonal role, and the names stay unique.
25. **Cart count.** 005 T249 names the cart that shows "2 items · ₡6,500", because the count is in units and 001's ₡6,500 cart has 3.
26. **Two missing empty states.** 005 T260 adds "No dishes available right now" and "No {filter} orders".
27. **Status fade.** In 005, the status fade runs only when the status really changes, not on every check.
28. **Image approvals.** In 005 T267, each approval row names its image's date or hash, so an image replaced without approval fails the test.

## Left for later

The spec wording findings (FR-AX headings, one two-sentence rule, seed examples, ID order) and the low task and plan findings. None of them stops the build.
