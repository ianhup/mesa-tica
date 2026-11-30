# Contract: Menu Admin HTTP API

One route per public `MenuAdminController` method. JSON in and out. The headers, 404, 405, 413 and
500 answers are the same as [ordering-api.md](../../001-customer-ordering/contracts/ordering-api.md).
`checkDish(dish, changes, today)` is internal and has no route.

## Rules for every `/api/staff/menu*` route

These are 002's rules, checked by `src/server.js` before the controller runs
([staff-api.md](../../002-staff-orders/contracts/staff-api.md#rules-for-every-apistaff-route)):

1. **Other websites** (FR-M1-10): a `POST` with no `Origin`, or with an `Origin` whose host isn't `Host`, gets `403 {"reason":"cross_site"}`, and nothing runs.
2. **Sign-in** (FR-M1-01, -02, -03): no `mesa_staff` session, an ended one, or one whose employee was taken off the staff gets `401 {"reason":"signed_out"}` with no dish data, and nothing is saved. Every employee on the staff can use every route.

The employee written in the history always comes from the session, never from the body. Times are
002's `Time`: `{ "at": "2026-11-29T17:10:00.000Z", "label": "11:10" }`.

## Pages

| Route | Serves |
|---|---|
| `GET /staff/menu` | `public/staff-menu.html` (MenuAdminPage). No data in it, so it loads without a sign-in. On `401` the page goes to `/staff#menu` or `/staff#menu-ended` (research R1). |

## The dish object

Every route that returns a dish uses this shape:

```json
{
  "code": "M1", "name": "Chicken casado",
  "description": "Rice, beans, chicken, salad and plantain.",
  "ingredients": ["rice", "beans", "chicken", "salad", "plantain"],
  "price": 4500, "tags": ["gluten free", "nut free"], "containsNuts": false,
  "available": true, "stock": 12, "endDate": null,
  "version": 3,
  "soldOut": false, "soldOutWhy": null, "ended": false
}
```

`soldOutWhy` is `"staff"`, `"empty"`, `"both"` or `null`. `ended` is true when `endDate` is before
today in restaurant time ([data-model.md](../data-model.md#derived-never-stored)).

## GET /api/staff/menu → `listDishes()`

Every dish, including sold-out and ended ones, in name order (FR-M1-05). The page asks every 2 s
(research R11).

```json
{
  "updated": { "at": "…", "label": "12:40" },
  "today": "2026-11-29",
  "dishes": [ { "…": "the dish object" } ]
}
```

An empty `dishes` makes the page show "No dishes yet" and Add dish.

## GET /api/staff/menu/{code}/history → `getHistory(code)`

`404 {"reason":"not_found"}` if there is no such dish. Newest first (FR-M5-03):

```json
{
  "code": "D2",
  "entries": [
    { "field": "price", "from": 1000, "to": 1200, "employee": "Luis", "time": { "at": "…", "label": "11:10" }, "version": 2 },
    { "field": "description", "from": "Unsweetened tea, 350 mL.", "to": "Unsweetened black tea, 350 mL.", "employee": "Luis", "time": { "at": "…", "label": "11:10" }, "version": 2 }
  ]
}
```

A new dish's last entry is `{ "field": "added", "from": null, "to": null, … }`, shown as
"Added, Luis, 09:30". A dish from setup has no such entry, and the page ends its list with "Added at
setup". The page writes each entry as "{Field} {from} → {to}, {employee}, {label}", with prices as
`formatColones`, `available` as "Sold out" or "On sale", and `endDate` `null` as "No end date".

## POST /api/staff/menu/{code} → `saveDish(code, version, stockSeen, changes)`

Request: only the fields the employee changed, as typed (research R3):

```json
{ "version": 3, "stockSeen": 5, "changes": { "price": "₡4,800", "description": "Rice, beans, grilled chicken, salad and plantain." } }
```

| Field in `changes` | JSON type | What the page sends |
|---|---|---|
| `name`, `description` | string | the typed text |
| `ingredients` | string | the typed text, comma separated |
| `price`, `stock` | string | the typed text |
| `tags` | array of strings | the checked tags |
| `containsNuts`, `available` | boolean | the choice |
| `endDate` | string `YYYY-MM-DD` or `null` | the picked day, or `null` for Remove end date |

`stockSeen` must be a whole number when `changes` has `stock`, and is ignored otherwise.

Checks, in this order (research R4). The first one that fails answers, and nothing is saved:

| Answer | When | Page text |
|---|---|---|
| `400 {"reason":"bad_request"}` | `version` isn't a whole number, `changes` isn't an object, a field is unknown or has the wrong JSON type, or `stockSeen` is missing when `stock` is sent | |
| `404 {"reason":"not_found"}` | no such dish | |
| `409 {"reason":"conflict","dish":{…},"lastChange":{…}}` | `version` isn't the current one (FR-M5-07, -09) | "{employee} changed this dish at {label}: {field from → to, …}", the current values, and the typed values kept. Or "{employee} already marked it sold out at {label}" when every field sent already has the value sent (M5 scenario 6). |
| `422 {"reason":"invalid","errors":{…}}` | one or more field problems (below) | each problem next to its field, everything typed kept (FR-M4-11) |
| `409 {"reason":"stock_changed","ordered":2,"left":3,"dish":{…}}` | `stock` is sent and the stored stock isn't `stockSeen` (FR-M2-08, -09) | "2 were ordered since you opened this. 3 left now.", with 3 in the stock field |
| `200` and the dish | saved: the changed columns, `version + 1`, one `DishChange` per changed field. Also `200` with the dish unchanged when every sent field already had its value. | "Saved", and "Still marked sold out. Press Back in stock to sell it." when `stock` was saved, `stock > 0` and `available` is still `false` (FR-M2-07) |

`lastChange` is the last save on the dish:

```json
{ "employee": "Elena", "time": { "at": "…", "label": "12:41" }, "changes": [ { "field": "stock", "from": 8, "to": 0 } ] }
```

The page never resends a refused save on its own. Saving again sends the current `version` and
`stockSeen` from the refusal (FR-M5-10).

### `errors` codes

Every problem found is listed, one code per field.

| Field | Code | Page text |
|---|---|---|
| `name` | `name_required` | "Enter a name" |
| `name` | `name_too_long` | "Use 60 characters or fewer" |
| `name` | `name_taken` | "A dish with this name already exists" (FR-M4-05) |
| `description` | `description_required` | "Enter a description" |
| `description` | `description_too_long` | "Use 300 characters or fewer" |
| `ingredients` | `ingredients_required` | "Enter at least one ingredient" |
| `ingredients` | `ingredient_too_long` | "Each ingredient can have 40 characters or fewer" |
| `price` | `price_format` | "Enter a price in whole colones from 1 to 999,999" |
| `stock` | `stock_format` | "Enter a whole number from 0 to 999" (FR-M2-05) |
| `stock` | `stock_required` | "How many are left? Enter a number from 1 to 999" (FR-M2-03). Only when the save sends `available: true` and the stock after the save is 0. Setting the stock to 0 on a dish on sale is saved. |
| `tags` | `tag_unknown` | "Pick tags from the list" |
| `tags` | `vegan_needs_vegetarian` | "A vegan dish is also vegetarian" (FR-M4-18) |
| `tags`, `containsNuts` | `nut_free_and_nuts` | "A dish with Contains nuts can't be nut free" (FR-M4-09) |
| `containsNuts` | `nuts_required` | "Choose Yes or No for Contains nuts" (add only, FR-M4-14) |
| `endDate` | `end_date_past` | "Pick today or a later date" (FR-M3-02) |

## POST /api/staff/menu → `addDish(fields)`

Request: every field except `available`, with the same types as above. `endDate` may be left out
or `null`.

```json
{ "fields": { "name": "Gallo pinto", "description": "Rice and black beans fried with onion and cilantro.",
  "ingredients": "rice, black beans, onion, cilantro", "price": "2500",
  "tags": ["vegan", "vegetarian", "gluten free"], "containsNuts": false, "stock": "20", "endDate": null } }
```

| Answer | When |
|---|---|
| `400 {"reason":"bad_request"}` | `fields` isn't an object, a field is unknown or has the wrong JSON type |
| `422 {"reason":"invalid","errors":{…}}` | the codes above, including `name_required` for a missing name, `nuts_required` for a missing `containsNuts`, and `name_taken` when another dish has the name, or got it a moment earlier (FR-M5-11) |
| `201` and the dish | saved: on sale, `version: 1`, and one `added` history entry (FR-M4-03, FR-M5-02) |

A new dish may start with `"stock": "0"`. It is saved with `available: true` and comes back with
`soldOut: true` and `soldOutWhy: "empty"`. `stock_required` applies only to a save on an existing
dish that sets `available` to true while its stock after the save is 0, never to an add.

There is no route to delete a dish (FR-M4-13).

## What customers get

Unchanged from [ordering-api.md](../../001-customer-ordering/contracts/ordering-api.md). The next
`GET /api/menu` reflects every saved change (FR-M5-06), leaves out dishes whose end date has passed
(FR-M3-04), and has no `version` field. A `POST /api/orders` for a cart that saw an older name,
no "Contains nuts" or a diet tag that is now gone gets `422 menu_changed` with `renamed`,
`contains_nuts` or `lost_tag` (FR-M4-16).
