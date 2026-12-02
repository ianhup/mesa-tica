# Data Model: Menu Admin

The conventions are the same as [001 data-model](../001-customer-ordering/data-model.md) and
[002 data-model](../002-staff-orders/data-model.md): names from `03-class.mmd` (with the additions
in [research R15](research.md#r15-class-diagram-additions)), `"Order"` always quoted, money as whole
colones, times as ISO 8601 UTC `TEXT`, dates as `TEXT 'YYYY-MM-DD'` in restaurant time.

## Migration step 3 (`src/db.js`)

Step 3 is added to the same migrations array, after 002's step 2, and runs in its own transaction
(001 R6). It adds one column and one table.

```sql
ALTER TABLE Dish ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE DishChange (
  id         INTEGER PRIMARY KEY,
  dishCode   TEXT NOT NULL REFERENCES Dish(code),
  field      TEXT NOT NULL CHECK (field IN ('added', 'name', 'description', 'ingredients', 'price',
                                            'tags', 'containsNuts', 'available', 'stock', 'endDate')),
  oldValue   TEXT,
  newValue   TEXT,
  employeeId TEXT NOT NULL REFERENCES Employee(username),
  changedAt  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  UNIQUE (dishCode, version, field)
);
```

003 R4's index on `StatusChange(orderNumber)` was planned "as migration step 3" if tracking ever
needs it. If it does, it is now step 5 (step 4 is the dish photo, below).

## Migration step 4 (`src/db.js`, story M6)

Step 4 comes after step 3 in the same array and runs in its own transaction. It adds the photo
table and one `Dish` column, and rebuilds `DishChange` so its `CHECK` allows `photo` (SQLite can't
change a `CHECK` in place; research R16).

```sql
CREATE TABLE DishPhoto (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  type  TEXT NOT NULL CHECK (type IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes BLOB NOT NULL CHECK (length(bytes) BETWEEN 1 AND 1048576)
);

ALTER TABLE Dish ADD COLUMN photoId INTEGER REFERENCES DishPhoto(id);

CREATE TABLE DishChange_new (
  id         INTEGER PRIMARY KEY,
  dishCode   TEXT NOT NULL REFERENCES Dish(code),
  field      TEXT NOT NULL CHECK (field IN ('added', 'name', 'description', 'ingredients', 'price',
                                            'tags', 'containsNuts', 'available', 'stock', 'endDate',
                                            'photo')),
  oldValue   TEXT,
  newValue   TEXT,
  employeeId TEXT NOT NULL REFERENCES Employee(username),
  changedAt  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  UNIQUE (dishCode, version, field)
);
INSERT INTO DishChange_new (id, dishCode, field, oldValue, newValue, employeeId, changedAt, version)
  SELECT id, dishCode, field, oldValue, newValue, employeeId, changedAt, version FROM DishChange;
DROP TABLE DishChange;
ALTER TABLE DishChange_new RENAME TO DishChange;
```

No table refers to `DishChange`, so the rebuild touches nothing else. Every history row keeps its
`id`, so the history order stays the same.

### Dish (from 001, one new column)

| Column | Rule |
|---|---|
| every 001 column | unchanged, including `CHECK (price > 0)`, `CHECK (stock >= 0)` and the nut free / `containsNuts` table `CHECK` (FR-A4-09, FR-M4-09) |
| `version` | INTEGER NOT NULL, default `1`. `+ 1` on every saved staff change, in the same `UPDATE` as the change, only `WHERE version = <the version the employee saw>` (FR-M5-07, -13). Orders never touch it (research R2). |
| `photoId` | INTEGER, `NULL` for no photo, `REFERENCES DishPhoto(id)` (migration step 4). Set in the same `UPDATE` as the rest of the save (FR-M6-07). One column, so a dish never has two photos (FR-M6-02). |

Rules this feature adds, checked by `MenuAdminController.checkDish` (research R6), not by the
database:

- `name` trimmed 1 to 60 characters, unique when case, accents and outer spaces are ignored (FR-M4-04, -05, research R7).
- `description` trimmed 1 to 300 characters.
- `ingredients` at least one, each 1 to 40 characters (FR-M4-06).
- `price` 1 to 999,999 (FR-M4-07). `stock` 0 to 999 (FR-M2-04).
- `tags` distinct, from the five tags, stored in the order vegan, vegetarian, gluten free, spicy, nut free (FR-M4-08); `vegan` only with `vegetarian` (FR-M4-18). The seed already follows this.
- `endDate` is `NULL` or a day; it can only be set or moved to today or later (FR-M3-01, -02). An end date that has passed stays as it is until someone changes it.
- `available = 1` needs `stock >= 1` when a save sets it (FR-M2-03): a save that sends `available: true` on a dish whose stock after the save is 0 gets `stock_required`. A save that only sets the stock, including to 0 on a dish on sale, is saved, and the dish shows as sold out (FR-M2-04, -06, SC-007).
- A new dish may start with stock 0 (FR-M2-04). It is added on sale with `available = 1` and shows as sold out until its stock is raised; `stock_required` is never given on an add.
- `photo` is `null` (remove) or base64 text that decodes to 1 to 1,048,576 bytes whose first bytes are a JPEG, PNG or WebP signature (FR-M6-03, -06, research R18), else `photo_invalid`. The type stored is the one the bytes show, never one the request names. A new dish has no photo (`photoId NULL`); `photo` is not a field of an add.

### DishPhoto (new, story M6)

| Column | Rule |
|---|---|
| `id` | INTEGER PK `AUTOINCREMENT`, so an id is never used twice, even after its row is deleted. The photo's address is `/photos/{id}`, so a new photo always has a new address (research R16). |
| `type` | `image/jpeg`, `image/png` or `image/webp`, from the bytes (research R18). Sent as `Content-Type`. |
| `bytes` | the photo file as the browser sent it, 1 to 1,048,576 bytes (FR-M6-06). |

A photo row belongs to the one dish whose `photoId` names it. When a save replaces or removes a
photo, the old row is deleted in the same transaction, after the `UPDATE` that stops `Dish`
pointing at it (key entity "Dish photo": a replaced or removed photo is not kept). Placed orders
never point at a photo (FR-M5-05).
### DishChange (new)

One row per field a save changed. The `id` is the history order.

| Column | Rule |
|---|---|
| `id` | INTEGER PK |
| `dishCode` | `REFERENCES Dish(code)` |
| `field` | one of the dish fields, `photo` (from migration step 4), or `added` for a new dish (FR-M5-02) |
| `oldValue`, `newValue` | the value before and after, as JSON (`4500`, `"Chicken casado"`, `["vegan","vegetarian"]`, `true`, `"2026-11-30"`, `null`). Both are `NULL` for `added`. For `photo`, the photo's address (`"/photos/7"`) or `null`: `null → "/photos/7"` is "Photo added", `"/photos/7" → "/photos/9"` is "Photo replaced", `"/photos/9" → null` is "Photo removed" (FR-M6-07). The bytes are never copied into the history. |
| `employeeId` | `REFERENCES Employee(username)`, from the session, never the request body (FR-M5-01) |
| `changedAt` | the server clock, the same for every row of one save |
| `version` | the dish version this save created, the same for every row of one save |

`UNIQUE (dishCode, version, field)` is the backstop for "one save per version" (FR-M5-08): two
saves on the same version can't both write their history. Rows are never updated or deleted.
`Employee` rows are never deleted either (002), so the history keeps a removed employee's name
(FR-M5-04).

## What one save writes

All in one `OrderStore.transaction`, after the checks in [research R4](research.md#r4-one-transaction-per-save):

| Action | `Dish` | `DishChange` rows |
|---|---|---|
| Mark sold out | `available = 0`, `version + 1`; `stock` unchanged (FR-M2-01) | 1: `available` `true → false` |
| Back in stock, stock above 0 | `available = 1`, `version + 1` | 1: `available` |
| Back in stock, 0 left | `available = 1`, `stock = n`, `version + 1` | 2: `available`, `stock` |
| Set the stock | `stock = n`, `version + 1`; `available` unchanged (FR-M2-07) | 1: `stock` |
| Set, move or remove the end date | `endDate`, `version + 1` | 1: `endDate` |
| Edit form | only the changed columns, `version + 1` | 1 per changed field (FR-M5-01, M5 scenario 8) |
| Photo added or replaced (edit form) | a new `DishPhoto` row; `photoId` = its id with the other changed columns, `version + 1`; the old `DishPhoto` row, if any, deleted | 1: `photo`, plus 1 per other changed field (FR-M6-07, M6 scenario 7) |
| Photo removed (edit form) | `photoId = NULL`, `version + 1`; the old `DishPhoto` row deleted | 1: `photo` |
| Add dish | a new row: code `N<rowid>`, `available = 1`, `version = 1` (FR-M4-03), `stock` 0 to 999 (0 makes it sold out from the start) | 1: `added` |
| Save with nothing changed | nothing (FR-M5-14) | none |
| Any refused save | nothing | none |

Nothing in this feature writes `"Order"`, `OrderLine`, `StatusChange` or `ProblemNote`, so a dish
change never reaches a placed order (FR-M5-05). A refused photo writes no `DishPhoto` row: the
photo row is inserted after every check, inside the same transaction as the `UPDATE`. An accepted order still lowers `Dish.stock` (001),
and that write isn't a staff change: no new `version` and no `DishChange` row.

## Derived, never stored

| Value | Rule | Where |
|---|---|---|
| `soldOut` | `!available \|\| stock === 0` (FR-M2-06) | 001's rule, sent to staff too |
| `soldOutWhy` | `"staff"` when only `available = 0`, `"empty"` when only `stock = 0`, `"both"`, or `null` (FR-M1-06) | `listDishes()` |
| `ended` | `endDate !== null && endDate < today` (FR-M1-07) | `listDishes()` |
| `today` | `todayIn(zone, now)` from 002's `src/time.js` | `listDishes()`, `checkDish` |
| name order | `localeCompare(…, 'en', { sensitivity: 'base' })` on `name` (FR-M1-05) | `listDishes()` |
| `ordered` | `stockSeen - stock` when a stock save is refused (FR-M2-09) | `saveDish` |
| `lastChange` | the `DishChange` rows with the dish's current `version` (FR-M5-09) | the `409 conflict` |
| `photo` | `photoId === null ? null : '/photos/' + photoId` (FR-M6-09, -11) | `readMenu()`, so the staff list and `/api/menu` both get it |

## Dish status shown to staff

| `available` | `stock` | `ended` | Row text | Actions |
|---|---|---|---|---|
| 1 | 1 to 999 | no | "On sale · {n} left" | Mark sold out, stock |
| 0 | 1 to 999 | no | "Sold out · marked by staff · {n} left" | Back in stock, stock |
| 1 | 0 | no | "Sold out · 0 left" | stock |
| 0 | 0 | no | "Sold out · marked by staff · 0 left" | Back in stock (asks for a count), stock |
| any | any | yes | "Ended {date} · hidden from customers", plus the sold-out text above when it applies | Change end date, Remove end date, and the actions above |

## Seed data

No new seed rows, and no seed photos: every dish starts with `photoId NULL`, so the demo set shows
no photos. The approved reference images stay as they are (research R20), except the menu Open images,
which change for 001's placeholder (001 FR-A1-12, T312). Existing dishes get
`version = 1` from the column default and have no `added` row, so their history ends with "Added at setup" (research R9). Tests that need other states write
the temporary DB directly, as in 001. The load test (SC-001) adds dishes through
`POST /api/staff/menu` until there are 100.
