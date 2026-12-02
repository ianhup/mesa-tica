# Story Status: Staff Orders

## Railway (T123)

2026-12-02, 13:34 to 13:39 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `9a38a8e5` (commit `42ed05d`, branch `14-iteration-2-fixes`), started at 13:16 after the staff passwords were set. Quickstart section 6, with curl.

| Step | Result |
|---|---|
| 1. The deploy log | Pass. It shows "luis created." and "elena created.", and no password. The deploy before it (`b001b523`, 00:51) shows "luis not created: set LUIS_PASSWORD." and the same for elena. |
| 2. The sign-in cookie | Pass. `POST /api/staff/sign-in` as luis with the site's `Origin` gave `200`. The cookie is `mesa_staff=…; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=28800; Secure`. |
| 3. The address check (research R3) | **Fail.** 10 wrong sign-ins with `X-Forwarded-For: 1.2.3.4` each gave `401`. The 11th, with `X-Forwarded-For: 5.6.7.8`, gave `401`, not `429`. A correct sign-in right after gave `200`, so nobody is blocked. |
| 4. Remove an employee | Not done. It needs `railway ssh` in the service, and it would take a demo account off the staff. |
| 5. Speed (optional) | Not run. `sc-staff-load` places orders and wants a test deploy with stock 999 (its first lines). |

T123 says that a `401` in step 3 means research R3 and T088's address rule have to change before the hand-in. Nothing was changed here. The order limit check the same afternoon (001 `status.md`, T315) points the same way: from one computer, with no header of ours, 7 orders in a row were accepted, although Railway's HTTP log shows the same source address for all of them. So on Railway the last `X-Forwarded-For` entry is not one fixed address per computer.

The 10 wrong sign-ins stay in `RefusedSignIn` until a refusal more than 30 minutes later deletes them (research R3).

**Left for Ian.** As T123 says, change research R3 and T088's address rule (the same choice as 001's T315), deploy, and run step 3 again. Run step 4 only on a test deploy.

## Railway again (T123), after the X-Real-IP fix

2026-12-02, 15:25 to 15:28 Costa Rica time, on https://mesa-tica-production.up.railway.app: deployment `5180544b` (commit `f7a0a97`, branch `14-iteration-2-fixes`), started at 15:22. The sign-in limit now reads `X-Real-IP` (research R3, T088). Step 3 with curl; step 2 from the browser's cookies (Playwright, Chromium).

| Step | Result |
|---|---|
| 1. The deploy log | Pass for "no password": the deploy log of `5180544b` (read at 15:28) has no password. It shows "setup done" and no "created" lines, because luis and elena already existed. The "created" lines passed on `9a38a8e5` (above). |
| 2. The sign-in cookie | Pass. Signed in as luis on `/staff` at 15:25: the cookie `mesa_staff` has `Secure`, `HttpOnly`, `SameSite=Strict` and `Path=/api/staff`. It was read from the browser, not with `curl -si`, so `Max-Age` was not seen. |
| 3. The address check (research R3) | **Pass.** 15:26:58 to 15:27:01: 10 wrong sign-ins as luis, each with a different fake `X-Real-IP` and a different fake `X-Forwarded-For`, each gave `401`. The 11th, with another fake of each, gave `429` with `{"reason":"too_many_tries"}`, and a 12th with no header of ours gave `429` too. |
| 4. Remove an employee | Not done. It needs `railway ssh` in the service, and it would take a demo account off the staff. |
| 5. Speed (optional) | Not run. Same reason as above. |

So Railway's edge sets `X-Real-IP` and the client's own value doesn't get through: the sign-in limit holds. This closes the first part of "Left for Ian" above. This computer can't sign in to the staff pages until 15:42 Costa Rica time (15 minutes after the 10th wrong sign-in).

**Left for Ian.** Step 4, only on a test deploy. T123 stays open until it is done.
