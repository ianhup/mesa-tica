# Story Status: Customer Ordering

**Keyboard-only pass** (quickstart section 3): 2026-11-30, at 1280 px and 390 px, with Tab,
Shift+Tab, Enter, Space and Escape only (plus typing in the search and quantity fields), on the
demo server at `TEST_NOW=2026-11-30T17:30:00Z` with a fresh database.

**Result**: passed, with one problem. Every step works by keyboard, every tab stop has a visible
focus ring, is in view and is not under the cart bar, and focus never gets stuck. The problem:
after Place order is pressed with the keyboard, focus drops to the page body at both widths, so
for that moment no focus ring shows. The next Tab leaves the page, and the one after starts again
at Mesa Tica (at 1280) or at Close in the cart (at 390), so Copy link is a long way round at 1280.

| Story | Date | Result |
|---|---|---|
| A1 Browse the menu and see if the restaurant is open | 2026-11-30 | Pass. "Open now · Closes at 21:00" shows; Fish casado shows "Sold out", its Add is off with "Sold out" as its reason and Tab skips it. |
| A2 Review and edit the cart | 2026-11-30 | Pass. M1, S2 and D2×2 added with Enter and Space: ₡7,900. `1.5` in a quantity keeps 2 with "Enter a whole number from 1 to 99". At 390 the bar shows "4 items · ₡7,900"; View cart opens the full-screen cart with focus on its heading; Tab stays inside it; Escape and Close return focus to View cart. |
| A3 Place a pickup order | 2026-11-30 | Pass with one problem. The confirmation shows the number, Received, the link, Copy link (Space: "Link copied"), the tip and "Pay at pickup"; after a reload the "Last order kept" card shows, and Dismiss (Enter) hides it and moves focus to the Menu heading. Problem: focus drops to the page body after Place order (see Result). |
| A4 Find a dish by search and tags | 2026-11-30 | Pass. "chicken" shows Chicken casado and Cordon bleu, "PINA" shows Piña natural, "2 dishes shown" is announced. vegan (Space) and gluten free (Enter) show only the 4 dishes with both, "4 dishes shown" is announced, and Shift+Tab goes back to vegan. Horchata shows "Contains nuts". |
| A5 Order only what is in stock and in season | 2026-11-30 | Pass. Beef empanada shows "Only 3 left". |
| SC-002 Usability target | — | Not measured: no test users yet (research R14). The procedure is in [usability-procedure.md](usability-procedure.md). |
