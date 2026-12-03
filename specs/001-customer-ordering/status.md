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

## Railway (T315)

2026-12-02, 13:35 to 13:39 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `9a38a8e5` (commit `42ed05d`, branch `14-iteration-2-fixes`), started at 13:16. Every test order was one Iced tea, sent from one computer.

| Step | Result |
|---|---|
| 5 orders from one connection, then the 6th gets `429` with the message on the page | **Fail.** Orders #1 (menu page) and #2 to #5 (curl) were accepted. The 6th, on the menu page, was accepted too (#6): it showed the confirmation, not the message. A 7th by curl was accepted (#7). Railway's HTTP log shows the same source address, the same edge and the same instance for all of them. |
| A 6th sent with `-H 'X-Forwarded-For: 192.0.2.1'` gets `429` | **Fail.** `200`, order #8. |
| A resend of order #2 with its `submissionId` | `200` with order #2. Nothing new was made. |
| The Railway log lines show no address | Pass for the app's own lines: the deploy log has `POST /api/orders 200` and no address. The only address-like text is `0.0.0.0` in "listening on". Railway's own HTTP log (`railway logs --http`) is not written by the app, and it keeps every request's source address. |
| After a redeploy a new order is accepted | Not done. It needs a redeploy, which is for Ian. |
| A dish photo and a placeholder show on `/` from the Railway address only | Pass (004 `status.md`, T297). Iced tea's photo came from `/photos/1` and the other 11 cards showed the placeholder. Every request went to the Railway address. The photo was removed afterwards. |
| Copy link over HTTPS (quickstart section 5, step 3) | Pass. Copy link put the tracking link on the clipboard. |
| Speed (optional, quickstart section 5, step 4) | Pass. `BASE_URL=https://mesa-tica-production.up.railway.app node --test test/sc-load.test.js`: 100 users, p95 under 2 s. The whole run took 1.4 s. |

T315 says a `200` goes back to the spec's owner before the hand-in, and nothing is changed here. Nothing was changed. The 6th and 7th orders had no header of ours and were still accepted, so on Railway the address the app reads (the last `X-Forwarded-For` entry) is not one fixed address per computer. 002's sign-in limit failed the same way (002 `status.md`).

Clean-up: all 8 test orders were cancelled on the board as luis, with the reason "Test order from the live check, not a real order". Iced tea's stock was set back from 42 to 50 in menu admin (FR-A5-09). The board's Cancelled and All filters show the 8 orders until midnight Costa Rica time, and the next order will be #9.

**Left for Ian.**

1. The order limit: as the spec's owner, choose the address rule for Railway (research R24 names `X-Real-IP` as the alternative it turned down), then deploy and run the first two rows again.
2. The redeploy row: run `railway redeploy` (or push), wait for SUCCESS in `railway deployment list`, place one order on the live menu and check it is accepted. Then cancel it on the board and set that dish's stock back in menu admin.

## Railway again (T315), after the X-Real-IP fix

2026-12-02, 15:23 to 15:29 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `5180544b` (commit `f7a0a97`, branch `14-iteration-2-fixes`), started at 15:22. The order limit now reads `X-Real-IP` (FR-A3-31). Every test order was one Iced tea, sent from one computer: orders 1 to 7 and the resend with curl, the last one on the menu page with Playwright (Chromium, 1280 px).

| Step | Result |
|---|---|
| 5 orders, each with a different fake `X-Real-IP` and a different fake `X-Forwarded-For`, get `200` | **Pass.** 15:23:45 to 15:23:46, orders #9 to #13. |
| The 6th, with another fake of each, gets `429` with the message on the page | **Pass.** The 6th got `429` with `{"reason":"too_many_orders"}`. At 15:24:50 one more order on the menu page, with no header of ours, got `429`, and the cart showed "Too many orders from this connection. Try again in a few minutes." No confirmation showed and no order was made. |
| A 7th with no header of ours gets `429` | **Pass.** `429`. |
| A resend of order 2 with its `submissionId` | **Pass.** `200` with #10, order 2's number. Nothing new was made. |
| The Railway log lines show no address | **Pass.** The deploy log of `5180544b` (read at 15:28) has `POST /api/orders 200` 6 times and `POST /api/orders 429` 3 times, and no address. The only address-like text is `0.0.0.0` in "listening on". None of the fake addresses shows. |
| After a redeploy a new order is accepted | Not done. It needs a redeploy, which is for Ian. |
| A dish photo and a placeholder show on `/` from the Railway address only | Not checked again on this deploy. No dish has a photo now, and all 12 cards show the placeholder. The photo row passed on `9a38a8e5` (above). |

So Railway's edge sets `X-Real-IP` and the customer's own value doesn't get through: from one computer the limit holds. This closes item 1 of "Left for Ian" above.

Clean-up: orders #9 to #13 were cancelled on the board as luis at 15:26, with the reason "Test order from the live check, not a real order". Cancelling gave no stock back (FR-A5-09): Iced tea was at 45, and it was set back to 50 in menu admin (price ₡1,000, no photo, on sale). Then luis signed out. The Active board is empty. The Cancelled and All filters show #1 to #13 until midnight Costa Rica time, and the next order will be #14. This computer can place orders again from 15:39 (15 minutes after the 5th order).

**Left for Ian.**

1. The redeploy row, as in item 2 above. T315 stays open until it is done.
2. The photo row: decide whether the pass on `9a38a8e5` counts for this deploy. If not, save a photo for one dish in menu admin, check it and the placeholders on `/`, then remove the photo.

## Railway after a redeploy (T315)

2026-12-02, 15:51 to 15:53 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `d92d03db` (commit `1dd9d63`, branch `14-iteration-2-fixes`), started at 15:48. `railway deployment list` shows it as SUCCESS and the newest, and `5180544b` as REMOVED. The app code is the same as on `5180544b`: from `f7a0a97` to `1dd9d63` only two `status.md` files changed.

| Step | Result |
|---|---|
| After a redeploy a new order is accepted | **Pass.** At 15:51:41 one Iced tea by curl, with the `Origin` header and no other header of ours, got `200` with order #14. The numbers went on from #13, so the orders from before the redeploy were kept. The deploy log of `d92d03db` has `POST /api/orders 200` and no address. |

This order doesn't show that the redeploy emptied the order count (FR-A3-34). The count from 15:23 had already run out at 15:39, before the redeploy, so the order would have been accepted without it. `test/a3-order-limit.test.js` checks FR-A3-34 ("a restart forgets the count"). To see it on Railway too: 5 orders, a redeploy within 15 minutes, then a 6th. This closes item 1 of "Left for Ian" above.

Clean-up: at 15:52 luis signed in with the staff API (the requests the board and menu admin send), and order #14 was cancelled with the reason "Test order from the live check, not a real order". Cancelling gave no stock back (FR-A5-09): Iced tea was at 49, and it was set back to 50 (price ₡1,000, no photo, on sale). Then luis signed out (`204`, and the board then answered `401`). The Active board is empty. The Cancelled and All filters show #1 to #14 until midnight Costa Rica time, and the next order will be #15.

T315 stays open. Every row has now passed on a deploy of this code (`5180544b` or `d92d03db`) except the photo row. That one passed only on `9a38a8e5` (commit `42ed05d`), whose `src/server.js` reads a different address header. No dish has a photo now, and all 12 cards show the placeholder.

**Left for Ian.**

1. The photo row, as in item 2 above. T315 is ticked once it passes on this code, or once Ian decides the pass on `9a38a8e5` counts.
