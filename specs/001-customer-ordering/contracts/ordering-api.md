# Contract: Ordering HTTP API

One route per `OrderingController` method (one-shot brief, section 3). JSON in and out, UTF-8.
`openStatus(now)` and `validate(items, now)` are internal and have no routes.

## Headers on every response

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`; 004 adds `img-src 'self' blob:` ([menu-admin-api.md](../../004-menu-admin/contracts/menu-admin-api.md) "Every page: the image rule"), so dish photos still come only from this server |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Cache-Control` | `no-store` on every `/api/*` response |

Other server answers: an unknown path gives `404 {"reason":"not_found"}`, a known path with the
wrong method gives `405 {"reason":"method_not_allowed"}`, a body over 32 KB gives
`413 {"reason":"too_large"}`, and an unexpected error gives `500 {"reason":"server_error"}`, logged
without the URL or body.

## Pages

| Route | Serves |
|---|---|
| `GET /` | `public/index.html` (MenuPage) |
| `GET /css/*.css`, `GET /js/*.js`, `GET /img/icons/*.svg` | only files that exist in `public/` at startup (research R8); iteration 2 adds `/img/icons/dish.svg`, the placeholder's icon |
| `GET /photos/{id}` | a dish photo, owned by 004 ([menu-admin-api.md](../../004-menu-admin/contracts/menu-admin-api.md) "GET /photos/{id}"): `200` with the bytes and `Cache-Control: public, max-age=31536000, immutable`, or `404` |

## GET /api/menu → `OrderingController.getMenu()`

Returns only the dishes in season (research R3), in menu order, with open or closed from the
server clock.

`200` while open:

```json
{
  "restaurant": { "name": "Mesa Tica" },
  "open": true,
  "closesAt": "21:00",
  "nextOpening": null,
  "dishes": [
    {
      "code": "M1", "name": "Chicken casado",
      "description": "Rice, beans, chicken, salad and plantain.",
      "price": 4500, "available": true, "soldOut": false,
      "ingredients": ["rice", "beans", "chicken", "salad", "plantain"],
      "tags": ["gluten free", "nut free"], "containsNuts": false,
      "stock": 40, "endDate": null, "photo": null
    }
  ]
}
```

`photo` (iteration 2, from 004) is `null` or `"/photos/{id}"` on this server. The menu page shows
`<img src="{photo}" alt="{name}" width="1200" height="900" loading="lazy" decoding="async">` in the
card's 4:3 photo frame, and the `aria-hidden` placeholder when `photo` is `null` or the image fails
to load (FR-A1-11 to -13, research R20). Nothing else reads it: the cart and `POST /api/orders` never
look at a photo.

`200` while closed: `"open": false, "closesAt": null, "nextOpening": { "day": "today", "time": "10:00", "at": "2026-11-30T16:00:00.000Z" }`.
`day` is `"today"`, `"tomorrow"` or a weekday name in restaurant time. The page shows
"Closed. Opens {day} at {time}".

## POST /api/orders → `OrderingController.placeOrder(submissionId, items)`

Request:

```json
{
  "submissionId": "9f2c4e1a7b3d5f60a1b2c3d4e5f60718",
  "items": [
    { "dishCode": "M1", "quantity": 1, "price": 4500, "name": "Chicken casado",
      "containsNuts": false, "tags": ["gluten free", "nut free"] }
  ]
}
```

There are no personal fields. Unknown extra fields are ignored. `price`, `name`, `containsNuts`
and `tags` are what the customer saw, and they are used only for the comparison. The total always
comes from the current menu (FR-A3-14).

### Order of checks

1. The body is a JSON object and `submissionId` matches `^[A-Za-z0-9_-]{16,64}$`. If not: `400 {"reason":"bad_request"}`.
2. `OrderStore.transaction` starts.
3. `findBySubmission(submissionId)`. If found, return `200` with that order, whatever the items say, open or closed, and at the order limit or not. A retry is never counted (FR-A3-04, FR-A3-29).
4. The order limit (iteration 2, research R22). If 5 orders were accepted from this request's network address in the last 15 minutes: `429 {"reason":"too_many_orders"}`, nothing is written and nothing is counted (FR-A3-28). The address is the `X-Real-IP` header, the one Railway's proxy sets, when `RAILWAY_ENVIRONMENT_NAME` is set and the header isn't empty, else the connection's address; `X-Forwarded-For` isn't read (FR-A3-31, research R24). It is never stored or logged (FR-A3-33).
5. `validate(items, now)`. The first failing check gives `422`, nothing is written, and nothing is counted (FR-A3-12, FR-A3-30):

| Reason | When | Extra fields |
|---|---|---|
| `empty_cart` | `items` is an empty array | |
| `bad_items` | `items` is not an array, a line is not an object, `dishCode` is not a string, a `dishCode` repeats, or a seen field has the wrong type | |
| `bad_quantity` | `Number.isInteger(quantity)` is false, or the quantity is not from 1 to 99 | `dishCode` |
| `closed` | `openStatus(now).open` is false | `nextOpening` (shape above) |
| `menu_changed` | one or more changes below | `changes`, `dishes` (same shape as `GET /api/menu`) |

6. `createOrder(submissionId, items)` writes the `Order`, the `OrderLine` rows and the stock decrease; the order's time is added to the address's count; then `COMMIT`. If the `COMMIT` fails, the time is taken back out.

### `429` too many orders (iteration 2)

```json
{ "reason": "too_many_orders" }
```

No other field: the answer never echoes the address. The page shows "Too many orders from this
connection. Try again in a few minutes." The same `submissionId` is accepted once the oldest of the
5 counted orders is 15 minutes old, or after a server restart (FR-A3-34).

### `changes[]` for `menu_changed`

Every change for every line goes in one list (Edge case: several changes at once). `name` is the
name the customer saw.

| `change` | When | Extra | Page text |
|---|---|---|---|
| `ended` | the dish isn't on the menu now (unknown code or past its end date) | | "{name} is no longer on the menu" |
| `sold_out` | `soldOut` is true | | "{name} sold out" |
| `stock` | the quantity is more than the stock and the stock is at least 1 | `to` (stock left) | "Only {to} {name} left" |
| `price` | the price seen differs from the current price | `from`, `to` | "{name} now costs ₡{to} (was ₡{from})" |
| `renamed` | the name seen differs from the current name | `from`, `to` | "{from} is now called {to}" |
| `contains_nuts` | the customer saw it without nuts and it now has the warning | | "{name} now contains nuts" |
| `lost_tag` | a tag the customer saw among vegan, vegetarian, gluten free and nut free is gone | `tag` | "{name} is no longer {tag}" |

A line with `ended` or `sold_out` gets no other changes listed. These never refuse a submission
(FR-A3-27): a changed description or ingredients, an added tag, or `spicy` added or removed.

Example:

```json
{
  "reason": "menu_changed",
  "changes": [
    { "dishCode": "M1", "name": "Chicken casado", "change": "price", "from": 4000, "to": 4500 },
    { "dishCode": "S1", "name": "Beef empanada", "change": "stock", "to": 1 }
  ],
  "dishes": [ "…the current in-season menu…" ]
}
```

### `200` accepted, or a retry of an accepted submission

```json
{
  "number": 12,
  "trackingLink": "/track/Q2h4dGZ1bm55dG9rZW4xMjM",
  "status": "Received",
  "submittedAt": "2026-11-30T16:05:00.000Z",
  "total": 7900
}
```

The page shows `location.origin + trackingLink`. A retry returns the order's current `status`
(research R18). No route changes or cancels an order for the customer (FR-A3-23).
