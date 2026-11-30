## Specification Analysis Report: `specs/002-staff-orders`

I checked the spec, plan and tasks against each other and against constitution v1.3.0. I also checked the parts that touch 001, 003, 004 and 005 (shared tables, routes, demo set, Screen States registry, task numbering). I changed no files, and no extension hooks are registered.

Most of it fits together. All 58 functional requirements and 9 success criteria have tasks, task IDs continue cleanly (T065–T124, then 003 starts at T125), `user_version` 1 → 2 → 3 matches across features, and the 21 Screen States match 005's registry name for name. The problems are below.

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| D1 | Constitution (V) | CRITICAL | spec.md:236-258; FR-B1-15 (spec.md:175) | Principle V requires an **error** state. `/staff` has none for a failed write: the server can't be reached during sign-in, or a status move or Mark handled times out or gets a 5xx. Stale only covers failed polls, and "Change refused" only covers 422s. The other features all have one ("Menu error", "Not sent", "List error"). A 400 `bad_request` on sign-in also has no page text. | Add a state such as "Not saved. Check the connection." (move or note kept, nothing resent, per FR-B3-10), plus its FR and a browser task. Then add the state to 005's staff table and to `states.js` (T077 goes from 21 to 22 states, T079 from 42 to 44 checks). |
| D2 | Constitution (requirement IDs) | CRITICAL | spec.md:228-232, 289-297; tasks.md:193 (T124) | Two problems. First, `FR-AX-01..03` and `SC-001..009` reuse the same IDs as 001, 003 and 004, so they aren't "their own ID". Second, the FR-AX group doesn't point to a story and isn't marked new. T124 greps test names for each ID, so it passes on 001's or 003's tests even if 002 has none. The same problem exists in every feature. | Make the IDs unique, for example `FR-BX-01..03` and `SC-B-001..009` (or a prefix per feature), and tag the FR-AX group "(new, constitution II)". The fix is mechanical, but it touches the spec, plan, tasks and test names. |
| H1 | Inconsistency (task data) | HIGH | tasks.md:92 (T092), :74 (T081), :100 (T091), :126 (T101); 005 contracts/browser-checks.md:14 | The browser server is frozen at `MOMENT` = 11:30 Costa Rica time, and `demoSet` places its orders at that time. T092 expects "Placed 11:02" and history at 11:10, which can't happen. T092 (phase B2) also needs a Cancelled order and history rows, but those only exist once T101 runs in B3. So the B2 checkpoint can't pass as written. | In T092, either write the 11:02 and 11:10 rows straight into the temp DB, as FR-B2-05's check already does, or expect 11:30 labels. For FR-B2-04, write the cancel row in the temp DB rather than relying on T101. In T081 and T091, say "an order like demo #1", not "the demo #1". |
| H2 | Coverage (cross-feature) | HIGH | plan.md:158; tasks.md:149 (T108); 003 tasks.md:172 (T171) | 002 tests only the stored side of FR-B4-09. It says "003's tests check the tracking page text under the same ID", but none of 003's tasks mention FR-B4-09 (T171 lists only FR-C IDs). The customer-facing half is tested only as FR-C5-07/-08. | Add FR-B4-09 to the names of 003's "seen" tests (c5-note, T157), or change 002 to say FR-C5-07 covers that half. |
| H3 | Constitution (II) | HIGH | tasks.md:190 (T121); constitution:54-55, 155-156 | None of the five task lists schedules the VoiceOver pass for `/staff`. The constitution puts it "before the hand-in", not in this feature's merge gate, so it doesn't block 002. But no task covers it anywhere. | Add one hand-in task, probably in 005's Polish phase, with a VoiceOver pass for each of the five pages (including `/staff`), recorded in each feature's `status.md`. |
| M1 | Data model | MEDIUM | data-model.md:17; tasks.md:42 (T068) | `CHECK (username GLOB '[a-z]*')` only checks the first character. `lUIS`, `luis 2` and `l!` all pass, so the "lower case" rule isn't enforced. T068 tests only `Luis` and `1abc`, which the weak rule happens to catch. | Use `CHECK (username <> '' AND username NOT GLOB '*[^a-z]*')`, and add `lUIS` to T068. |
| M2 | Underspecification | MEDIUM | spec.md:236-258; tasks.md:134 (T106) | There is no busy state for moves, Mark handled or sign-in. If Luis double-presses Start preparing, both requests carry version 1. The second gets a 409, and the page then shows "Luis changed this order to Preparing" about his own press. 004 has a "Saving" state. | Disable the move buttons while a request is in flight, add a "Saving…" state, and test that a double press sends one request. |
| M3 | Inconsistency (cross-feature) | MEDIUM | 002 FR-B1-11 (spec.md:170); 003 spec.md:260 | Take an order placed yesterday and collected today. 003 lets the customer send a note on it and says this is "so staff can still find the order" on the today-only Collected filter. But 002's filter goes by the day the order was placed, so the order is in neither Collected nor All. The problems list's Open order is the only way to reach it. | Either filter Collected and Cancelled by the day of the last status change, or fix 003's reasoning to point to the problems list. Add a test for the case either way. |
| M4 | Inconsistency (plan vs tasks) | MEDIUM | plan.md:161; tasks.md:284 | The plan's browser row says the staff states run "with the demo set and the long-text set". The tasks say demo set only, and 005's T248 adds the long-text pass later. | Change the plan row to "demo set (the long-text pass is added by 005 T248)". |
| M5 | Task ordering | MEDIUM | tasks.md:126 (T101), :133 (T105) | T101 is in B3's test section, and it makes `demoSet` call `POST …/status` before T105 adds that route. `beforeAll` then fails, so all 42 staff state checks go red, including the 11 B1 and B2 states that already passed, not only the B3 ones. | Move T101 after T105, or add a note that the earlier states go red with it until T105 lands. |
| L1 | Naming drift | LOW | contracts/staff-api.md:24, 97, 129; research.md:10, 94; plan.md:30 vs tasks.md:40, 84 | The method signatures don't agree. The contract has `signIn(username, password)`, `changeStatus(…, reason)` and `markHandled(noteId)`, while the plan adds `address` and `employee`. The plan has `signIn(baseUrl, user)`, while T066 has `signIn(server, user, {address})`. R1 has the controller check `endsAt`, while the plan and T088 do it in the router. | Make the contract and R1 match the plan and T088. |
| L2 | Test gap | LOW | data-model.md:52-53; tasks.md:43 (T069) | No schema test covers the rule that `StatusChange.fromStatus` and `toStatus` must be one of the 5 statuses. | Add a test to T069 that an unknown status value is refused. |
| L3 | Partial coverage under ID | LOW | FR-B2-05, FR-B4-05; tasks.md:101, 150 | The "I got it" tap showing on an open order is tested only under FR-B4-01. FR-B4-05 (notes on the open order) is tested only at the API, with no browser check. | Name FR-B2-05 in T109's panel check, and add a browser check for the notes in the panel. |
| L4 | Edge cases with no test | LOW | spec.md:143, 149, 150 | Three edge cases have no explicit test: two cancels at the same moment, staff already signed in carrying on during an address block, and two tabs signed in as Luis. | Add them to T098 and T080. They are a few lines each. |
| L5 | Duplication (cross-feature) | LOW | FR-B4-02 vs 003 FR-C4-03; FR-B1-21 vs 004 FR-M1-10; FR-B4-09 vs 003 FR-C5-07/-08 | These are the same or nearly the same sentences in two specs. That's fine if it's intended, but who owns which test is only implied. | Note the owner in each spec's Assumptions. |
| L6 | Style | LOW | spec.md:170-180 | FR-B1-18 sits between -11 and -12, and -19 to -21 come after -17. | Leave the IDs alone, since tests cite them, but you could reorder the lines. |
| L7 | Dependencies | LOW | tasks.md:202 | The Phase 2 order says "T073 → T075", but T075 also needs `hashPassword` from T074. | Write "T073 + T074 → T075". |

### Coverage Summary

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| FR-B1-01..07 | Yes | T080, T083, T085, T087, T088 (T066 `assertStaffOnly`) | -05 timing covered through SC-007 |
| FR-B1-08..18 | Yes | T081, T083, T084, T086, T087, T089, T090 | |
| FR-B1-19..21 | Yes | T066, T068, T080, T085, T087, T088, T123 | -19 also checked on Railway (T123) |
| FR-B2-01..04 | Yes | T091, T092, T093–T097 | T092 data broken (H1) |
| FR-B2-05 | Yes | T092, T096 | "I got it" part only under FR-B4-01 (L3) |
| FR-B2-06..07 | Yes | T081, T084 | |
| FR-B3-01..13 | Yes | T098, T100, T102–T107 | |
| FR-B4-01..08 | Yes | T108, T109, T111–T115 | -05 tested at the API only (L3) |
| FR-B4-09 | Partial | T108 | Tracking-page half not tested under this ID (H2) |
| FR-B5-01..05 | Yes | T085, T093, T116–T118 | |
| FR-AX-01..03 | Yes | T083, T092, T100, T109, T121 | IDs shared with other features (D2) |
| SC-001, SC-002 | Yes | T082, T099 | |
| SC-003..006 | Yes | T080, T091, T098, T108, T116 | |
| SC-007..009 | Yes | T080, T083, T123 | |

### Constrained-Field Coverage

| Field | Canonical Location | Implementing Tasks | Notes |
|---|---|---|---|
| `Employee.username/displayName/passwordHash/onStaff` | data-model.md:13-22 | T073, T075, T085, T117 | Hash shape in T074/T068 matches (22 + 86 chars). `username` CHECK is weak (M1). |
| `Session.id/employeeId/startedAt/endsAt` | data-model.md:24-34 | T073, T085 | `randomBytes(32)` and +8 h match |
| `RefusedSignIn.address/at` | data-model.md:36-44 | T073, T085 | 30-minute cleanup matches |
| `StatusChange.*` (7 fields) | data-model.md:46-56 | T073, T103 | Status-value rule has no test (L2) |
| `ProblemNote.*` (7 fields + table CHECK) | data-model.md:58-72 | T073, T111 (003 T161) | Matches |
| `Order.status/version/cancellationReason` | data-model.md:74-84 | T103 | `WHERE version = ?` matches |

Every field is cited by `Entity.field` in at least one implementing task, and no task states a constraint that contradicts the data model.

**Constitution issues:** D1 (V, error state), D2 (requirement IDs), H3 (II, VoiceOver, not a 002 merge blocker).

**Unmapped tasks:** none. T065, T072 and T076–T079 are setup and harness work.

### Metrics
- Total requirements: 67 (58 FR + 9 SC)
- Total tasks: 60 (T065–T124)
- Coverage: 100% have at least one task (FR-B4-09 only partly)
- Ambiguity count: 0
- Duplication count: 1 (L5, across features)
- Critical issues: 2

### Next Actions
- **Fix D1 and D2 before `/speckit-implement`.**
  - D1: run `/speckit-specify` or `/speckit-clarify` on 002 to add the failed-write state and its FR. Then update 005's staff table and T077/T079.
  - D2: decide the ID scheme once for all five features. It's a project-wide rename, so I'd do it in its own commit.
- **Fix H1 before B2 starts:** edit T092 (and the wording in T081 and T091) in `tasks.md` by hand.
- **H2 and H3** are one-line task additions, in 003 (T157 test names) and 005 (Polish phase).
- The MEDIUM and LOW items can be done alongside the work. M1 and M2 cost a few lines each and avoid real bugs.

Would you like me to suggest concrete edits for the top 5 issues (D1, D2, H1, H2, H3)? I won't apply anything without your go-ahead.
