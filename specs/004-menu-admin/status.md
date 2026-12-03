# Story Status: Menu Admin

## Railway (T227 and T297)

2026-12-02, 13:37 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `9a38a8e5` (commit `42ed05d`, branch `14-iteration-2-fixes`). Quickstart section 5 and T297, with Playwright: one browser signed in as luis on `/staff/menu`, and a second browser with no sign-in on `/`. Both steps used Iced tea (D2).

| Step | Result |
|---|---|
| Migration step 3 ran once, with the orders and the menu kept (T227) | Not shown on this service. Its database was made by the first deploy with code, `b001b523` at 00:51, which was already `42ed05d`. So steps 1 to 4 ran together on a new file, with no orders or changes to keep. The redeploy at 13:16 ran setup on the same file again and kept the 12 dishes as they were. The step itself is covered by the local test "migration step 3 keeps a step-2 file's orders and dishes". |
| Migration step 4 ran once, with the orders, the menu and every `DishChange` row kept (T297) | Not shown, for the same reason. The local test is "migration step 4 keeps a step-3 file's orders, dishes and DishChange rows with their ids". |
| A price change shows on `/` in another browser (T227) | Pass. The price went from 1000 to 1100 in the edit form. The second browser loaded `/` and showed ₡1,100 on Iced tea. Then the price went back to 1000, and the second browser showed ₡1,000. |
| A photo added in menu admin shows on `/` in another browser after a refresh, from the Railway address only (T297) | Pass. An 800 × 600 JPEG drawn on a canvas was added in the edit form and saved. The second browser loaded `/`. Iced tea showed it from `https://mesa-tica-production.up.railway.app/photos/1`, with alt "Iced tea", `image/jpeg` and `Cache-Control: public, max-age=31536000, immutable`. The other 11 cards showed the placeholder. Every request of both browsers went to the Railway address and nowhere else, and the CSP has `img-src 'self' blob:`. Then the photo was removed: the card shows the placeholder again, and `/photos/1` answers `404`. |
| Speed (optional) | Not run. `sc-menu-admin-load` adds test dishes up to 100, and the quickstart says to run it on a test deploy, not the demo one. |

What the check left on the live site: Iced tea is back to ₡1,000, 50 left and no photo, at version 6. Its History shows five changes by Luis at 13:37: photo added, price 1000 to 1100, price 1100 to 1000, photo removed, and stock 42 to 50 after the test orders were cancelled (001 FR-A5-09).

**Left for Ian.** Decide if the two local migration tests are enough for the migration rows. After your next redeploy you can add one more line here: Iced tea's History still shows its five changes, and new orders go on from #9, not from #1, so setup kept the orders, the menu and the `DishChange` rows on the existing file.
