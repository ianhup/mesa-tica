# Contract: Cart module (`public/js/cart.js`)

This is the `Cart` class from `03-class.mmd`. It is a DOM-free ES module, so `node --test` and the
page both import it. The storage is passed in, so tests pass a `Map`-backed fake, and the page
passes `localStorage`. The state is saved under `mesa-tica.cart` after every change. Its shape is
in [data-model.md](../data-model.md).

```js
import { Cart } from './cart.js';
const cart = new Cart(storage);   // storage: { getItem(key), setItem(key, value), removeItem(key) }
```

Every editing method returns `{ ok: true }` or `{ ok: false, error, left? }`. On an error the
cart is not changed (FR-A2-03).

| Method | Does | Errors |
|---|---|---|
| `add(dish)` | `dish` is one entry from `GET /api/menu`. Adds a line with quantity 1 and the price, name, `containsNuts`, tags and stock seen, or adds 1 to an existing line. | `sold_out`; `max_99`; `only_left` with `left`; `locked` |
| `setQuantity(dishCode, quantity)` | `quantity` is the raw typed text. Accepts it only when `/^\d+$/` matches the trimmed text and the number is from 1 to 99 and no more than the line's stock (research R9). | `whole_number` (`0`, `-1`, `1.5`, `abc`, empty, `100`); `only_left` with `left`; `locked` |
| `remove(dishCode)` | Removes the line. | `locked` |
| `total()` | Returns the sum of price × quantity as a whole number. No fees (FR-A2-05, -06). | none |
| `getSubmission()` | Creates the `submissionId` if missing (16 random bytes from `crypto.getRandomValues`, as hex), sets `locked`, saves, and returns `{ submissionId, items }` in the shape `POST /api/orders` expects. | none |
| `updatePrices(menu)` | After a 422 `menu_changed`: for each line, sets the price, name, `containsNuts`, tags and stock from `menu`, lowers the quantity to the stock, removes lines that are sold out or not in `menu`, then unlocks. It keeps `submissionId` (FR-A3-11, -12). | none |
| `clear()` | After a 200: removes the lines, the `submissionId` and the lock (FR-A3-21). | none |
| `isLocked()` | Returns `true` while a submission is waiting or not confirmed (FR-A3-24). | none |
| `unlock()` | After any other 422 (`closed`, `empty_cart`, `bad_quantity`, `bad_items`), a `429 too_many_orders`, or any answer that is not `200`, `422`, `429` or a network error: unlocks and keeps the lines and `submissionId`. | none |

Read-only accessors for the page: `lines()` returns copies of the lines, and `count()` returns the
total quantity for the phone bar.

## How MenuPage uses it on Place order

| Result | MenuPage does |
|---|---|
| `200` | Saves `lastConfirmation` with `status: "Received"`, calls `cart.clear()`, shows Confirmed with "Received" (FR-A3-18, FR-A3-25). A retry's `200` can return the order with a later `status`; the page still stores and shows "Received". |
| `422 menu_changed` | Calls `cart.updatePrices(body.dishes)` and lists `body.changes` in a warning message. Place order is back on. |
| other `422` | Calls `cart.unlock()` and shows the refusal (for `closed`, the next opening). |
| `429 too_many_orders` (iteration 2) | Calls `cart.unlock()` and shows "Too many orders from this connection. Try again in a few minutes." in the same alert as the other refusals, announced (FR-A3-28, FR-AX-02). The lines and `submissionId` are kept, so pressing Place order later sends the same id. |
| network error, or no answer in 10 s | Keeps the cart locked and shows "Not confirmed yet. Press Place order to try again." Pressing again calls `getSubmission()`, which returns the same id. |
| page reload while locked | Shows the Not confirmed yet state. |
| any other answer (`400`, `404`, `405`, `413`, `500`, a `429` with another reason, or any status not above) | Calls `cart.unlock()` and shows the error message "Something went wrong. Try again." The lines and `submissionId` are kept, so pressing again sends the same id. |

While the cart is locked, its off controls (quantity fields, Remove, Add and Place order) have
`aria-describedby="cart-locked"`, the visible `<p id="cart-locked">` under the cart heading with
"Placing your order…" or "Not confirmed yet. Press Place order to try again." (005 `checkState`
check 8).
