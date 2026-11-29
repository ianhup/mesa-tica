# Contract: Tracking HTTP API

One route per public `TrackingController` method. JSON in and out. The headers, 404, 405, 413 and
500 answers are the same as [ordering-api.md](../../001-customer-ordering/contracts/ordering-api.md).
`canSendNote(order, now)` is internal and has no route. No tracking route needs a sign-in, and no
route takes an order number.

Each time is a `Time`, as in [staff-api.md](../../002-staff-orders/contracts/staff-api.md):
`{ "at": "2026-11-30T17:02:00.000Z", "label": "11:02" }`. The label is `HH:MM` for today,
`Yesterday HH:MM`, or `27 Nov 20:55`, in restaurant time. Only `checked` has seconds
(`11:20:04`).

## Pages

| Route | Serves |
|---|---|
| `GET /track`, `GET /track/{anything}` | `public/track.html` (TrackingPage), the same file for every path, with `Cache-Control: no-store` added (research R1, R2). It holds no order data. |

## The token rule

Every `/api/track/{token}…` route answers `404 {"reason":"not_found"}` when the token is missing,
isn't 22 characters of `A–Z a–z 0–9 _ -`, or matches no order. The status, body and headers are the
same in every case, and the same as any unknown path, so no answer says whether an order exists
(FR-C1-06 to -08). Tokens never appear in logs (FR-C1-13).

## GET /api/track/{token} → `getTracking(token)`

```json
{
  "number": 12,
  "status": "Ready",
  "placed": { "at": "2026-11-30T17:02:00.000Z", "label": "11:02" },
  "statusTime": { "at": "2026-11-30T17:25:00.000Z", "label": "11:25" },
  "lines": [
    { "dishName": "Chicken casado", "quantity": 1 },
    { "dishName": "Cheese empanada", "quantity": 1 },
    { "dishName": "Iced tea", "quantity": 2 }
  ],
  "total": 7900,
  "cancellationReason": null,
  "pickupInstructions": "Collect at the Mesa Tica pickup counter. Show your order number and pay at collection.",
  "contact": null,
  "gotIt": null,
  "canConfirm": true,
  "note": null,
  "noteOpen": true,
  "checked": { "at": "2026-11-30T17:26:04.000Z", "label": "11:26:04" }
}
```

These are the only keys, at any depth (FR-C1-10, tested, research R3):

| Key | Value |
|---|---|
| `number`, `status`, `total` | from `"Order"` |
| `placed` | `Time` of `submittedAt` |
| `statusTime` | `Time` of the latest status change, `null` for Received (FR-C1-15) |
| `lines[]` | `dishName`, `quantity` as saved at acceptance; no prices |
| `cancellationReason` | the staff text, or `null` |
| `pickupInstructions` | the restaurant's text when Ready, otherwise `null` |
| `contact` | the restaurant's contact when Cancelled, or Collected with the note window closed and no note; otherwise `null` |
| `gotIt` | `Time` of the first "I got it", or `null` |
| `canConfirm` | `true` only while Ready and not yet tapped |
| `note` | `null`, or `{ "text", "sent": Time, "seen": true \| false }` |
| `noteOpen` | `true` only while a note can be sent and none was (FR-C5-01) |
| `checked` | `Time` of this answer, with seconds (FR-C2-03) |

No staff name, username, employee id, handled time, version, token, submission id or line price is
ever in the answer (FR-C1-09, FR-C5-08).

### What the page shows from it

| `status` | Words (FR-C3-01) | Time line |
|---|---|---|
| Received | "The restaurant has your order and will start it soon" | "Placed {placed.label}" only |
| Preparing | "The kitchen is working on your meal" | "Preparing since {statusTime.label}" |
| Ready | "Your order is ready for pickup", the number in large text, `pickupInstructions`, "Pay at pickup: {total}" | "Ready since {statusTime.label}" |
| Collected | "You picked up your order. Enjoy your meal" | "Collected at {statusTime.label}" |
| Cancelled | "The restaurant cancelled your order", `cancellationReason`, `contact` | "Cancelled at {statusTime.label}" |

Plus "Placed {placed.label}", the lines as "{quantity} × {dishName}", the total and "Last checked
{checked.label}" in every status. `gotIt` set: "Thanks. You said you got it at {gotIt.label}. The
restaurant will mark it collected." `note` set: the text, "Sent {sent.label}", and "Sent. The
restaurant will look at it." or "The restaurant has seen your note". `contact` set on Collected:
"To report a problem, contact the restaurant: {contact}". Every server text is set with
`textContent` (FR-C3-05).

## POST /api/track/{token}/got-it → `confirmPickup(token)`

No body is read.

| Answer | When | Page text |
|---|---|---|
| `200` and the `getTracking` answer | the order is Ready. The first tap saves its time; a later tap saves nothing and gets the same `gotIt` (FR-C4-02). | the thanks line, announced, in place of the button |
| `422 {"reason":"not_ready","tracking":{…}}` | the order isn't Ready. Nothing is saved (FR-C4-05). | the current status from `tracking`, announced |
| `404` | the token rule | "This link is not valid" |
| no answer, a network error, or anything else | | "Not sent. Try again.", the button kept (FR-C4-06) |

## POST /api/track/{token}/note → `sendNote(token, text)`

Request: `{ "text": "One iced tea was missing" }`. There are no other fields and no personal fields
(FR-C5-10). The text is trimmed before it is checked and saved.

Checks, in this order. The first one that fails answers, and nothing is saved:

| Answer | When | Page text |
|---|---|---|
| `400 {"reason":"bad_request"}` | the body isn't an object with a string `text` | |
| `422 {"reason":"note_empty"}` | the trimmed text is empty | "Write what went wrong" |
| `422 {"reason":"note_too_long"}` | the trimmed text is over 200 characters | "Keep it under 200 characters" |
| `404` | the token rule | "This link is not valid" |
| `200` and the `getTracking` answer | a note with the same trimmed text is already saved: a resend (FR-C5-04) | as a sent note |
| `422 {"reason":"note_exists","tracking":{…}}` | a different note is already saved (FR-C5-05) | the saved note from `tracking` |
| `422 {"reason":"note_closed","tracking":{…}}` | `canSendNote` refuses: Received, Preparing, Cancelled, or Collected on an earlier day (FR-C5-03) | the current status from `tracking`; the typed text stays visible so it can be copied |
| `200` and the `getTracking` answer | saved: one `ProblemNote` with the text and the time | the note and "Sent. The restaurant will look at it.", announced |
| no answer, a network error, or anything else | | "Not sent. Try again.", the text kept in the field (FR-C5-09) |

The page checks empty and too long before sending, with the same words, and shows how many
characters are left (FR-C5-02).

## How the page uses the answers

The rules for checking every 2 s, the 5 s limit and the "Updates unavailable" warning are in
[research R5](../research.md#r5-checking-every-2-seconds-and-updates-unavailable). A `200` from
`got-it` or `note` updates the order on screen but doesn't count as a check, so the warning stays
until a `GET` works (spec C4 scenario 8).
