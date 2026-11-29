# Contract: Staff HTTP API

One route per `StaffController` method. JSON in and out. The headers, 404, 405, 413 and 500
answers are the same as [ordering-api.md](../../001-customer-ordering/contracts/ordering-api.md).
`canChange(from, to, reason)` is internal and has no route.

## Rules for every `/api/staff/*` route

Checked by `src/server.js` in this order, before the controller runs:

1. **Other websites** (FR-B1-21, research R4): every non-GET request needs an `Origin` header whose host equals `Host`. If not: `403 {"reason":"cross_site"}`, and nothing runs.
2. **Sign-in** (FR-B1-07, research R1): every route except `sign-in` and `sign-out` needs a `mesa_staff` cookie for a session that hasn't ended, belonging to an employee on the staff. If not: `401 {"reason":"signed_out"}`, with no order or problem data, and nothing saved. The page then shows "Your sign-in ended. Sign in again."

Each time the page shows is a `Time`: `{ "at": "2026-11-30T17:02:00.000Z", "label": "11:02" }`.
The label is `HH:MM` for today, `Yesterday HH:MM`, or `27 Nov 20:55`, in restaurant time
(research R8).

## Pages

| Route | Serves |
|---|---|
| `GET /staff` | `public/staff.html` (StaffPage). The page has no data in it, so it loads without a sign-in. |

## POST /api/staff/sign-in → `signIn(username, password)`

Request: `{ "username": "luis", "password": "…" }`. Both must be strings of 1 to 200 characters,
or the answer is `400 {"reason":"bad_request"}`.

| Answer | When | Page text |
|---|---|---|
| `200 {"displayName":"Luis"}` and `Set-Cookie: mesa_staff=…; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=28800` (`; Secure` on Railway) | right username and password, on the staff, address not blocked | the board |
| `401 {"reason":"wrong_sign_in"}` | wrong password, unknown username or removed employee, all in the same time (FR-B1-04, -05) | "Wrong username or password" |
| `429 {"reason":"too_many_tries"}` | 10 refusals from this address within 15 minutes, and less than 15 minutes since the 10th (FR-B1-19). Checked before the password. | "Too many tries. Wait 15 minutes." |

## POST /api/staff/sign-out → `signOut(sessionId)`

`204`, with the cookie cleared (`Max-Age=0`). It also answers `204` when there was no session.

## GET /api/staff/orders?filter={active|collected|cancelled|all} → `listOrders(statusFilter)`

`filter` defaults to `active`. Any other value gives `400 {"reason":"bad_request"}`. The order of
the list and what each filter holds are in [research R7](../research.md#r7-filters-order-and-today).

```json
{
  "filter": "active",
  "updated": { "at": "…", "label": "11:12" },
  "openProblems": 1,
  "orders": [
    {
      "number": 12, "status": "Received", "version": 1,
      "placed": { "at": "2026-11-30T17:02:00.000Z", "label": "11:02" },
      "lines": [
        { "dishName": "Chicken casado", "quantity": 1 },
        { "dishName": "Cheese empanada", "quantity": 1 },
        { "dishName": "Iced tea", "quantity": 2 }
      ],
      "total": 7900,
      "customerConfirmed": null
    }
  ]
}
```

There are no line prices on cards (FR-B1-12). `customerConfirmed` is a `Time` or `null`, and is
always `null` unless the status is Ready or Collected. `openProblems` is the badge count
(FR-B4-03). The page groups `active` orders into columns by `status`, keeping the order the server
sent.

## GET /api/staff/orders/{number} → `getOrder(number)`

`404 {"reason":"not_found"}` if there is no such order.

```json
{
  "number": 12, "status": "Cancelled", "version": 3,
  "placed": { "at": "…", "label": "11:02" },
  "lines": [ { "dishName": "Chicken casado", "price": 4500, "quantity": 1, "subtotal": 4500 } ],
  "total": 7900,
  "cancellationReason": "We ran out of fish today",
  "customerConfirmed": null,
  "history": [
    { "fromStatus": "Received", "toStatus": "Preparing", "employee": "Luis", "time": { "at": "…", "label": "11:10" }, "reason": null },
    { "fromStatus": "Preparing", "toStatus": "Cancelled", "employee": "Elena", "time": { "at": "…", "label": "11:25" }, "reason": "We ran out of fish today" }
  ],
  "notes": [
    { "id": 4, "text": "One iced tea was missing", "sent": { "at": "…", "label": "11:40" },
      "handled": true, "handledBy": "Luis", "handledTime": { "at": "…", "label": "11:45" } }
  ],
  "moves": []
}
```

The page shows "Placed {placed.label}" as the first history line. Names and prices come from the
`OrderLine` rows (FR-B2-02). `moves` is the [moves table](../data-model.md#order-lifecycle).

## POST /api/staff/orders/{number}/status → `changeStatus(number, version, to, reason)`

Request: `{ "version": 1, "to": "Cancelled", "reason": "We ran out of fish today" }`. `reason` is
only read when `to` is `Cancelled`. The employee comes from the session, never the body.

Checks, in one `OrderStore.transaction` (research R5). The first one that fails answers, and
nothing is saved:

| Answer | When | Page text |
|---|---|---|
| `400 {"reason":"bad_request"}` | `version` isn't a whole number, or `to` isn't one of the 5 statuses | |
| `404 {"reason":"not_found"}` | no such order | |
| `409 {"reason":"conflict","order":{…}}` | `version` isn't the current one. `order` is the full `getOrder` answer. | "{last history employee} changed this order to {status} at {label}", the current order and its `moves`. The typed reason stays. |
| `422 {"reason":"final"}` | the order is Collected or Cancelled | "This order is {status}. It can't change." |
| `422 {"reason":"not_allowed","from":"Received","to":"Ready","next":"Preparing"}` | a skip or a backward move | "Move it to {next} first" |
| `422 {"reason":"reason_required"}` | a cancel whose trimmed reason is empty | "Enter a reason" |
| `422 {"reason":"reason_too_long"}` | a cancel whose trimmed reason is over 200 characters | "Use 200 characters or fewer" |
| `200` and the `getOrder` answer | saved: the status, version + 1, one `StatusChange` with the employee and the time | the new status, announced |

The page sends a move to Collected only after "Mark #{number} collected?" → Confirm (FR-B3-13). It
never resends a refused change (FR-B3-10). Choosing again sends the new `version` (FR-B3-11).

## GET /api/staff/problems → `listProblems()`

Unhandled notes, oldest first (FR-B4-04):

```json
{ "notes": [ { "id": 4, "orderNumber": 12, "text": "One iced tea was missing", "sent": { "at": "…", "label": "11:40" } } ] }
```

An empty list makes the page show "No open problems".

## POST /api/staff/problems/{id}/handled → `markHandled(noteId)`

| Answer | When | Page text |
|---|---|---|
| `200 {"id":4,"handledBy":"Luis","handledTime":{…}}` | it was unhandled. Saves the employee and the time. | the note leaves the list, and the badge goes down on the next poll |
| `409 {"reason":"already_handled","handledBy":"Elena","handledTime":{…}}` | someone marked it first (FR-B4-07) | "{handledBy} already handled this at {label}" |
| `404 {"reason":"not_found"}` | no such note | |

The tracking side (003) reads only `handled`, so no staff name or time reaches the customer
(FR-B4-09).
