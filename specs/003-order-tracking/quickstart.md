# Quickstart: Order Tracking

These steps show the feature working end to end, on top of
[001's quickstart](../001-customer-ordering/quickstart.md) and
[002's quickstart](../002-staff-orders/quickstart.md). The routes and answers are in
[contracts/tracking-api.md](contracts/tracking-api.md), and what tracking reads and writes is in
[data-model.md](data-model.md).

## Prerequisites

The same as 001 and 002: Node 24, plus `npm install` and `npx playwright install chromium` for the
browser checks only. Staff passwords set for setup, as in 002 step 1.

## 1. The offline test suite

```sh
npm test
```

Expected: every test passes, each named after its ID (`FR-C1-08 …`, `SC-007 …`). This includes
SC-004 (every kind of wrong token), SC-007 (100 pairs of taps and of notes) and SC-001 and SC-008
locally.

## 2. The token rule with curl

```sh
TEST_NOW=2026-11-30T17:00:00Z npm start     # Monday 11:00 in Costa Rica
```

Place #1 (M1, S2, 2 × D2) as in 001's quickstart and keep its `trackingLink` as `T` (for example
`T=/track/Q2h4dGZ1bm55dG9rZW4xMjM`). Then:

| Check | Command | Expected |
|---|---|---|
| The page | `curl -si localhost:3000$T` | `200`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, and no order data in the HTML |
| The order | `curl -s localhost:3000/api$T` | #1, `Received`, `placed.label` `11:00`, 3 lines with no prices, `total: 7900`, `statusTime: null`, `pickupInstructions: null`, `canConfirm: false`, `noteOpen: false`, `checked.label` with seconds |
| Wrong tokens | `/api/track/1`, `/api/track/`, `/api$T` with one character changed, `/api$T` with the last character cut off | four identical `404 {"reason":"not_found"}` answers |
| The log | the server's output | `GET /api/track/:token 200` and `404` lines, never the token |

## 3. Following the order

With Luis signed in as in 002 step 2 (`-b jar`, `-H "$O"`):

| Step | Command | Expected from `curl -s localhost:3000/api$T` |
|---|---|---|
| Preparing | move #1 to Preparing | `Preparing`, `statusTime.label` the time of the move |
| Ready | move #1 to Ready | `pickupInstructions` the setup text, `canConfirm: true`, `noteOpen: true` |
| "I got it" | `curl -s -X POST localhost:3000/api$T/got-it`, twice | both `200` with the same `gotIt`; still `Ready`; `canConfirm: false`. The staff board shows "Customer says picked up". |
| A note | `curl -s -H 'content-type: application/json' -d '{"text":"One iced tea was missing"}' localhost:3000/api$T/note`, twice | both `200`, one note with `seen: false`; 002's problems badge shows 1 |
| A second note | the same with other text | `422 note_exists`, nothing saved |
| Seen | Luis marks the note handled | `note.seen: true`, and no staff name anywhere in the body |
| Collected | move #1 to Collected | `Collected`, `noteOpen: false` (a note was sent), `pickupInstructions: null` |
| Cancelled | place #2, cancel it with "We ran out of fish today" | #2's link shows `Cancelled`, the reason and `contact`; `POST …/got-it` gives `422 not_ready` |

## 4. The page in a browser

Open the tracking link from a fresh 001 confirmation in one window and `/staff` in another.

- The page shows Received, "Placed {time}", the lines, the total and "Last checked {time}", and the time moves every 2 s.
- Move the order from `/staff`: each status shows within 5 s with its words. Ready shows the number in large text, the pickup instructions and "Pay at pickup: ₡7,900".
- Tap "I got it": the thanks line replaces the button, and focus moves to it. Send a note: it shows with "Sent. The restaurant will look at it.". Mark it handled from `/staff`: "The restaurant has seen your note" within 5 s.
- Stop the server: "Updates unavailable. Last checked {time}" and "May be out of date" within 5 s, with the order kept. Tap "I got it" or send a note: "Not sent. Try again.", with the button or the text kept. Start the server again: the current status shows, then the warning clears.
- Lock the phone (or switch tabs) for a minute and come back: the warning shows at once, then clears on the next check.
- Open `/track/12` and `/track/`: "This link is not valid", no order data.
- Collected or cancelled orders still open days later. To see the closed note window, restart with `TEST_NOW` set to the next day: the note field is gone and "To report a problem, contact the restaurant: …" shows.

**Keyboard pass (recorded for the done gate):** do all of the above with Tab, Shift+Tab, Enter
and Space only, at 1280 and 390 px. Check that focus is always visible and never lost when a
control disappears, and write the date and result in the story status.

## 5. Automated browser checks

```sh
npm run test:browser
```

Expected: every tracking Screen State at 1280 and 390 px, with the demo set and the long-text set,
passes 005's `checkState`, and the live-region texts are checked. Received, Ready and Cancelled
match their reference images. With the demo set a screenshot of each state goes to
`test/browser/screenshots/tracking/` for Ian's review against the 005 checklist.

## 6. Railway

1. Deploy, place an order on the live menu, and open its tracking link over HTTPS. `curl -si https://<app>.up.railway.app/track/<token>` shows `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.
2. The deploy and request logs show `/api/track/:token`, never a token.
3. Optional speed evidence: `BASE_URL=https://<app>.up.railway.app LUIS_PASSWORD=… ELENA_PASSWORD=… node --test test/sc-tracking-load.test.js`.
