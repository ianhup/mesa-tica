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

## Every page: the image rule (story M6)

The `Content-Security-Policy` header on every response becomes
`default-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`.
`blob:` is only for the photo the edit form shows before it is saved, made in the browser from the
picked file. Images still never come from another site (FR-M6-11, research R19).
## The dish object

Every route that returns a dish uses this shape:

```json
{
  "code": "M1", "name": "Chicken casado",
  "description": "Rice, beans, chicken, salad and plantain.",
  "ingredients": ["rice", "beans", "chicken", "salad", "plantain"],
  "price": 4500, "tags": ["gluten free", "nut free"], "containsNuts": false,
  "available": true, "stock": 12, "endDate": null,
  "photo": null,
  "version": 3,
  "soldOut": false, "soldOutWhy": null, "ended": false
}
```

`photo` is `null` or the photo's address on this server, `"/photos/{id}"` (FR-M6-09, -11). A new
photo always has a new address. `soldOutWhy` is `"staff"`, `"empty"`, `"both"` or `null`. `ended` is true when `endDate` is before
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
A `photo` entry has addresses as `from` and `to` and is written without them: "Photo added, Elena,
10:05" when `from` is `null`, "Photo replaced, …" when both are set, and "Photo removed, …" when
`to` is `null` (FR-M6-07).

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
| `photo` | string or `null` | the photo file the browser made (research R17), as base64 with no `data:` prefix, or `null` for Remove photo. Sent only from the edit form. |

`stockSeen` must be a whole number when `changes` has `stock`, and is ignored otherwise.

This is the one route whose body may be up to 1.5 MiB (1,572,864 bytes), so a photo just over 1 MB
still reaches the `photo_invalid` check. Any other route keeps 001's 32 KiB. A larger body gets
001's `413 {"reason":"too_large"}`, and the page shows "Use a JPEG, PNG or WebP photo under 1 MB."
for it too (research R17).

Checks, in this order (research R4). The first one that fails answers, and nothing is saved:

| Answer | When | Page text |
|---|---|---|
| `400 {"reason":"bad_request"}` | `version` isn't a whole number, `changes` isn't an object, a field is unknown or has the wrong JSON type, `stockSeen` is missing when `stock` is sent, or `photo` is a string that isn't base64 (`^[A-Za-z0-9+/]+={0,2}$` with a length that divides by 4) | |
| `404 {"reason":"not_found"}` | no such dish | |
| `409 {"reason":"conflict","dish":{…},"lastChange":{…}}` | `version` isn't the current one (FR-M5-07, -09) | "{employee} changed this dish at {label}: {field from → to, …}", the current values, and the typed values kept. Or "{employee} already marked it sold out at {label}" when every field sent already has the value sent (M5 scenario 6). |
| `422 {"reason":"invalid","errors":{…}}` | one or more field problems (below) | each problem next to its field, everything typed kept (FR-M4-11) |
| `409 {"reason":"stock_changed","ordered":2,"left":3,"dish":{…}}` | `stock` is sent and the stored stock isn't `stockSeen` (FR-M2-08, -09) | "2 were ordered since you opened this. 3 left now.", with 3 in the stock field |
| `200` and the dish | saved: the changed columns, `version + 1`, one `DishChange` per changed field. Also `200` with the dish unchanged when every sent field already had its value (for `photo`, only `null` on a dish with no photo). | "Saved", and "Still marked sold out. Press Back in stock to sell it." when `stock` was saved, `stock > 0` and `available` is still `false` (FR-M2-07) |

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
| `photo` | `photo_invalid` | "Use a JPEG, PNG or WebP photo under 1 MB." (FR-M6-03, -06). The decoded file is empty, over 1,048,576 bytes, or doesn't start with a JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`) or WebP (`RIFF`, 4 bytes, `WEBP`) signature. |

A photo change is a field like the others: the version is checked first, so a photo on an old
version gets the `409 conflict` above with the other employee's `lastChange` (FR-M6-08), and the
page keeps the picked photo in the form. In a `lastChange`, a photo change is
`{ "field": "photo", "from": null, "to": "/photos/9" }`, written "photo added" (or "photo
replaced", "photo removed") in the conflict message.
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
| `400 {"reason":"bad_request"}` | `fields` isn't an object, a field is unknown or has the wrong JSON type. `photo` is unknown here: a new dish gets its photo from the edit form (spec Assumptions) |
| `422 {"reason":"invalid","errors":{…}}` | the codes above, including `name_required` for a missing name, `nuts_required` for a missing `containsNuts`, and `name_taken` when another dish has the name, or got it a moment earlier (FR-M5-11) |
| `201` and the dish | saved: on sale, `version: 1`, and one `added` history entry (FR-M4-03, FR-M5-02) |

A new dish may start with `"stock": "0"`. It is saved with `available: true` and comes back with
`soldOut: true` and `soldOutWhy: "empty"`. `stock_required` applies only to a save on an existing
dish that sets `available` to true while its stock after the save is 0, never to an add.

There is no route to delete a dish (FR-M4-13).

## GET /photos/{id} (story M6)

The photo itself, for customers and staff, with no sign-in. `{id}` is a whole number from 1, as in
a dish's `photo` address. Served by `RestaurantStore.readPhoto(id)` (research R19).

| Answer | When |
|---|---|
| `200`, the bytes, `Content-Type` the stored type, `Cache-Control: public, max-age=31536000, immutable`, and 001's headers (`nosniff` included) | the photo exists |
| `404 {"reason":"not_found"}` | no such photo, including one that was replaced or removed, or an `{id}` that isn't a whole number |
| `405 {"reason":"method_not_allowed"}` | any method but `GET` and `HEAD` |

An address is never reused (`AUTOINCREMENT`), so keeping a photo for a year can never show the
wrong one.

## What customers get

As in [ordering-api.md](../../001-customer-ordering/contracts/ordering-api.md), with one more field
on each dish: `photo`, `null` or `"/photos/{id}"`, the same as on the staff dish object (FR-M6-09).
The next `GET /api/menu` reflects every saved change (FR-M5-06), leaves out dishes whose end date
has passed (FR-M3-04), and has no `version` field. The menu page shows the photo above the dish
name with the dish name as its `alt` (FR-M6-12), and nothing for `null` (FR-M6-10). A cart line
keeps no photo, and `POST /api/orders` never looks at one (FR-M6-13). A `POST /api/orders` for a cart that saw an older name,
no "Contains nuts" or a diet tag that is now gone gets `422 menu_changed` with `renamed`,
`contains_nuts` or `lost_tag` (FR-M4-16).
