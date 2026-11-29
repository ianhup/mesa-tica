# Data Model: Order Tracking

The conventions are the same as [001 data-model](../001-customer-ordering/data-model.md) and
[002 data-model](../002-staff-orders/data-model.md): names from `03-class.mmd`, `"Order"` always
quoted, money as whole colones, times as ISO 8601 UTC `TEXT`.

## No migration step

This feature adds no table, no column and no migration step. It reads and writes only tables that
001 (step 1) and 002 (step 2) already made.

## What tracking writes

| Table | Column | Written by | Rule |
|---|---|---|---|
| `"Order"` | `customerConfirmedAt` | `OrderStore.saveConfirmation(number, at)` | Set once, only `WHERE status = 'Ready' AND customerConfirmedAt IS NULL` (FR-C4-02, research R6). `status` and `version` are not touched (FR-C4-03). |
| `ProblemNote` | `orderNumber`, `text`, `sentAt` | `OrderStore.saveNote(number, text, at)` | One `INSERT`. `text` is the trimmed text, 1 to 200 characters. `handled` keeps its default `0`. The table's `UNIQUE (orderNumber)` and length `CHECK` are 002's backstops for FR-C5-02 and -05 (research R7). |

Nothing else is written. Tracking never writes `status`, `version`, `cancellationReason`,
`StatusChange`, `handled`, `handledBy` or `handledAt`.

## What tracking reads

`OrderStore.findByToken(token)` reads only these columns (research R3):

| Table | Columns read | Used for |
|---|---|---|
| `"Order"` | `number`, `status`, `submittedAt`, `total`, `cancellationReason`, `customerConfirmedAt` | the order, the status, "Placed", the reason, `gotIt` |
| `OrderLine` | `dishName`, `quantity`, by `id` | the lines as saved at acceptance (FR-C1-04) |
| `StatusChange` | `changedAt` of the row with the highest `id` for the order | the status time (FR-C1-15), and the Collected day for the note window |
| `ProblemNote` | `text`, `sentAt`, `handled` | the customer's own note and its sent or seen state |
| `Restaurant` (through `readRestaurant()`) | `timeZone`, `collectionInstructions`, `contact` | labels, Ready, Cancelled, the closed note window |

It never reads `trackingToken` back, `submissionId`, `version`, `OrderLine.price`,
`StatusChange.employeeId`, `ProblemNote.handledBy`, `ProblemNote.handledAt` or any `Employee` row,
so none of them can reach the page (FR-C1-09, -10).

## Derived, never stored

| Value | Rule |
|---|---|
| `statusTime` | `null` for Received; otherwise the latest `StatusChange.changedAt` |
| `canConfirm` | `status = Ready` and `customerConfirmedAt` is empty (FR-C4-01) |
| `canSendNote(order, now)` | `status = Ready`, or `status = Collected` and the restaurant date of `statusTime` equals the restaurant date of `now` (FR-C5-01, -03) |
| `noteOpen` | `canSendNote(order, now)` and no note yet |
| `pickupInstructions` | sent only when Ready (FR-C3-02, -03) |
| `contact` | sent only when Cancelled, or Collected with the window closed and no note (FR-C3-04, FR-C5-11) |
| `note.seen` | `ProblemNote.handled = 1` (FR-C5-07, -08) |

## What each status allows

| Status | "I got it" | Note field | Pickup instructions | Contact |
|---|---|---|---|---|
| Received | no | no | no | no |
| Preparing | no | no | no | no |
| Ready | until tapped once | until one note is sent | yes | no |
| Collected, same restaurant day | no | until one note is sent | no | no |
| Collected, an earlier day | no | no | no | only if no note was sent |
| Cancelled | no | no | no | yes |

A note sent before the order was Collected or Cancelled stays and keeps showing with its state.

## Test data

No seed rows. Tests place orders through `POST /api/orders` (001) and move them with the staff
routes (002). A test that needs an order collected yesterday moves 002's test clock forward
instead of writing rows by hand.
