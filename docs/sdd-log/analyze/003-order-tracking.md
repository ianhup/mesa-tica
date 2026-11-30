# Specification Analysis Report: 003-order-tracking

I read the spec, plan, tasks, data-model, contract, research and quickstart for 003, plus the constitution (v1.3.0) and the parts of 001, 002, 004 and 005 that 003 depends on. I changed no files. There is no `.specify/extensions.yml`, so no hooks ran.

Overall, 003 is in good shape. Every requirement has a task, the tests come before the code, and nothing breaks a constitution rule outright. The problems are in the details: two would break 005's tests once they're written, one stale-warning rule is stricter than the spec, and one may leak tokens into Railway's logs.

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| C1 | Constitution (III) risk | HIGH | constitution.md:68-71, spec FR-C1-13, tasks T170, quickstart §6.2 | The token sits in the URL path (`/track/{token}`). I believe Railway's HTTP request logs record the full path, but I couldn't check that from here. If they do, tokens end up in the platform's logs even though the app only logs `/api/track/:token`. T170 checks only the app's own output. | In T170, look at Railway's HTTP logs too. If they show paths, take it to the constitution, because the constitution itself fixes the token in the path. |
| I1 | Inconsistency (cross-feature) | HIGH | tasks T127 "after the staff rows"; 004 T179 "after the tracking rows"; 005 data-model:87, 005 spec tables, 005 T259 | 003 and 004 build `STATES` in the order menu → staff → tracking → menu admin. 005 says menu 18 → tracking 16 → staff 21 → menu admin 23, and T259 checks "the same 78 rows … in the same order". 005's test will fail. | Pick one order. The easy fix is in 005: change its spec, data-model and T259 to menu, staff, tracking, menu admin. The alternative is to edit T127, T179 and 002's T077. |
| I2 | Inconsistency | MEDIUM | tasks T127, T152, T134 checkpoint vs spec Screen States:239, 005 spec | The state is named "Ready tapped" in tasks but "Ready, tapped" in both specs. 004 keeps its commas ("Sold out, marked"), and 005 T259 compares the names exactly. | Use "Ready, tapped" in T127 and T152. |
| I3 | Inconsistency | MEDIUM | research R5, tasks T144, contract §"How the page uses" vs spec FR-C2-04, FR-C2-09 | The plan marks the page stale whenever `Date.now() - lastOkAt > 5000`, all the time. Checks start 2 s after the last one ends, so any check slower than about 3 s shows "Updates unavailable" even though it works. The spec counts only checks over 5 s as failed, and applies the age rule only when the page comes back from the background. | Apply the age rule only when the page returns to view, or when a check has been running for more than 5 s. Otherwise, change FR-C2-04 and FR-C2-05 to match. |
| I4 | Inconsistency / drift | MEDIUM | tasks T129, T147, T149, T150; spec Edge Cases:138; 005 FR-D4-02 | The steps indicator (Received → Collected) is never mentioned in 003's spec; it comes from 005. 003's edge case says the page shows "only the current status, not the steps in between". But T147 shows all four steps done on Collected, while T141 says a Preparing → Collected skip "shows Collected only". | Reword the edge case to "no step-by-step replay". In 003's Screen States, point to 005 FR-D4 for the steps. |
| I5 | Inconsistency (cross-feature) | MEDIUM | spec Baseline Changes:260 vs 002 FR-B1-11 | The reason given for the note window says it matches the staff board's today-only Collected filter. But 002 filters by the day the order was *placed*, and 003's window uses the day it was *collected*. An order placed yesterday and collected today can take a note but isn't under Collected. Staff still see the note in the problems list. | Fix the reason (point to the problems list, FR-B4-04) or line the two rules up. |
| I6 | Task ordering | MEDIUM | tasks T137 "Makes T132 and T133 pass" | T132 also checks that `GET /track/<token>` returns HTML, that every path serves the same bytes, and that `track.html`, `tracking.css` and `tracking-page.js` have no `http(s)://`. Those files only appear in T138 and T139. | Change the line to "Makes T132 pass with T138 and T139". |
| I7 | Inconsistency | MEDIUM | plan Test Plan:147, quickstart §5 vs tasks Notes:273, 005 T247 | The plan and quickstart say the tracking states run "with the demo set and the long-text set". Tasks say demo only, and 005 adds the long-text pass. 001's and 002's plans have the same mismatch. | Change the plan and quickstart to say "demo set; 005 adds the long-text set". |
| U1 | Underspecification | MEDIUM | tasks T126 default cart, T151 and T157 (100 Ready orders each), T133/T158 | Each order lowers stock (constitution). The default cart takes 2 × D2 and 1 × S2, and demo stock is D2 50 and S2 25, so only about 25 orders fit. T132 raises stock for its 1,000 orders; T151 and T157 don't, so the SC-007 tests fail for the wrong reason. | Raise stock in the temp DB in T151 and T157, or give `placeTracked` a one-item cart for bulk tests. |
| I8 | Inconsistency | LOW | contract "The token rule":21 vs `/note` check order:104-111 | The contract says every route answers 404 for a bad token, but the note route runs its 400 and 422 text checks before the token check. Nothing leaks, because every bad token gets the same answer, but the wording contradicts itself. T157's "same 404 as T132" only holds with valid text. | Add "after the body checks, for `/note`" to the token rule. |
| I9 | Inconsistency | LOW | spec FR-C1-10 vs contract keys | FR-C1-10 lists everything the page may receive, but leaves out `checked`, `canConfirm` and `noteOpen`, which the contract sends. | Add "last checked time and whether 'I got it' and the note are open" to FR-C1-10. |
| U2 | Underspecification | LOW | tasks T136 "`checked` as `time(now)`" | 002's `src/time.js` has `todayIn`, `midnightIn` and `timeLabel`. There is no `time()` helper. | Name the helper that builds a `Time`, or add it in T142. |
| U3 | Underspecification | LOW | tasks T132 FR-C1-05 "28 Nov 20:55 after 48 h" | This only works if the server starts on 26 Nov. T132 doesn't give a start date, and the quickstart uses 30 Nov. | Give `startServer`'s `now` in T132. |
| U4 | Underspecification | LOW | tasks T140 "moves on by one second after `clock.advance(1000)`" | The test clock is TEST_NOW plus real elapsed time (001 R1), so the label can jump 2 s across a second boundary. The test will sometimes fail. | Assert "at least 1 s", or compare `checked.at`. |
| U5 | Underspecification | LOW | tasks T132 SC-005 | Checking 22 characters and uniqueness across 1,000 tokens doesn't prove 128 random bits. | Also check that token creation uses `randomBytes(16)`, or say the code review covers it. |
| I10 | Terminology | LOW | data-model:32 `collectionInstructions` vs `pickupInstructions` / "pickup instructions" | The same thing has two names. The data-model maps them, so this is minor. | Optional: one note in the contract. |
| I11 | Style | LOW | spec:175-176, 187-189, 216 | Requirement IDs are out of order: FR-C1-15 comes before -14, FR-C2-09 and -10 before -08, and FR-C5-11 before -06. | Reorder them; keep the IDs. |
| E1 | Coverage (derived field) | LOW | data-model:48 `note.seen`; tasks T136 | Every other derived value is cited by its data-model name in its task. `note.seen = (ProblemNote.handled = 1)` isn't. | Cite it in T136. |

### Coverage Summary

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| FR-C1-01 … -15 | Yes | T132, T134, T135–T139 | -09 and -10 also in T147; -13 in T151 and T157 |
| FR-C2-01, -04 … -09 | Yes | T141, T144, T145 | browser tests |
| FR-C2-02, -03 | Yes | T140, T141, T142–T144 | |
| FR-C2-10 | Yes | T152, T159, T156, T164 | |
| FR-C3-01 | Yes | T147, T149 | |
| FR-C3-02 … -06 | Yes | T146, T147, T148–T150 | -05 also in T157 and T159 |
| FR-C4-01 … -06 | Yes | T151, T152, T153–T156 | |
| FR-C5-01 … -11 | Yes | T157, T159, T161–T165 | |
| FR-AX-01 … -03 | Yes | T141, T147, T152, T159, T168 | |
| SC-001 | Yes | T133 | API pollers; the page half is in T141 |
| SC-002, SC-006 | Yes | T141 | 20 cut-and-restore rounds |
| SC-003 | Yes | T130, T168 | written procedure, "not measured" (allowed by constitution I) |
| SC-004, SC-005 | Yes | T132 | see U5 |
| SC-007 | Yes | T151, T157 | see U1 |
| SC-008 | Yes | T158 | |

### Constrained-Field Coverage

| Field | Canonical Location | Implementing Tasks | Notes |
|---|---|---|---|
| `Order.customerConfirmedAt` | data-model "What tracking writes" | T153, T154 | Matches: set once, only while Ready and empty; status and version untouched |
| `ProblemNote.text` | data-model "What tracking writes"; 002 `CHECK length(trim(text)) BETWEEN 1 AND 200` | T161, T162 | Matches. JavaScript's length check is stricter than SQLite's, so the CHECK stays a backstop |
| `ProblemNote.orderNumber` (UNIQUE) | data-model; 002 | T161 | Matches |
| `ProblemNote.sentAt`, `.handled` (default 0) | data-model | T161 | Matches |
| `statusTime`, `canConfirm`, `noteOpen`, `pickupInstructions`, `contact` | data-model "Derived" | T136, T154, T162, T148 | Matches; `canSendNote`'s rule in T162 equals the data-model's |
| `note.seen` | data-model "Derived" | T136 (not cited) | E1 |

**Constitution alignment:** No confirmed breach of a MUST rule. All five Constitution Check gates hold. C1 is a privacy risk to verify before deploy, not a breach found in the artifacts.

**Tasks with no 003 requirement:** T125–T131 (setup and foundations), T160 (demo data), T166–T171 (done gate). The only real gap is the steps indicator in T129, T147, T149 and T150, which comes from 005 FR-D4-02 rather than any 003 requirement (I4).

**Metrics:**
- **Total requirements:** 59 (51 FR + 8 SC)
- **Total tasks:** 47 (T125–T171; no ID clashes with 001, 002, 004 or 005)
- **Coverage:** 100%
- **Ambiguity count:** 0. No placeholders or vague adjectives; I3 is the closest.
- **Duplication count:** 0
- **Critical issues:** 0

## Next Actions

There are no CRITICAL issues, so `/speckit-implement` can go ahead. Before it does:
1. **I1 and I2:** settle the state-registry order and spelling, either in 005's artifacts or in T127, T179 and T077. Otherwise 005's T259 will fail on work that's already done.
2. **I3:** decide the stale rule. Either edit R5 and T144, or run `/speckit-clarify` on FR-C2-04 and FR-C2-09.
3. **U1:** add a stock raise to T151 and T157.
4. **C1:** add a check of Railway's HTTP logs to T170 before the first deploy.
5. The rest are one-line edits to tasks.md, the plan or the spec.

Would you like me to suggest concrete edits for the top 5 issues (I1, I2, I3, U1, C1)? I won't apply anything without your approval.
