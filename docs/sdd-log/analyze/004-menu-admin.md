# Analysis of 004 Menu Admin: spec, plan and tasks

All 72 requirements in `specs/004-menu-admin` have at least one task. I found 2 constitution conflicts, 3 high-severity problems and 13 smaller ones. I changed no files. There is no `.specify/extensions.yml`, so no hooks ran.

The most important finding is I1. As T194 is worded, saving a stock count of 0 on a dish that is on sale would be refused. That breaks the "set stock to 0" flow (M2 scenario 4) and would fail T189's own test.

## Findings

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| C1 | Constitution | CRITICAL | constitution.md:31; plan.md:54, 158; tasks T183, T192, T207, T214 | Principle I says functional requirements are checked "with `node --test`". FR-M1-04, FR-M1-09, FR-M4-15, FR-M4-19 and FR-AX-01 to -04 are only tested in Playwright. The plan's gate still says "Pass". This comes from 001 R13, so 001 to 003 and 005 likely have the same issue. | Either add `node --test` checks (FR-M1-04: fetch `/staff` and `/staff/menu` and check the link targets; FR-M1-09: test `poll.js` with a fake `fetch`), or amend the constitution separately to accept Playwright for browser-only FRs. |
| C2 | Constitution | CRITICAL | spec.md:197; constitution.md:139 | FR-M3-02 is two sentences ("…'Pick today or a later date'. An end date the save leaves unchanged is not checked again."). The constitution requires one sentence per requirement. | Join them with ", and shall not check again an end date the save leaves unchanged", or move the second sentence into a new FR. |
| I1 | Inconsistency (field) | HIGH | tasks.md:96 (T194); data-model.md:49; tasks.md:88 (T189) | **`Dish.available`**: the data model requires stock ≥ 1 only "when a save sets" `available = 1`. T194 refuses whenever "the dish as it would be saved has `available` true and stock 0". That refuses stock `"0"` on an on-sale dish, which T189 (FR-M2-06, SC-007) and M2 scenario 4 expect to save. | Reword T194: give `stock_required` only when `available: true` is in `changes` and the stock after the save is 0. |
| U1 | Underspecification | HIGH | spec.md FR-M4-02, -03; data-model.md:49; contract `POST /api/staff/menu`; 005 data-model.md:67–71; tasks T221 | Nothing says whether a new dish can be added with stock 0. A new dish starts with `available = 1`, so the stock ≥ 1 rule could apply to it. 005's long-text `soldOut` dish (stock 0) is created through `POST /api/staff/menu` in T221, so it needs the add to be accepted. | State in the spec, data model and contract that an add with stock 0 is accepted and shows "Sold out · 0 left". Add a T211 case for it. |
| I2 | Cross-feature | HIGH | tasks.md:72 (T186); 002 tasks.md:189 (T120); 005 tasks T229, T273 | T186 adds the Menu link to the staff nav. 002's approved Board, Ready and Cancelled reference images (1280 and 390, 6 images) don't have it, so `toHaveScreenshot` fails from T186 on. 004's checkpoints and 005's T229 both expect `npm run test:browser` to be green. 005 only re-approves the images later, in T273. | Add a 004 Polish task: after Ian approves, update the 6 staff reference images and their `screenshot-review.md` rows. |
| G1 | Constitution | MEDIUM | tasks.md:184 (T225); constitution.md:54 | 004 also changes `/staff` (nav link, `#menu` redirect, `poll.js`). T225 records the keyboard pass as one line per story M1 to M5, with no line for `/staff`. Quickstart §3 does walk the board's Menu link, so the pass happens but isn't recorded for that page. | Add a `/staff` line to T225's record. |
| G2 | Coverage | MEDIUM | constitution.md:55; all five tasks.md | No task in any feature does the VoiceOver pass that is due once per page before hand-in, including the new `/staff/menu`. | Give it to 005's done gate or a 004 Polish task. |
| U2 | Underspecification | MEDIUM | 005 data-model.md:65–71; tasks T221 | The long-text dishes have no ingredients, but an add needs at least one, each 1 to 40 characters. The 11 sixty-character names also have to be unique by `normalize`. T221 would have to invent both. | Add an ingredients column and a uniqueness note to 005's long-text table. |
| D1 | Inconsistency | LOW | spec.md:11, 309; constitution.md:126–128 | The spec quotes the constitution's approved addition as it read before 1.3.0 ("a dish's name and price"). The assumption says editing description, ingredients and tags "adds to it", but 1.3.0 now lists them. | Update the quote and drop that assumption. |
| I3 | Inconsistency | LOW | spec.md:47, 50, 112, 134; 001 data-model.md:119–129 | Spec examples don't match the seed. Chicken casado: spec says "12 left, gluten free", seed has 40 and also nut free. Tres leches: spec says it contains nuts, seed T1 is nut free (the tasks use Horchata). Fish casado: spec says stock 8, seed has 20. The tests follow the seed, so they still run. | Align the spec examples with the seed, or note that they are illustrative. |
| I4 | Inconsistency | LOW | plan.md:155–156; tasks.md:291 | The plan's Test Plan puts FR-M4-13 in `m4-edit-add` and FR-M5-12/-14 in `m5`. The tasks put them in `m2-stock`, and the tasks' Notes explain why. | Bring the plan's table in line with the tasks. |
| I5 | Cross-feature | LOW | 003 research.md:32; 004 data-model.md:30 | 003 R4 still says the optional `StatusChange` index would be "migration step 3", which 004 now uses. 004 moves the index to step 4, but 003 wasn't updated. | Change 003 R4 to "step 4". |
| U3 | Underspecification | LOW | spec.md:66; data-model.md:108 | M2 scenario 3 has Back in stock on a dish with "0 left". The status table only offers Back in stock when staff marked the dish sold out. | Say "marked sold out with 0 left". |
| U4 | Coverage | LOW | spec.md:151; T206 | The edge case "Back in stock on a dish whose end date passed" (mark cleared, still hidden) has no named test. T206 only covers Mark sold out and a stock count there. | Add it to T206. |
| A1 | Ambiguity | LOW | spec.md FR-M2-09; T192; quickstart §3 | "{n} were ordered since…" has no singular form, so the tests expect "1 were ordered". | Define "1 was ordered", or accept the wording. |
| A2 | Ambiguity | LOW | spec.md SC-001; T182 | "Connections of at least 10 Mbps" can't be set in a local load script. | Say the run is local and on Railway, with no bandwidth condition. |
| L1 | Style | LOW | spec.md:171–239 | FR IDs are out of order (M1-10 after -02; M4-14 to -19 before -11; M5-12 to -14 first). | Reorder the list only; don't renumber. |
| N1 | Naming | LOW | T173 vs plan.md:72 | `readChanges` is both a test helper in `test/helpers.js` and a `RestaurantStore` method. | Rename the helper (for example `readChangeRows`). |

## Coverage Summary

| Requirement keys | Has task? | Task IDs | Notes |
|---|---|---|---|
| FR-M1-01, -02, -03, -10 | Yes | T181, T183, T190, T199, T212 | Re-checked in each phase that adds a staff route |
| FR-M1-04 | Yes | T183 (browser only) | C1 |
| FR-M1-05 to -07 | Yes | T181, T183, T206 | |
| FR-M1-08 | Yes | T182, T183, T191, T192 | |
| FR-M1-09 | Yes | T183 (browser only) | C1 |
| FR-M2-01 to -09 | Yes | T189, T192, T198 | FR-M2-08's conflict case is in M5 |
| FR-M3-01 to -05 | Yes | T206, T207 | |
| FR-M4-01 to -14, -16 to -18 | Yes | T189, T192, T211, T214 | |
| FR-M4-15, -19 | Yes | T214 (browser only) | C1 |
| FR-M5-01 to -14 | Yes | T189, T198, T200, T206, T211, T214 | |
| FR-AX-01 to -04 | Yes | T183, T192, T200, T207, T214 (browser only) | C1 |
| SC-001 to SC-011 | Yes | T181, T182, T189, T190, T192, T198, T199, T211, T212, T214 | |

## Constrained-Field Coverage

| Field | Canonical location | Implementing tasks | Notes |
|---|---|---|---|
| `Dish.version` | data-model.md:38 | T176, T177, T193, T215 | OK |
| `Dish.name`, `.description`, `.ingredients`, `.price`, `.tags` | data-model.md:43–47 | T215, T216 | T216's price pattern plus the range check match the data model |
| `Dish.stock` | data-model.md:46 | T194, T215 | OK |
| `Dish.endDate` | data-model.md:48 | T208, T215 | OK |
| `Dish.available` | data-model.md:49 | T194, T215 | **I1 mismatch** in T194; add case unclear (U1) |
| `DishChange.id`, `.dishCode`, `.field`, `.oldValue`, `.newValue`, `.employeeId`, `.changedAt`, `.version` | data-model.md:16–27, 57–63 | T176, T201, T215 | OK |

## Cross-feature checks that passed

- **Task IDs:** T172–T228 continue from 003's T171, and 005 starts at T229. No gaps or overlaps.
- **States:** the 23 menu admin states match 005's table name for name and in order. 55 + 23 = 78 in the registry, and the browser test runs 46 state tests (23 states × 2 widths).
- **Seed and test data:** seed codes, prices and stocks used in the tasks (M1, M3, S1–S3, T1, D1–D3, code N13) match 001.
- **001's stale-cart rules:** `renamed`, `contains_nuts` and `lost_tag` match 001's ordering contract.
- **002 pieces:** `onStaff`, `displayName`, the `Origin` check and `remove-staff` all match 002.
- **Shared parts:** `parts.css` ownership (T219) matches 005's list.

## Metrics

| Metric | Value |
|---|---|
| Total requirements | 72 (61 FR, 11 SC) |
| Total tasks | 57 (T172–T228) |
| Coverage | 100% |
| Ambiguity count | 2 |
| Duplication count | 0 |
| Critical issues | 2 |
| Unmapped tasks | None. T172 and T221–T228 are setup and done-gate tasks. |

## Next Actions

- **Before `/speckit-implement`:** fix C1, C2, I1, U1 and I2.
  - I1 and U1 are edits to tasks.md T194, data-model.md and the contract.
  - I2 needs a new Polish task in 004.
  - C1 needs either `node --test` checks or a constitution amendment, and the decision affects all five features.
- **C2:** is a one-line spec edit (`/speckit-specify` refinement, or edit by hand).
- **Medium and low items:** can wait for later passes over 004 and 005; D1, I3 and I5 are text fixes.

Would you like me to suggest concrete edits for the top 5 issues? I won't apply anything without your go-ahead.
