# Data Model: Customer Ordering

Table and column names are the class and attribute names from `03-class.mmd`. `Order` is a
reserved word in SQL, so it is always quoted as `"Order"`. Money is whole colones stored as
`INTEGER`. Times are ISO 8601 UTC `TEXT`. Dates are `TEXT 'YYYY-MM-DD'` in restaurant time.

## Server tables (migration step 1, `src/db.js`)

### Restaurant (setup data, one row)

| Column | Type | Rule |
|---|---|---|
| `id` | INTEGER PK | `CHECK (id = 1)` |
| `name` | TEXT NOT NULL | "Mesa Tica" |
| `timeZone` | TEXT NOT NULL | `America/Costa_Rica` |
| `weeklyHours` | TEXT NOT NULL | JSON `[{ "day": "Monday", "opens": "10:00", "closes": "21:00" }, …]`; a missing day means closed (research R2) |
| `collectionInstructions` | TEXT NOT NULL | used by 003 |
| `contact` | TEXT NOT NULL | used by 003 |

Read by `RestaurantStore.readRestaurant()`, with `weeklyHours` parsed.

### Dish

| Column | Type | Rule |
|---|---|---|
| `code` | TEXT PK | for example `M1` |
| `name` | TEXT NOT NULL | |
| `description` | TEXT NOT NULL | |
| `price` | INTEGER NOT NULL | `CHECK (price > 0)` |
| `available` | INTEGER NOT NULL | `0` or `1`; `0` is the staff "sold out" mark |
| `ingredients` | TEXT NOT NULL | JSON array of strings, default `[]` |
| `tags` | TEXT NOT NULL | JSON array, each one of `vegan`, `vegetarian`, `gluten free`, `spicy`, `nut free` |
| `containsNuts` | INTEGER NOT NULL | `0` or `1`, default `0` (research R16) |
| `stock` | INTEGER NOT NULL | `CHECK (stock >= 0)` |
| `endDate` | TEXT | `NULL` or `YYYY-MM-DD` |

Table `CHECK`: `NOT (containsNuts = 1 AND tags LIKE '%"nut free"%')` (FR-A4-09).

Rows keep the setup order (rowid), which is the menu order. `RestaurantStore.readMenu()` returns
every row with the lists parsed and the booleans as `true` or `false`.

Derived in `OrderingController`, never stored:

- `soldOut = !available || stock === 0` (FR-A1-05)
- `inSeason = endDate === null || endDate >= todayInRestaurantZone` (FR-A5-07)
- `photo = photoId === null ? null : '/photos/' + photoId` (iteration 2). The `photoId` column and the `DishPhoto` table come from 004's migration step 4 ([../004-menu-admin/data-model.md](../004-menu-admin/data-model.md)); this feature adds no column. The menu page draws the photo when `photo` is a string, and the placeholder when it is `null` or the photo fails to load (FR-A1-11, -12).

### "Order"

| Column | Type | Rule |
|---|---|---|
| `number` | INTEGER PK AUTOINCREMENT | unique, never reused (FR-A3-16) |
| `submissionId` | TEXT NOT NULL UNIQUE | one order per submission (FR-A3-05) |
| `trackingToken` | TEXT NOT NULL UNIQUE | `randomBytes(16)` base64url (FR-A3-17) |
| `submittedAt` | TEXT NOT NULL | the server clock at acceptance |
| `status` | TEXT NOT NULL | default `Received`; `CHECK (status IN ('Received','Preparing','Ready','Collected','Cancelled'))` |
| `version` | INTEGER NOT NULL | default `1`; goes up 1 on each status change (002) |
| `total` | INTEGER NOT NULL | the sum of the line prices × quantities at acceptance (FR-A3-14) |
| `cancellationReason` | TEXT | `NULL` until 002 cancels |
| `customerConfirmedAt` | TEXT | `NULL` until 003's "I got it" |

There are no columns for a name, phone, email or address, and there never will be (FR-A3-02).
There is no column for a network address either (FR-A3-33): the order limit below lives in memory.

### OrderLine

| Column | Type | Rule |
|---|---|---|
| `id` | INTEGER PK | line order within the order |
| `orderNumber` | INTEGER NOT NULL | `REFERENCES "Order"(number)` |
| `dishName` | TEXT NOT NULL | copied at acceptance (FR-A3-15) |
| `price` | INTEGER NOT NULL | copied at acceptance |
| `quantity` | INTEGER NOT NULL | `CHECK (quantity BETWEEN 1 AND 99)` |

An Order has 1 or more OrderLines. They are rows, never JSON inside the Order.

## Order lifecycle (this feature)

```text
(no row) --placeOrder accepted--> Received        [Order + OrderLines + stock decrease, one transaction]
(no row) --placeOrder refused---> (no row)        [nothing written, stock unchanged]
Received --resend same submissionId--> same row returned, nothing written
```

The moves after Received belong to 002. Stock is never given back (FR-A5-09).

## Order count (server memory only, iteration 2)

`OrderLimit` in `src/ordering/order-limit.js` (research R22). Never written to SQLite, an order, a
file or the log (FR-A3-32, -33), and empty after every restart (FR-A3-34).

```text
Map<address: string, acceptedAt: number[]>   // ms since epoch, oldest first, at most 5 per address
```

| Rule | |
|---|---|
| Key | `clientAddress(req)`: the `X-Real-IP` header on Railway, the one Railway's proxy sets, else the connection's address; `X-Forwarded-For` isn't read (FR-A3-31, research R24) |
| A time counts | while `now - t < 15 × 60 × 1000` |
| Allowed | fewer than 5 times count for the address (FR-A3-28) |
| Written | one time per accepted order, in the order transaction after `createOrder`; never for a retry (found by `submissionId`) or a refusal (FR-A3-29, -30); taken back out if the `COMMIT` fails |
| Removed | an address's old times on each check of it, the key when it has none left, and every stale key once per 15 minutes |

Order lifecycle with the limit:

```text
(no row) --placeOrder, address under the limit, valid--> Received      [+1 time for the address]
(no row) --placeOrder, address at the limit------------> (no row)      [429 too_many_orders, nothing written, no time added]
Received --resend same submissionId, at the limit or not--> same row   [no time added]
```

## Browser storage (owned by `Cart` and `MenuPage`)

### `localStorage["mesa-tica.cart"]` (Cart)

```json
{
  "lines": [
    { "dishCode": "M1", "quantity": 1, "price": 4500, "name": "Chicken casado",
      "containsNuts": false, "tags": ["gluten free", "nut free"], "stock": 40 }
  ],
  "submissionId": null,
  "locked": false
}
```

- A line keeps no photo: a photo change never changes the cart or refuses an order (004 FR-M6-13).
- `price`, `name`, `containsNuts` and `tags` are what the customer saw. They are sent with Place order so the server can compare (FR-A3-10).
- `stock` is the stock when the line was added or last refreshed by `updatePrices(menu)`. It is used only as the browser-side limit; the server re-checks it (FR-A5-03).
- `submissionId` is set by `getSubmission()` and cleared only by `clear()`. `locked` is described in [contracts/cart-module.md](contracts/cart-module.md).
- Line rules: one line per `dishCode`; `quantity` is a whole number from 1 to 99 and no more than `stock`.

### `localStorage["mesa-tica.lastConfirmation"]` (MenuPage)

```json
{ "number": 12, "trackingLink": "/track/<token>", "status": "Received" }
```

`status` is always `"Received"`, the status at acceptance (FR-A3-18, -25), even when a retry's `200`
returns the order with a later status. It is replaced by the next confirmation, removed by Dismiss,
and never sent anywhere (FR-A3-25, -26).

## Seed data (`npm run setup`, inserted only if the table is empty, in this order)

Restaurant: Mesa Tica, `America/Costa_Rica`, every day 10:00 to 21:00. Collection instructions and contact as in the one-shot brief section 4.

| code | name | description | price | available | ingredients | tags | nuts | stock | endDate |
|---|---|---|---:|---|---|---|---|---:|---|
| M1 | Chicken casado | Rice, beans, chicken, salad and plantain. | 4500 | yes | rice, beans, chicken, salad, plantain | gluten free, nut free | no | 40 | |
| M2 | Vegetarian casado | Rice, beans, vegetables, salad and plantain. | 4000 | yes | rice, beans, vegetables, salad, plantain | vegetarian, gluten free, nut free | no | 30 | |
| M3 | Fish casado | Rice, beans, fish and salad. | 5000 | **no** | rice, beans, fish, salad | gluten free, nut free | no | 20 | |
| M4 | Cordon bleu | Breaded fillet filled with ham and cheese, with fries. | 5500 | yes | chicken, ham, cheese, breadcrumbs, potato | nut free | no | 15 | |
| S1 | Beef empanada | Corn pastry filled with seasoned beef. | 1500 | yes | corn dough, beef, onion, chili | gluten free, spicy, nut free | no | **3** | |
| S2 | Cheese empanada | Corn pastry filled with cheese. | 1400 | yes | corn dough, cheese | vegetarian, gluten free, nut free | no | 25 | |
| S3 | Garden salad | Lettuce, tomato and cucumber. | 2500 | yes | lettuce, tomato, cucumber, lime | vegan, vegetarian, gluten free, nut free | no | 20 | |
| S4 | Plantain side | Sweet fried plantain. | 1200 | yes | ripe plantain, oil | vegan, vegetarian, gluten free, nut free | no | 30 | |
| T1 | Tres leches | Sponge cake soaked in three milks. | 2200 | yes | flour, eggs, milk, cream, sugar | vegetarian, nut free | no | 12 | |
| D1 | Horchata | Rice drink, 350 mL. | 1300 | yes | rice, milk, cinnamon, almonds | vegetarian, gluten free | **yes** | 30 | |
| D2 | Iced tea | Unsweetened tea, 350 mL. | 1000 | yes | black tea, water, lime | vegan, vegetarian, gluten free, nut free | no | 50 | |
| D3 | Piña natural | Fresh pineapple drink, 350 mL. | 1500 | yes | piña, water | vegan, vegetarian, gluten free, nut free | no | 20 | 2026-12-31 |

Check values: 1 M1 + 1 S2 + 2 D2 = ₡7,900. Setting D2 to 3 gives ₡8,900. Removing S2 instead gives ₡6,500. A search for "chicken" finds M1 and M4. A search for "pina" finds D3. Tests that need other values (stock 0, a past end date, a renamed T1) change the temporary DB directly.
