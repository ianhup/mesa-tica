# Quickstart: Staff Order Management

These steps show the feature working end to end, on top of
[001's quickstart](../001-customer-ordering/quickstart.md). The routes and answers are in
[contracts/staff-api.md](contracts/staff-api.md), the commands in
[contracts/staff-commands.md](contracts/staff-commands.md), and the tables in
[data-model.md](data-model.md).

## Prerequisites

The same as 001: Node 24, plus `npm install` and `npx playwright install chromium` for the browser
checks only.

## 1. Setup and the offline test suite

```sh
LUIS_PASSWORD=luis-demo-pass ELENA_PASSWORD=elena-demo-pass npm run setup   # "luis created." "elena created."
LUIS_PASSWORD=other ELENA_PASSWORD=other npm run setup                       # prints nothing for staff: no password changed
npm test
```

Expected: every test passes, each named after its ID (`FR-B3-08 …`, `SC-004 …`). This includes
SC-004 (100 pairs of changes on the same version), SC-007 (refusal timing), SC-009 (the address
limit) and SC-001 and SC-002 locally.

## 2. Sign in and the board with curl

```sh
TEST_NOW=2026-11-30T17:00:00Z npm start     # Monday 11:00 in Costa Rica
```

Place #1 (M1, S2, 2 × D2) as in 001's quickstart. Then, with `O='Origin: http://localhost:3000'`:

| Check | Command | Expected |
|---|---|---|
| No sign-in | `curl -s localhost:3000/api/staff/orders` | `401 {"reason":"signed_out"}`, no orders |
| Wrong password | `curl -s -H "$O" -H 'content-type: application/json' -d '{"username":"luis","password":"x"}' localhost:3000/api/staff/sign-in` | `401 wrong_sign_in` |
| Unknown user | the same with `"username":"nobody"` | the same `401 wrong_sign_in` |
| From another site | the right password with `-H 'Origin: https://evil.example'` | `403 cross_site`, no cookie |
| Sign in | the right password, `-c jar` | `200 {"displayName":"Luis"}`. `curl -i` shows `HttpOnly; SameSite=Strict; Max-Age=28800` and `Path=/api/staff` |
| Board | `curl -s -b jar localhost:3000/api/staff/orders` | #1 with `status: "Received"`, `version: 1`, 3 lines with no prices, `total: 7900`, `openProblems: 0` |
| Start preparing | `curl -s -b jar -H "$O" -H 'content-type: application/json' -d '{"version":1,"to":"Preparing"}' localhost:3000/api/staff/orders/1/status` | `200`, `version: 2`, history "Received → Preparing, Luis" |
| Same version again | the same command | `409 conflict`, with the order at version 2 and its history |
| Skip | `{"version":2,"to":"Collected"}` | `422 not_allowed`, `next: "Ready"` |
| Cancel, no reason | `{"version":2,"to":"Cancelled","reason":"   "}` | `422 reason_required` |
| Sign out | `curl -s -b jar -c jar -H "$O" -X POST localhost:3000/api/staff/sign-out`, then the board | `204`, then `401` |

## 3. Two people on one order (the browser)

Open `http://localhost:3000/staff` in two browser profiles, sign in as Luis in one and Elena in
the other, and place two orders from `/`.

- Both boards show the new orders in Received, oldest first, within 5 s, and "Last update" moves.
- Both open #1. Elena presses Mark ready. Luis presses Mark ready on the same version: "Elena changed this order to Ready at {time}", the current history, and Mark collected offered. Nothing was resent.
- Luis types a cancel reason, and Elena cancels first: Luis's reason is still in the field, and no move is offered.
- Mark collected asks "Mark #2 collected?". Go back sends nothing.
- Stop the server: "Updates stopped. Last update {time}" within 5 s, with the last board kept. Start it again: the warning clears on the next poll.
- Add a problem note row in the DB for #2 (or through 003 once it exists): the badge shows 1 within 5 s. Mark it handled in both windows at once: one saves, and the other sees "{Name} already handled this at {time}".

**Keyboard pass (recorded for the done gate):** do all of the above with Tab, Shift+Tab, Enter,
Space and Escape only, at 1280 and 390 px. Check that focus is always visible and never stuck,
and write the date and result in the story status.

## 4. Taking an employee off the staff

With Elena signed in on her board:

```sh
npm run remove-staff -- elena     # "elena is off the staff."
npm run remove-staff -- elena     # "elena was already off the staff.", exit 1
npm run remove-staff -- nobody    # "No staff member nobody.", exit 1
```

Expected: within 2 s, Elena's board shows "Your sign-in ended. Sign in again.". Signing in as
`elena` with her right password shows "Wrong username or password". Luis opens #1 and the history
still says "Elena".

## 5. Automated browser checks

```sh
npm run test:browser
```

Expected: every staff Screen State at 1280 and 390 px, with the demo set and the long-text set,
passes 005's `checkState`, and the live-region texts are checked. Board, Ready and Cancelled match
their reference images. With the demo set a screenshot of each state goes to
`test/browser/screenshots/staff/` for Ian's review against the 005 checklist.

## 6. Railway

1. In the service's variables, set `LUIS_PASSWORD` and `ELENA_PASSWORD`, then deploy. The deploy log shows "luis created." and "elena created." and no password.
2. `curl -si -H 'Origin: https://<app>.up.railway.app' -H 'content-type: application/json' -d '{"username":"luis","password":"…"}' https://<app>.up.railway.app/api/staff/sign-in`: the cookie has `Secure`.
3. Address check (research R3): send 10 wrong sign-ins, each with a different fake `-H 'X-Real-IP: 192.0.2.{i}'` and a different fake `-H 'X-Forwarded-For: 198.51.100.{i}'`, then one more with another fake of each. The 11th must give `429`. If it gives `401`, Railway lets the client's `X-Real-IP` through, and R3 has to change before the hand-in. Your own address stays blocked for 15 minutes afterwards.
4. Remove an employee: `railway ssh`, then `npm run remove-staff -- <username>` in the service.
5. Optional speed evidence: `BASE_URL=https://<app>.up.railway.app LUIS_PASSWORD=… ELENA_PASSWORD=… node --test test/sc-staff-load.test.js`.
