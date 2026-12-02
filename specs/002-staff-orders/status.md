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
