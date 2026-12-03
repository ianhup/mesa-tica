# Story Status: Order Tracking

## Railway (T170)

2026-12-02, 13:35 to 13:39 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `9a38a8e5` (commit `42ed05d`, branch `14-iteration-2-fixes`). Quickstart section 6, with Playwright and curl.

| Step | Result |
|---|---|
| 1. An order and its tracking link over HTTPS | Pass. Order #1 (one Iced tea) was placed on the live menu. The confirmation showed "Order #1", Received, and a link `https://mesa-tica-production.up.railway.app/track/` with a 22-character token. The link opened the tracking page with Received. `curl -si` on the link gave `200` with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, plus the CSP and `nosniff`. `/api/track/<token>` has the same two headers. An unknown token gets `404` on `/api/track/`, and so does `/api/track/1`, the order number alone. |
| 2. The logs | Pass for the app's own lines. For tracking they are `GET /track/* 200`, `GET /api/track/:token 200` and `GET /api/track/:token 404`. No token of the 8 test orders is in the deploy log. Railway's own HTTP log (`railway logs --http`) is not written by the app: it keeps the full path, `/track/<token>` and `/api/track/<token>`, and the source address of every request. |
| 3. Speed (optional) | Not run. `sc-tracking-load` places orders and wants a test deploy with stock 999 (its first lines). |

Order #1 was cancelled on the board afterwards, with the other test orders (001 `status.md`).
