## Specification Analysis Report: 005-design-system

I checked the spec, plan and tasks against each other, against constitution v1.3.0, and against the specs, plans, research and tasks of features 001 to 004. I also read 005's data-model, research and contracts. No files were changed. There is no `.specify/extensions.yml`, so no hooks ran.

All 78 rows of the 005 Screen States table match the tables in 001 to 004, in name and order (menu 18, tracking 16, staff 21, menu admin 23). The task numbers continue correctly from 004 (T228). The 156 review rows and 16 "approved" rows that T229 expects add up exactly from 001 T061, 002 T120, 003 T167 and 004 T224. The axe-core and Playwright approval is in 001's Complexity Tracking table, so constitution principle IV holds.

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| C1 | Coverage | HIGH | spec.md:253; plan.md:157; contracts/browser-checks.md (checkState table) | **FR-D5-02 ("no blank page or unstyled message") has no test.** The plan says the page tests cover it through `checkState`, but none of `checkState`'s 12 checks names FR-D5-02 or looks for a blank or unstyled state. Only T277's grep would catch the gap, at the very end and after the code. | Add a check #13 to `checkState`, for example: main content is not empty, and every `.msg` or `.block` has the part class and its computed look. Or add an FR-D5-02 test to T260. |
| I1 | Inconsistency | HIGH | tasks.md:305-308 (T255); data-model.md:55; 001 spec.md:63 | **T255 expects "Pay at pickup: ₡7,900" on the `ready` tracking role.** In the demo set that role is order #3, which is 2 × S2 (Cheese empanada, ₡1,400) = ₡2,800. ₡7,900 is order #1 (`received`). The test as written can't pass honestly. | Expect ₡2,800, or read the total from `roles`, or change #3's lines in data-model.md. |
| I2 | Inconsistency | HIGH | spec.md:184 (FR-D1-10); data-model.md:14 (`Design values.Spacing steps`); tasks.md:87 (T234), :560 | **T234's spacing rule contradicts FR-D1-10, not only the data model.** It lets `--band-height`, `--bar-height` and `auto` be used for padding, margin and inset. FR-D1-10 says every margin, padding and gap uses one of the 8 spacing steps. The note in tasks.md only proposes fixing the data-model wording. | Either change FR-D1-10 (through /speckit-specify) to name these layout tokens as allowed, or change layouts.md so the band and bar space is made with steps. Then bring data-model.md in line. |
| I3 | Inconsistency | HIGH | tasks.md:126, 210, 286, 331 (checkpoints); tasks.md:439 (T272) | **The checkpoints say "Every 001 to 004 suite is still green", but they can't be.** From D1 on, the band (T236/T237) changes every page header, so the 16 key-state `toHaveScreenshot` comparisons fail until T274. T272 itself expects those failures. An implementer will stall at the D1 checkpoint. | Change the checkpoints to "green apart from the 16 key-state reference comparisons (re-approved in T274)". Or move the re-approval right after D1 and again after D2. |
| F1 | Coverage (fields) | HIGH | data-model.md:13, 15, 19 | **Some data-model constraints have no task.** `Design values.Line heights` (2), `Design values.Radii` (3) and `Design values.Font` (1) are cited by no task, and the color count in `Design values.Colors by role` (23 + 5) is not checked either. T269 cites that field for color values only. Nothing enforces these counts. | Add the count checks to T234 (FR-D1-01) with explicit citations, or drop the counts from data-model.md. |
| I4 | Ambiguity | MEDIUM | spec.md:84, 225; tasks.md:247 (T249); data-model.md:59; contracts/layouts.md:27 | **"2 items · ₡6,500" is unclear.** 001's ₡6,500 cart is 1 Chicken casado plus 2 Iced tea: 2 lines but 3 units. So it's not defined whether "items" counts lines or units, which also affects the FR-D1-05 cart count badge. The demo cart (4 units, ₡7,900) doesn't produce this string either. | Define what "items" counts. Say which cart T249 builds, or expect the demo cart's own text. |
| C2 | Coverage | MEDIUM | spec.md:125, 255; tasks.md:346-348 (T260) | **Two empty states are missing from FR-D5-04's checks.** T260 and US5 scenario 3 leave out menu "No dishes available right now" (001) and staff "No {filter} orders" (002 Empty filter), but FR-D5-04 says "every empty state". | Add both to T260 and to the scenario. |
| I5 | Inconsistency | MEDIUM | spec.md:204 (FR-D2-13), :363-364; 004 spec "Sold out, marked"; 004 data-model.md:106-107 | **The dish label texts in 005 don't match 004.** 004 says "Sold out · marked by staff · {n} left" and also has "Sold out · 0 left". FR-D2-13 and T239 use "Sold out · marked by staff", "On sale", and leave out "Sold out · 0 left". | Use 004's exact texts in FR-D2-13 and T239, and add "Sold out · 0 left". |
| U1 | Underspecification | MEDIUM | spec.md:153, 276 (FR-D6-12); data-model.md:61-77; tasks.md:561; 004 FR-M4-06 | **The long-text set isn't really "the longest the specs allow" (FR-D3-03).** (a) It has no `seasonal` role, but T229 needs the same role names and the menu admin Ended state uses it. (b) It has no long ingredients (40 characters each, with no limit on how many), and the admin list shows ingredients. (c) ₡98,999,901 is one line's maximum; a cart with several lines can go higher. (d) Order numbers have no cap at #99999, as the tasks note admits. | Add `seasonal` and long ingredients to the set. Either state the real maximums or rewrite the edge case as "test values" rather than "the longest allowed". |
| U2 | Ambiguity | MEDIUM | research.md R7; tasks.md:410, 423 (T268, T270) | **The status fade could repeat every 2 seconds.** `.status` fades in "when put in", and the board and tracking page check the server every 2 s. 002, 003 and 004 never say whether a check redraws only what changed. If it redraws everything, every label fades every 2 s. That breaks FR-D6-02 ("no repeating motion") and T268's "nothing animates after load". | State that redraws keep unchanged nodes, or tie the fade to `data-status` actually changing. |
| U3 | Ambiguity | MEDIUM | spec.md:272 (FR-D6-08), :405 (SC-009); research.md R10; tasks.md:562 | **"Every test run" compares reference images, but they exist only for macOS** (`-chromium-darwin`). With `updateSnapshots: 'none'`, any Linux or CI run fails. This is an open item, but the requirement says every run. | Either limit FR-D6-08/SC-009 to macOS runs, or plan a task for the Linux set. |
| C3 | Coverage | MEDIUM | tasks.md:406 (T267, FR-D6-09); :441-445 (T274) | **The FR-D6-09 test can't catch an unapproved image replacement.** The old "approved" rows already satisfy "every reference image has an approved row", so a replaced image with no new approval still passes. | Tie each approval row to the image (date ≥ the image's commit date, or a hash column). |
| I6 | Inconsistency | LOW | contracts/browser-checks.md (`data-sets.js` roles); tasks.md:40, 230; 003 tasks T128 | **The roles contract is missing `roles.tracking`.** 003 T128 adds it, and T229 and T247 rely on it. | Add `tracking` to the roles comment in the contract. |
| I7 | Terminology | LOW | spec.md:193 (FR-D2-02); 002 research R13; tasks.md:200 | **FR-D2-02 names a "Cancel order" button, but 002's button is "Cancel".** Menu admin also has a secondary "Cancel" button, so the name is ambiguous. | Write "Cancel (on an order)" and say that the form's Cancel is secondary. |
| I8 | Terminology | LOW | spec.md:29, 416; plan.md:160-163; 001 plan.md:153-154 | **The spec says "the plan lists axe-core (and Playwright) under Complexity Tracking".** 005's plan says "Nothing to justify". The listing is in 001's plan. | In 005's spec, say "001's plan". |
| U4 | Ambiguity | LOW | spec.md:199 (FR-D2-08); 004 FR-M4-06 | **Ingredients have a length limit but no character count.** FR-D2-08 says "every field that has a length limit", and each ingredient is limited to 40 characters. But FR-D2-08's own list and 004 leave ingredients out. | Either add ingredients to FR-D2-08's list or reword it to "these fields". |
| C4 | Coverage | LOW | data-model.md:28-40 | **The contrast table has no rows for terracotta on the pale backgrounds.** A price in the Ready area sits on the success background at 4.52:1, just over the minimum. On the error background it is 4.37:1. axe would catch rendered text, but a later token change in T266's file check wouldn't. | Add a row for terracotta on the info, success and warning backgrounds. |
| C5 | Coverage | LOW | spec.md:157, 159, 165 | **Three edge cases have no task:** dialog buttons stacked with the safe choice first at 390 px, the phone keyboard open, and a missing system font. | Add the dialog stacking check to T240, and the other two to T276's manual pass. |
| C6 | Coverage | LOW | constitution "Done gate"; tasks.md:437-448; research.md R10 | **Two done-gate checks are missing from Phase 9.** Nothing re-checks "zero runtime dependencies". Also, SC-007 says all 156 screenshots "exist", but they are git-ignored, and T267 checks only the review record. | Add a `package.json` dependencies check to T277, and say how a screenshot's existence is shown. |
| I9 | Inconsistency | LOW | spec.md:418 | **The bar text "{n} items · {total}" is new wording that isn't listed.** The assumption says 005 adds only "May be out of date", "View cart", "Close", "Back to board" and the step texts. | Add it to the list. |
| I10 | Style | LOW | spec.md:183-188, 226-227; plan.md:130 | **Two small ordering and listing slips.** The spec lists FR-D1-13 and -14 before -12, and FR-D3-20 after -10. The plan's source tree marks only the staff snapshot folder as "new", but 002 creates it and the other three are not shown. | Put the IDs in order. Mark the snapshot folders as coming from 001 to 004. |
| I11 | Underspecification | LOW | contracts/browser-checks.md ("File names use the state…") | **Some screenshot file names will contain `:`, `,` or `'`.** State names like "Refused: closed", "Ready, tapped" and "Can't load" keep these characters, because the rule only lowercases and turns spaces into `-`. | Turn any character other than a letter or digit into `-`. |

**Coverage Summary Table**

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| FR-D1-01, -07 to -10, -13 | Yes | T234, T236 | |
| FR-D1-02 | Yes | T230, T234 (SC-001); 001 T010 | |
| FR-D1-03 to -06, -11, -12, -14 | Yes | T235, T237, T238 | |
| FR-D2-01, -09 to -16, -19, -21, -22 | Yes | T239, T241 to T245 | |
| FR-D2-02, -04, -07, -08, -17, -18, -20 | Yes | T240, T241, T244, T245 | |
| FR-D2-03, -05, -06 | Inherited | 001 T019 (checkState #7, #8) | |
| FR-D3-02 to -05, -11 | Yes | T246 to T248 (checkState), T250 to T254 | |
| FR-D3-01, -06 to -10, -12 to -20 | Yes | T249 to T254 | |
| FR-D4-01 to -09 | Yes | T255 to T258 | I1 |
| FR-D5-01 | Yes | T259 | |
| **FR-D5-02** | **No** | (none) | **C1** |
| FR-D5-03 to -10 | Yes | T260 to T265 | C2 |
| FR-D6-01 to -03, -05, -06 | Yes | T266, T268, T270, T271 | U2 |
| FR-D6-04 | Yes | T266, T269 | C4 |
| FR-D6-07, -09 | Yes | T267, T273, T274 | C3 |
| FR-D6-08, -10, -11, -12 | Inherited, then extended | 001 to 004 page tests; T246 to T248 | U3 |
| SC-001 to SC-009 | Yes | T234, T246 to T248, T239, T267, T268, plus inherited checks | |

**Constrained-Field Coverage**

| Field | Canonical Location | Implementing Task IDs | Notes |
|---|---|---|---|
| `States registry.page / state / key` | data-model.md:84-89 | T229, T259 | Consistent (78 states, 8 key) |
| `Review record.*` (10 columns) | data-model.md:103-109 | T267, T273, T274 | Consistent |
| `Design values.Text sizes` | data-model.md:12 | T234 | Consistent |
| `Design values.Spacing steps` | data-model.md:14 | T234 | **Contradicts the data model (I2)** |
| `Design values.Motion` | data-model.md:18 | T266 | Consistent |
| `Design values.Layout` | data-model.md:17 | T237 | Consistent |
| `Design values.Borders and focus` | data-model.md:16 | T240 | 3 px comes from 001 R12, not the data model |
| `Design values.Colors by role` | data-model.md:11 | T269 | The count is not checked (F1) |
| `Design values.Line heights / Radii / Font` | data-model.md:13, 15, 19 | (none) | **No task (F1)** |

**Constitution Alignment:** No violations.
- **Principle I (tests first):** at risk from C1, because FR-D5-02 has no planned test.
- **Principle IV (simple stack):** holds. The two development tools are approved in 001's Complexity Tracking.
- **Principle III (privacy):** holds. The tracking link is masked in screenshots.
- **Principle V (look):** holds. Screen States are complete and both widths are covered.

**Unmapped Tasks:** none really. T229, T231 and T232 are setup and helpers, and T275 and T276 are the manual done-gate passes.

**Metrics**
- Total requirements: 96 (87 FR + 9 SC)
- Total tasks: 49 (T229 to T277)
- Coverage: 95 of 96, about 99%. Only FR-D5-02 has no task.
- Ambiguity count: 4 (I4, U2, U3, U4)
- Duplication count: 0
- Critical issues: 0

### Next Actions
- There are no CRITICAL issues, so `/speckit-implement` can go ahead. I'd fix the five HIGH issues first, because each one would stop an implementer or make a test lie:
  - **C1:** add an FR-D5-02 check to `checkState` or T260.
  - **I1:** fix T255's expected total.
  - **I2:** change FR-D1-10 or the layout. This is your call, through `/speckit-specify` or a direct spec edit.
  - **I3:** reword the D1 to D6 checkpoints about the reference images.
  - **F1:** add the token-count checks, or drop the counts from the data model.
- MEDIUM issues: edit tasks.md and data-model.md by hand for I4, C2, I5, U1 and C3. U2 needs one line in 002's and 003's research about redraws. U3 needs a spec decision on non-macOS runs.

Would you like me to suggest concrete remediation edits for the top 10 issues? I won't apply anything without your go-ahead.
