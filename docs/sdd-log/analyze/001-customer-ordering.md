I ran the analysis in read-only mode and changed no files. There is no `.specify/extensions.yml`, so no hooks ran.

## Specification Analysis Report: 001-customer-ordering

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| D1 | Constitution | CRITICAL | constitution.md:31; plan.md:136-145; tasks.md T032, T039, T047 | Principle I says functional requirements "shall be checked by automated tests with `node --test`". Ten FRs are tested only by `playwright test`: FR-A2-08, FR-A3-06, -18, -19, -20, -25, -26 and FR-AX-01 to -03. The plan's Constitution Check marks I as "Pass" without mentioning this. Complexity Tracking approves the Playwright tool (Principle IV), not a second runner for checking FRs. Features 002 to 005 work the same way. | Best fix: Ian amends Principle I, for example "…with `node --test`, or `playwright test` for what needs a real browser". Alternative: pull pure view logic into DOM-free modules and test those with `node --test`. |
| D2 | Constitution | CRITICAL (one-line fix) | constitution.md:139-141; spec.md:146, 229-233 | Each requirement must point to a baseline story (A1 to C3) or be marked new. FR-AX-01 to -03 sit under "Accessibility on the menu page" with no story and no "new" mark, which also breaks spec.md:146 ("Every requirement names its story"). | Add the stories, for example "(A1–A3; A4 for search and tags)", or mark them new. |
| D3 | Constitution | HIGH | constitution.md:54-55; all five tasks.md | The VoiceOver pass "is done once per page before the hand-in", but no task in any of the five features schedules or records it. | Add one hand-in task, probably in 005 Polish, covering `/`, `/staff`, `/staff/menu` and `/track/{token}`. |
| D4 | Constitution / Ambiguity | HIGH | constitution.md:154; research.md:88 (R14); tasks.md T022, T062 | The done gate needs "every requirement ID has at least one passing test". SC-002 gets a procedure but stays "not measured", so 001 cannot pass its done gate as written. R14 leaves this as an open item for Ian. | Ian decides: run the 10-user test, or state in the constitution that a procedure with a recorded "not measured" counts until test users exist. |
| I1 | Inconsistency (cross-feature) | HIGH | spec.md:231-233; 002 spec:230-232; 003 spec:225-227; SC-001… in every spec | FR-AX-01 to -03 (and SC-001 and up) mean different things in 001, 002 and 003. Test names carry only the ID, so the grep gates (001 T064, 002 T124, 003 T171) can be satisfied by another feature's test. This conflicts with "each requirement has its own ID" if that rule is read project-wide. | Prefix the IDs per feature (FR-AX-A-01, FR-AX-B-01, SC-A-001…), or make each gate grep inside its own test files only. |
| I2 | Inconsistency | MEDIUM | spec.md:193, 200 (FR-A3-18, -25); research.md:109 (R18); ordering-api.md:135; tasks.md T044 | The spec says the confirmation shows "the status Received" and the kept confirmation stores the "status at acceptance". R18 and the contract say a retry returns the current status, for example Preparing if staff already moved it. T044 saves and shows whatever comes back. | Choose one. Either the page always shows and stores Received, or the spec wording changes to "current status". |
| U1 | Underspecification | MEDIUM | cart-module.md:33-39; tasks.md T044 | MenuPage handles 200, 422 and network errors only. A 400, 413 or 500 answer has no behaviour defined. The cart stays locked with no message and no way out. A 500 always rolls back, so unlocking is safe. | Add a row for "any other status": unlock and show a generic error, or show Not confirmed yet so the retry uses the same id. |
| U2 | Underspecification | MEDIUM | tasks.md T036 (FR-A3-17 "100 tokens are distinct", SC-003); data-model.md:119-130 | 100 accepted orders cannot fit the seed stock: M1 has 40, D2 has 50, S2 has 25, and the demo cart takes 2 × D2. Downstream, 003 T126 `placeTracked` uses the demo cart by default, so it stops at 25 orders per database. 002 T082 places 200 orders. | State in T036, and in the 002 and 003 helpers, that stock is raised in the temp DB through `openDb` before bulk orders, and that the server runs on an open clock. |
| I3 | Inconsistency (cross-feature) | MEDIUM | 005 contracts/layouts.md:23; tasks.md T034, T054 | 005 puts "the quantity field and Add at the bottom of the card". In 001 the quantity field is only on cart lines, and cards have Add only. T054 says "S1's quantity" without saying which field. | Pick one. If the card has no quantity field, fix layouts.md:23. If it does, add it to FR-A2-01, T034 and T054. |
| U3 | Underspecification | MEDIUM | 005 browser-checks.md check 8; tasks.md T034, T044 | While the cart is locked (Submitting, Not confirmed yet), the quantity fields and Remove buttons may be `disabled`. Check 8 then needs an `aria-describedby` pointing at visible text, but no task says what that text is. Those two states would fail `checkState`. | In T044, name the reason element that every locked control points to, for example "Placing your order…". |
| I4 | Inconsistency | MEDIUM | spec.md:88 (A3 scenario 8); data-model.md:127 (T1) | The example "no longer gluten free" is impossible because seed T1 has no "gluten free" tag. Also, adding "Contains nuts" to T1 forces removing "nut free" (FR-A4-09 CHECK), which itself lists "no longer nut free". T036 already works around both. | Reword scenario 8 to match the seed: "no longer vegetarian", and "contains nuts" together with "no longer nut free". |
| I5 | Inconsistency | MEDIUM | plan.md:145; quickstart.md:70; tasks.md T021, T060, Notes:293 | The plan and quickstart say the menu states run "with the demo set and the long-text set". The tasks run the demo set only and hand the long pass to 005 (005 T246 does pick it up). | Update the plan and quickstart §4 to say "demo set; the long-text pass is added by 005 T246". |
| I6 | Inconsistency | LOW | plan.md:140, 143; tasks.md T039 | The plan maps FR-A3-26 to `privacy-stack` and includes FR-A3-06 in a3's "-04 to -17". The tasks test both only in the browser. FR-A1-04 is missing from the plan's Test Plan, though T031 and T032 cover it. | Bring the plan's Test Plan in line with the tasks. |
| I7 | Inconsistency | LOW | plan.md:65; ordering-api.md:90; 03-class.mmd:86; tasks.md T040 | T040 adds a third parameter to `createOrder(submissionId, items, now)`. The plan says diagram names are "used exactly", and the diagram has two parameters. | Pass `now` through the store's constructor, or update the diagram (a diagram edit, not a new file). |
| I8 | Inconsistency | LOW | tasks.md T030 vs Notes:234 | T030 (`menu.css`) is marked [P] alongside T029 (`index.html`, `menu-page.js`). The notes say tasks on those shared files "never run in parallel with each other". | Drop [P] from T030, or narrow the note to "the same file". |
| C1 | Underspecification | LOW | plan.md:116-127; tasks.md T006, T010, T018-T020, T022, T062 | Tasks create files missing from the plan's structure tree: `test/setup.test.js`, `test/d1-tokens.test.js`, `test/browser/{states,checks,data-sets}.js`, `usability-procedure.md`, `status.md`. | Add them to the plan tree. |
| A1 | Ambiguity | LOW | data-model.md:30-33 | `available` and `containsNuts` are "0 or 1" with no CHECK (002 uses `CHECK (onStaff IN (0, 1))`). `tags` "each one of" the five cannot be a SQLite CHECK, so FR-A4-03 is tested only on seed data. | State which rules the DB enforces and which 004's `checkDish` enforces. |
| U4 | Underspecification | LOW | tasks.md T052 (FR-A5-04 rollback) | The test needs a stock update that changes no row, but `validate` refuses such orders first. The task doesn't say how to provoke it. | Say how: call `OrderStore.createOrder` directly inside `transaction` with stock lowered in the temp DB. |
| A2 | Ambiguity | LOW | spec.md:7 | The spec is still "Status: Draft" although tasks already exist. | Set it to Approved or Final. |

### Coverage Summary

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| FR-A1-01 to -10 | Yes | T023, T025, T031, T032 | FR-A1-04 is in T031 and T032 but missing from the plan's Test Plan |
| FR-A2-01 to -07 | Yes | T031 | |
| FR-A2-08 | Yes | T032 | Browser only (D1) |
| FR-A3-01, -02 | Yes | T009, T038 | |
| FR-A3-03, -21, -24 | Yes | T037 | |
| FR-A3-04, -05, -07 to -17, -22, -23, -27 | Yes | T036 | |
| FR-A3-06, -18, -19, -20, -25, -26 | Yes | T039 | Browser only (D1) |
| FR-A4-01 to -09 | Yes | T007, T046, T047 | |
| FR-A5-01 to -08, -10 | Yes | T008, T051 to T054 | |
| FR-A5-09 | No (in 001) | 002 `b3-status` | Delegated to 002; 002's plan maps it |
| FR-AX-01 to -03 | Yes | T032, T039, T047 | Browser only (D1); no story named (D2) |
| SC-001 | Yes | T024 | The 10 Mbps condition isn't simulated (R15) |
| SC-002 | Procedure | T022, T062 | Not measured (D4) |
| SC-003, -008, -009 | Yes | T036 | Stock limit risk (U2) |
| SC-004, -005 | Yes | T046 | |
| SC-006 | Yes | T036, T052 | |
| SC-007 | Yes | T038 | |

### Constrained-Field Coverage

| Field | Canonical Location | Implementing Tasks | Notes |
|---|---|---|---|
| `Restaurant.*` (6 fields) | data-model.md:9-20 | T011, T012, T013 | OK |
| `Dish.*` (10 fields + table CHECK) | data-model.md:22-37 | T011, T012, T027, T048, T055, T056 | OK. Constraint enforcement is unclear (A1) |
| `Order.*` (9 fields) | data-model.md:47-59 | T011, T040 | OK. `submittedAt` needs `now`, which drives the signature drift (I7) |
| `OrderLine.*` (5 fields) | data-model.md:63-71 | T011, T040 | OK. `quantity` CHECK 1–99 matches T036 and T033 |
| `Cart.lines`, `Cart.submissionId`, `Cart.locked` | data-model.md:87-103 | T033, T043, T057 | OK. 32 hex characters fits the server pattern `{16,64}` |
| `lastConfirmation.number`, `.trackingLink`, `.status` | data-model.md:105-111 | T044 | `status` meaning conflicts with R18 (I2) |

No task contradicts a data-model constraint. Every canonical field is cited explicitly at least once.

### Unmapped Tasks
None. Setup and infrastructure tasks (T001–T005, T011–T021) support every story. T010 serves 005's FR-D1-02.

### Metrics
- Total requirements: 76 (67 FR + 9 SC)
- Total tasks: 64 (T001–T064)
- Coverage: 98.7% within 001 (75 of 76). 100% counting FR-A5-09 in 002.
- Ambiguity count: 3 (D4, A1, A2)
- Duplication count: 0 (FR-A4-09 and 004's FR-M4-09 overlap on purpose and cross-reference each other)
- Critical issues: 2 (D1, D2)

### Cross-feature checks that came out clean
- 002 to 004 only add migration steps 2 and 3 and never change a step-1 column.
- `Order` was created in full, and 002 and 003 write only `status`, `version`, `cancellationReason` and `customerConfirmedAt`.
- 004 adds `Dish.version` and keeps it out of `getMenu()` (004 T177).
- 004's `setup.test.js` update (T174) keeps 001's seed checks.
- 005's states registry (menu 18, key Open), demo-set roles, `MOMENT`/`CLOSED_MOMENT` and the Playwright config values match T004 and T018–T020.
- 005 T272 re-approves 001's reference images after adding the band.
- No-stock-back-on-cancel (FR-A5-09) is tested in 002.

## Next Actions
- **Before `/speckit-implement`:** settle D1 and D2. D1 needs a constitution change, and only Ian can make it (run `/speckit-constitution` as its own commit). D2 is a one-line spec edit.
- **Decisions for Ian:** D3 (where the VoiceOver pass goes), D4 (how SC-002 counts at the done gate), I1 (per-feature ID prefixes or scoped greps), I2 (which status the confirmation shows).
- **Manual edits:** U1 and U3 go in `contracts/cart-module.md` and tasks T044 and T034. U2 goes in T036 and the 002 and 003 helpers. I3 goes in 005's layouts.md or 001's T034. I4 is spec.md scenario 8. I5 and I6 are the plan's Test Plan and quickstart §4.
- The LOW items can wait.

Would you like me to suggest concrete remediation edits for the top 8 issues (D1–D4, I1, I2, U1, U2)? I won't apply anything unless you ask.
