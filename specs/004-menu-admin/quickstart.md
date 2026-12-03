# Quickstart: Menu Admin

These steps show the feature working end to end, on top of
[001's](../001-customer-ordering/quickstart.md) and [002's](../002-staff-orders/quickstart.md)
quickstarts. The routes and answers are in [contracts/menu-admin-api.md](contracts/menu-admin-api.md),
and the tables in [data-model.md](data-model.md).

## Prerequisites

The same as 002: Node 24, the staff passwords for setup, plus `npm install` and
`npx playwright install chromium` for the browser checks only.

## 1. Migration and the offline test suite

```sh
LUIS_PASSWORD=luis-demo-pass ELENA_PASSWORD=elena-demo-pass npm run setup
npm test
```

Expected: setup runs migration step 3 once (`PRAGMA user_version` is 3, and running setup again
changes nothing), and every seed dish has `version` 1. Every test passes, each named after its ID
(`FR-M2-08 …`, `SC-003 …`). This includes SC-003 (100 pairs of saves on the same version), SC-009
(orders against a typed stock count), FR-M5-11 (100 pairs of adds with the same name) and SC-001
locally.

## 2. The routes with curl

```sh
TEST_NOW=2026-11-29T17:00:00Z npm start     # Sunday 11:00 in Costa Rica
```

Sign in as Luis with `-c jar` as in 002's quickstart. With `O='Origin: http://localhost:3000'` and
`J='content-type: application/json'`:

| Check | Command | Expected |
|---|---|---|
| No sign-in | `curl -s localhost:3000/api/staff/menu` | `401 signed_out`, no dishes |
| From another site | `curl -s -b jar -H 'Origin: https://evil.example' -H "$J" -d '{"version":1,"changes":{"available":false}}' localhost:3000/api/staff/menu/D2` | `403 cross_site`; the list still shows D2 on sale |
| The list | `curl -s -b jar localhost:3000/api/staff/menu` | 12 dishes in name order, starting with Beef empanada; Fish casado has `soldOutWhy: "staff"`; `today: "2026-11-29"` |
| Mark sold out | `curl -s -b jar -H "$O" -H "$J" -d '{"version":1,"changes":{"available":false}}' localhost:3000/api/staff/menu/D2` | `200`, `available: false`, `stock: 50`, `version: 2` |
| Same version again | the same command | `409 conflict`, `lastChange` "Luis … available true → false" |
| Price and description | `-d '{"version":2,"changes":{"price":"₡1,200","description":"Unsweetened black tea, 350 mL."}}'` | `200`, `price: 1200`, `version: 3`; the history has two entries with version 3 |
| Bad stock | `-d '{"version":3,"stockSeen":50,"changes":{"stock":"1.5"}}'` | `422 invalid`, `errors.stock: "stock_format"`; nothing changed |
| Stock taken by an order | Place an order with 2 S1 on `/` (S1 has 3 left), then `-d '{"version":1,"stockSeen":3,"changes":{"stock":"10"}}'` to `/api/staff/menu/S1` | `409 stock_changed`, `ordered: 2`, `left: 1`. Sending again with `"stockSeen":1` saves 10. |
| Past end date | `-d '{"version":1,"changes":{"endDate":"2026-11-28"}}'` to `/api/staff/menu/D3` | `422`, `errors.endDate: "end_date_past"` |
| Taken name | `curl -s -b jar -H "$O" -H "$J" -d '{"fields":{"name":"chícken casado ","description":"x","ingredients":"rice","price":"1","tags":[],"containsNuts":false,"stock":"1"}}' localhost:3000/api/staff/menu` | `422`, `errors.name: "name_taken"` |
| Add Gallo pinto | the request in the contract | `201`, `code: "N13"`, `available: true`, `version: 1`; its history is one `added` entry |
| The customer menu | `curl -s localhost:3000/api/menu` | D2 sold out at ₡1,200, Gallo pinto on sale, no `version` field |
| Placed orders | `curl -s -b jar localhost:3000/api/staff/orders/1` | the order from the stock check still shows its own names, prices and total |
| Add a photo | `P=$(printf '\xff\xd8\xff\xe0 a tiny signed JPEG' \| base64)`, then `-d "{\"version\":1,\"changes\":{\"photo\":\"$P\"}}"` to `/api/staff/menu/M1` | `200`, `photo: "/photos/1"`, `version: 2`; the history has one `photo` entry from `null` to `"/photos/1"` |
| Photo too big | `(printf '{"version":2,"changes":{"photo":"'; (printf '\xff\xd8\xff'; head -c 1048574 /dev/zero) \| base64 \| tr -d '\n'; printf '"}}') > big.json`, then `--data-binary @big.json` to `/api/staff/menu/M1` (1,048,577 bytes) | `422`, `errors.photo: "photo_invalid"`; `version` stays 2 and `/photos/1` still answers |
| The photo on the menu | `curl -s localhost:3000/api/menu`, then `curl -si localhost:3000/photos/1` with no cookie | M1 has `photo: "/photos/1"`, every other dish `photo: null`; the photo answers `200`, `Content-Type: image/jpeg`, `Cache-Control: public, max-age=31536000, immutable` and `X-Content-Type-Options: nosniff`, with the bytes sent |

## 3. Two people on one dish (the browser)

Start again from a fresh `DATA_DIR` and setup, so the seed menu is back. Open
`http://localhost:3000/staff/menu` in two browser profiles. With no sign-in it goes to the
board's sign-in screen, and after signing in comes back to the menu. Sign in as Luis in one and
Elena in the other.

- Both lists show every dish in name order, with "Last update" moving. The board has a Menu link and the menu admin page a Board link.
- Elena marks the Fish casado back in stock: Luis's list shows it on sale within 5 s.
- Both open the Fish casado edit form. Elena sets the stock to 0 and saves. Luis changes the price to 5200 and saves: "Elena changed this dish at {time}: stock 20 → 0", the current values, and 5200 still in his price field. He saves again and it is saved.
- Both press Mark sold out on the Iced tea at once: one saves, and the other sees "{Name} already marked it sold out at {time}".
- Luis opens the Beef empanada stock field. Place an order for 1 from `/` in a third window. Luis saves 10: "1 were ordered since you opened this. {n} left now." and the field shows {n}.
- Edit the Garden salad and clear "vegetarian" ("Remove vegan as well?"). Clear "Contains nuts" on the Horchata ("Remove Contains nuts from Horchata?", then Keep warning sends nothing), and press Save with nothing changed: nothing is sent and the history doesn't grow.
- Type `<b>Hot</b>` in a description and save: the menu at `/` shows the characters, not bold text.
- Stop the server: "Updates stopped. Last update {time}" within 5 s, the list kept. Start it again: the warning clears on the next poll.
- Luis opens the Chicken casado edit form and picks a phone photo (Add photo): "Preparing photo…" with Save off, then the photo and "Not saved yet. Press Save to keep this photo change.". He saves, then refreshes `/` in Elena's profile: the card shows the photo, upright, and the other cards look as before. Replace photo and Remove photo each save once; Undo photo change and Cancel send nothing. A GIF or a file over 1 MB shows "Use a JPEG, PNG or WebP photo under 1 MB." and keeps the old photo. The history shows "Photo added", "Photo replaced" and "Photo removed".
- Run `npm run remove-staff -- elena` (002): Elena's next poll goes to the sign-in screen with "Your sign-in ended. Sign in again.", and the Fish casado history still says "Elena".

**Keyboard pass (recorded for the done gate):** do all of the above with Tab, Shift+Tab, Enter,
Space, the arrow keys (radio buttons and the date field) and Escape only, at 1280 and 390 px.
Check that focus is always visible, goes to the first refused field after a refusal, and comes
back to the row's Edit button when a panel closes. Write the date and result in the story status.

## 4. Automated browser checks

```sh
npm run test:browser
```

Expected: every menu admin Screen State at 1280 and 390 px, with the demo set and the long-text
set, passes 005's `checkState`, and the live-region texts are checked. The List state at both
widths is compared with its reference image (005 FR-D6-08). With the demo set a screenshot of every
state goes to `test/browser/screenshots/menu-admin/` for Ian's review against the 005 checklist.

## 5. Railway

1. Deploy. The deploy runs `npm run setup`, which applies migration step 3 to the volume's file once. The existing orders and the menu stay.
2. Sign in on `https://<app>.up.railway.app/staff`, open Menu, and change a price. Load `/` in another browser: the new price shows.
3. Optional speed evidence: `BASE_URL=https://<app>.up.railway.app LUIS_PASSWORD=… ELENA_PASSWORD=… node --test test/sc-menu-admin-load.test.js`. It adds test dishes up to 100, so run it against a test deploy, not the demo one.
