# Data Model: Staff Order Management

The conventions are the same as [001 data-model](../001-customer-ordering/data-model.md): names
from `03-class.mmd` (with the additions in [research R15](research.md#r15-class-diagram-additions)),
`"Order"` always quoted, money as whole colones, times as ISO 8601 UTC `TEXT`.

## Migration step 2 (`src/db.js`)

Step 2 is added to the same migrations array, after 001's step 1, and runs in its own transaction
(001 R6). It only adds tables. `"Order"` and `OrderLine` already have every column this feature
uses.

### Employee

| Column | Type | Rule |
|---|---|---|
| `username` | TEXT PK | `CHECK (username <> '' AND username NOT GLOB '*[^a-z]*')`, so every character is `a` to `z`; the `employeeId` everywhere else |
| `displayName` | TEXT NOT NULL | "Luis", "Elena"; shown in history and conflicts |
| `passwordHash` | TEXT NOT NULL | `scrypt:<salt>:<key>`, base64url (research R2) |
| `onStaff` | INTEGER NOT NULL | default `1`, `CHECK (onStaff IN (0, 1))`; `0` after the remove command |

Rows are never deleted, so history keeps the name (FR-B5-04).

### Session

| Column | Type | Rule |
|---|---|---|
| `id` | TEXT PK | `randomBytes(32)` base64url, the cookie value |
| `employeeId` | TEXT NOT NULL | `REFERENCES Employee(username)` |
| `startedAt` | TEXT NOT NULL | server clock at sign-in |
| `endsAt` | TEXT NOT NULL | `startedAt` + 8 h (FR-B1-06) |

A session counts only when `endsAt > now` **and** its employee has `onStaff = 1` (research R1).
Sign out deletes the row. `createSession` deletes rows past `endsAt`.

### RefusedSignIn

| Column | Type | Rule |
|---|---|---|
| `address` | TEXT NOT NULL | network address (research R3) |
| `at` | TEXT NOT NULL | time of the refusal |

Index `(address, at)`. There is no username and no password (FR-B1-20). Rows older than 30
minutes are deleted.

### StatusChange

| Column | Type | Rule |
|---|---|---|
| `id` | INTEGER PK | history order within the order |
| `orderNumber` | INTEGER NOT NULL | `REFERENCES "Order"(number)` |
| `fromStatus` | TEXT NOT NULL | one of the 5 statuses |
| `toStatus` | TEXT NOT NULL | one of the 5 statuses |
| `employeeId` | TEXT NOT NULL | `REFERENCES Employee(username)`, taken from the session (FR-B3-06) |
| `changedAt` | TEXT NOT NULL | server clock |
| `reason` | TEXT | `CHECK ((toStatus = 'Cancelled') = (reason IS NOT NULL))` |

### ProblemNote

Created here, written by 003 (research R10).

| Column | Type | Rule |
|---|---|---|
| `id` | INTEGER PK | |
| `orderNumber` | INTEGER NOT NULL UNIQUE | `REFERENCES "Order"(number)`; one note per order (003 FR-C5-05) |
| `text` | TEXT NOT NULL | `CHECK (length(trim(text)) BETWEEN 1 AND 200)` |
| `sentAt` | TEXT NOT NULL | |
| `handled` | INTEGER NOT NULL | default `0`, `0` or `1` |
| `handledBy` | TEXT | `REFERENCES Employee(username)` |
| `handledAt` | TEXT | |

Table `CHECK`: `(handled = 0 AND handledBy IS NULL AND handledAt IS NULL) OR (handled = 1 AND handledBy IS NOT NULL AND handledAt IS NOT NULL)`.

## Columns of `"Order"` this feature writes

| Column | Written by | How |
|---|---|---|
| `status` | `saveStatus` | the new status |
| `version` | `saveStatus` | `version + 1`, only `WHERE version = <the version seen>` (FR-B3-07) |
| `cancellationReason` | `saveStatus` | the trimmed reason on a cancel, otherwise unchanged |

`customerConfirmedAt` is only read here (003 writes it). The staff page shows it only while the
order is Ready or Collected (spec edge case "I got it" on a Cancelled order). Stock is never given
back on a cancel (001 FR-A5-09, tested here).

## Order lifecycle

```text
Received  --Start preparing-->  Preparing  --Mark ready-->  Ready  --Mark collected (confirm)-->  Collected
   |                               |                          |
   +---------Cancel + reason-------+-----------+--------------+-------------------------------->  Cancelled
```

Each arrow, in one `OrderStore.transaction`: check the version, `canChange`, update `"Order"`
(status, version + 1, reason), and insert one `StatusChange`. Collected and Cancelled have no
arrows out. `moves(status)`, which the API returns as `moves`:

| Status | `moves` |
|---|---|
| Received | `["Preparing", "Cancelled"]` |
| Preparing | `["Ready", "Cancelled"]` |
| Ready | `["Collected", "Cancelled"]` |
| Collected, Cancelled | `[]` |

## Derived, never stored

- **History** (FR-B2-03): "Placed {label}" from `"Order".submittedAt`, then each `StatusChange` by `id`, joined to `Employee.displayName`.
- **Cancelled by and when** (FR-B2-04): the `StatusChange` with `toStatus = 'Cancelled'`.
- **Conflict text** (FR-B3-09): the last history entry of the current order in the 409.
- **Badge** (FR-B4-03): `COUNT(*) FROM ProblemNote WHERE handled = 0`.
- **Today** (FR-B1-11): orders with `submittedAt >=` midnight in America/Costa_Rica (research R7).

## Seed data (`npm run setup`, added only if missing)

| username | displayName | password from | onStaff |
|---|---|---|---|
| `luis` | Luis | `LUIS_PASSWORD` | 1 |
| `elena` | Elena | `ELENA_PASSWORD` | 1 |

No orders are seeded. Tests and the quickstart place orders through `POST /api/orders` (001), or
write rows straight into the temporary DB when they need an order from yesterday, a status change
from another time, or a problem note before 003 exists.
