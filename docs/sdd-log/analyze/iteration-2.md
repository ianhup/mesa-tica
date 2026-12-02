# Analysis of iteration 2: 001 Customer Ordering, 004 Menu Admin, 005 Design System

Scope: only the iteration 2 changes (2026-12-01), checked against constitution 1.5.0. That means the
new and changed requirements in the three specs and every task after T277: 004 T278 to T297, 001
T298 to T315 and 005 T316 to T332 (55 tasks). I read `spec.md`, `plan.md`, `tasks.md`,
`data-model.md` and the research notes the tasks cite. I also checked `test/browser/states.js` and
`test/d6-screenshots.test.js`, because 005's tasks say those were already updated.

I changed no file except this one and ran no git command. I didn't run `check-prerequisites.sh`,
because this run covers three named features. There is no `.specify/extensions.yml`, so no hooks
ran.

Every new requirement has at least one task. The main problems are:

- The order limit is missing Ian's approval as a baseline change.
- It is unclear whether a customer's network address counts as stored personal data.
- One development tool (`mermaid-cli`) was never approved.
- Some tasks are out of date now that the 7 new states are already in the registry.
- The specs still disagree about what a dish with no photo looks like.

## Findings

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| C1 | Constitution | CRITICAL | 001 spec.md:298; constitution.md:121–123, 174 | The order limit (FR-A3-28 to -34) limits something one-pager A promises, guest ordering with no limit. The Baseline Changes row says "Approved: Not recorded yet". The constitution says such a change needs Ian's approval in that table, and the done gate checks for it. No task gets the approval or records it. | Ian approves and writes his name and the date in the row before T302. Add a "Before any code" step for it in 001 Phase 9. If the limit should count as an approved Project 3 addition, list it in the constitution in a separate amendment. |
| C2 | Constitution (privacy) | CRITICAL | constitution.md:70–72 (III); 001 spec.md FR-A3-02, FR-A3-32; data-model.md:87–99; plan.md:60 | Principle III and FR-A3-02 say the system shall not store "anything else that says who they are". FR-A3-32 keeps each customer's raw network address in a `Map` for 15 minutes. The plan marks III "Pass" without discussing this. Read plainly, an address held in memory is stored, and the specs don't say whether that is allowed. | Get Ian's ruling with C1. A cheap fix that fits the rules: use `HMAC-SHA-256(address)` as the `Map` key, with a key from `randomBytes(32)` made at start and never written down. Then the raw address is never kept, a restart still clears everything, and T303's checks still hold. Add one T303 check that no `Map` key contains the test address. |
| C3 | Constitution (no-library) | CRITICAL | constitution.md:93–94 (IV); 004 plan.md:65, 179; 001 plan.md:182–187; tasks T292, T310 | T292 and T310 render diagrams with `npx @mermaid-js/mermaid-cli@12.2.0`. Principle IV allows a development-only tool only when it is in the plan's Complexity Tracking table and Ian approved it first. It is in no Complexity Tracking table, and 004's plan says it adds "no development tools". This started before iteration 2 (004 R15, 005 research:80), but iteration 2 uses it again. | Add a Complexity Tracking row (diagram rendering; no built-in can turn Mermaid into SVG) and get Ian's approval. Otherwise drop the render step and check the `.mmd` text by hand. |
| H1 | Ambiguity (security) | HIGH | 001 spec.md FR-A3-31; research.md:149–153 (R24); T308, T315; 002 research R3 | FR-A3-31 takes the first `X-Forwarded-For` entry. If Railway's proxy adds to a header the client already sent, a client can write any address there and is never limited. 002's sign-in limit uses the last entry for exactly this reason. R24 sees the risk but puts off the answer until the deploy check in T315, so the spec could change after the code is written. | Decide in the spec now. Either FR-A3-31 says "the address Railway's proxy adds (the last `X-Forwarded-For` entry)", the same as 002, or Ian accepts the risk in the Edge Cases. Keep T315 as the check on Railway. |
| H2 | Inconsistency (cross-spec) | HIGH | 001 FR-A1-12, spec.md:335; 004 spec.md:165, 190, 281, 329; 004 plan.md:66; 004 data-model.md:170–171; T298 | 001 shows a placeholder for a dish with no photo or a photo that can't load. 004 FR-M6-10, scenario 10 and its state say "no photo and no empty space". 004's edge case says a photo that can't load keeps the dish name as its text. T298 updates 004's spec, research and tasks, but not 004 `plan.md:66` or `data-model.md:170–171`. Both still say the approved reference images stay the same. | Add 004 `plan.md` (the principle V row) and `data-model.md` ("No new seed rows" paragraph) to T298's list. |
| H3 | Inconsistency (task ordering) | HIGH | 005 tasks.md:459; `test/browser/states.js` (85 entries); `test/d6-screenshots.test.js`:37, 81; 004 T282, T294; 001 T299 | The registry already has all 7 new states, and the screenshot test already expects 85 states and 170 screenshots (005 tasks.md:459). 004 T282 and 001 T299 are still open and say to add those rows. T282 also says to set the counts to 83 and 166 and to replace a line ("There are no dish photos…") that is no longer in 005's spec. T294 expects "19 menu states", "166 screenshots" and "the 8 reference images as they are". If done as written, T282 and T299 would add duplicate rows and lower the counts, and T294 can never pass. | Mark the registry parts of T282 and T299 done, or reword them as checks. Change T294 to 21 menu and 27 menu admin states and 170 screenshots. Let T294 pass with the review rows that 005 T329 adds. |
| H4 | Inconsistency / Coverage | HIGH | 005 FR-D2-23 (spec.md:226); 005 spec.md:385, 399; 004 spec.md:308; T289, T320, T325 | FR-D2-23 puts the placeholder in the photo frame in the menu admin edit form when a dish has no photo. 004's Edit form state, and 005's own Edit form row, show the text "No photo" with Add photo instead. No task builds or tests a placeholder in the edit form: T320 checks only M1, which has a photo, and T325 wraps only an existing photo. | Pick one. The simplest is to narrow FR-D2-23 so the edit form shows "No photo" with no frame. Otherwise add the placeholder to T289 and a no-photo check to T320. |
| H5 | Coverage (field) | HIGH | 004 data-model.md:49–53; T285 | `DishChange.field`'s `CHECK` gains `'photo'` in migration step 4. T285 cites "Migration step 4" and names `DishPhoto.id`, `.type`, `.bytes` and `Dish.photoId`, but not `DishChange.field`. (T279 tests it.) | Add "`DishChange.field` (`data-model.md` Migration step 4: `'photo'` added)" to T285. |
| M1 | Ambiguity (privacy) | MEDIUM | 001 FR-A3-33; T315 | "Not in any log" doesn't say whether Railway's own request logs count. The app can't control those. T315 checks only "the Railway log lines". | Say "the app's output and the deploy logs", and add a note on what Railway's request logs keep. Otherwise the requirement can't be tested as written. |
| M2 | Ambiguity (security) | MEDIUM | 001 FR-A3-28, -31; T307 | With IPv6, one device usually has a whole /64 range, so it can use a new address for each order and never reach the limit. | Count an IPv6 address by its /64 prefix in `orderAddress`. If not, list it in the Edge Cases as an accepted limit. |
| M3 | Inconsistency | MEDIUM | 005 FR-D6-09; 001 T312; 005 T330 step 1 | FR-D6-09 says a reference image is replaced only after Ian approves it. T312 and T330 say "the reviewer approves". | Write "Ian approves" in T312 and T330. |
| M4 | Coverage | MEDIUM | 004 spec.md:187 (edge case "taken sideways"); T283, T289 | No test checks that a phone photo with an EXIF orientation shows the right way up in the form and on `/`. | Add a JPEG with orientation 6 to T283 and check that the stored file is taller than it is wide. `createImageBitmap` applies the orientation by default. |
| D1 | Duplication | LOW | 001 FR-A1-11; 004 FR-M6-09, -11, -12 | Both specs set the customer card's photo, where it comes from and its text, and T300 and T283 both test them. | After T298, 004 can point to 001 for the customer card and keep only the edit form part. |
| L1 | Inconsistency | LOW | 005 spec.md:24 (clarification "all 78 states"); tasks.md:39 | The old state count is still there next to the new 85. | Add "(85 since iteration 2)" to the clarification, or leave it as a dated record. |
| L2 | Underspecification | LOW | 001 FR-AX-02; T304 | T304 checks under FR-AX-02 that the order limit message is announced, but FR-AX-02's list doesn't include it. | Add "the order limit refusal" to FR-AX-02. |
| L3 | Constitution (wording) | LOW | constitution.md:151–153; 001 spec.md:179–182, 224–230 | FR-A1-11 to -14 come from the approved photo addition and FR-A3-28 to -34 from the peer review, but they sit under baseline stories A1 and A3 and nothing marks them as new. | Add "(new, iteration 2)" to those IDs or under their headings. |
| L4 | Underspecification | LOW | T289 | `canvas.toBlob(…, file.type, 0.85)`: Safari can't save as WebP and makes a PNG instead, so a WebP photo can end up over 1 MB and be refused. | Save WebP picks as JPEG, or use JPEG when the result's `type` isn't the one asked for. |
| L5 | Underspecification | LOW | 004 FR-M6-12; T289, T283 | FR-M6-12 says every photo in the edit form has the dish name as its text. T289 gives that text to the current photo but says nothing about the unsaved preview in "Photo not saved yet". | Give the preview `img` the same `alt` in T289, and check it in T283. |

## Coverage Summary

| Requirement Key | Has Task? | Task IDs | Notes |
|---|---|---|---|
| 001 FR-A1-11 | Yes | T300, T306 | |
| 001 FR-A1-12 | Yes | T298, T300, T305, T306 | H2 |
| 001 FR-A1-13 | Yes | T300, T306 | |
| 001 FR-A1-14 | Yes | T301, T306 | |
| 001 FR-A3-28 | Yes | T303, T304, T307, T308, T309 | C1, M2 |
| 001 FR-A3-29 | Yes | T303, T308 | |
| 001 FR-A3-30 | Yes | T303, T308 | |
| 001 FR-A3-31 | Yes | T303, T308, T315 | H1 |
| 001 FR-A3-32 | Yes | T303, T307 | C2 |
| 001 FR-A3-33 | Yes | T303, T308, T311 | M1 |
| 001 FR-A3-34 | Yes | T303, T311 | |
| 001 SC-001 (with photos) | Yes | T301 | |
| 001 SC-010 | Yes | T303 | |
| 004 FR-M6-01 | Yes | T280, T283, T286–T289 | |
| 004 FR-M6-02 | Yes | T279, T280, T285, T286 | |
| 004 FR-M6-03 | Yes | T279, T280, T287, T289 | |
| 004 FR-M6-04 | Yes | T283, T289 | |
| 004 FR-M6-05 | Yes | T283, T289 | |
| 004 FR-M6-06 | Yes | T279, T280, T283, T287, T289 | |
| 004 FR-M6-07 | Yes | T279, T280, T283, T285, T286, T289 | |
| 004 FR-M6-08 | Yes | T280, T283, T289 | |
| 004 FR-M6-09 | Yes | T280, T283, T284, T288, T291 | |
| 004 FR-M6-10 | Yes | T280, T283, T291 | Reworded by T298 (H2) |
| 004 FR-M6-11 | Yes | T280, T281, T283, T288 | |
| 004 FR-M6-12 | Yes | T283, T289, T291 | L5 |
| 004 FR-M6-13 | Yes | T280 | |
| 004 FR-AX-01 (photo actions) | Yes | T283, T295 | |
| 004 SC-005 (photo) | Yes | T280 | |
| 004 SC-012 | Yes | T280, T283 | |
| 004 SC-013 | Yes | T280, T283 | |
| 005 FR-D1-05 | Yes | T319 | |
| 005 FR-D1-13 | Yes | T317, T319, T323 | |
| 005 FR-D1-15 | Yes | T319, T324 | |
| 005 FR-D1-16 | Yes | T319, T324 | |
| 005 FR-D1-17 | Yes | T319, T326, T327 | |
| 005 FR-D2-01 (photo frame part) | Yes | T320, T325 | |
| 005 FR-D2-15 | Yes | T320 | |
| 005 FR-D2-20 | Yes | T317, T320, T324 | |
| 005 FR-D2-23 | Partly | T320, T325 | No task for the edit form without a photo (H4) |
| 005 FR-D2-24 | Yes | T320, T323, T326 | |
| 005 FR-D3-21 | Yes | T321, T326 | |
| 005 FR-D3-22 | Yes | T321 | |
| 005 FR-D6-06 (header) | Yes | T322, T324 | |
| 005 SC-007 (170 screenshots) | Yes | T329 (with T294, T312) | H3 |
| 005 SC-008 (photo frame) | Yes | T329 | |
| 005 SC-010 | Yes | T321 | |

**Constrained-Field Coverage:**

| Field (`Entity.field`) | Canonical Location | Implementing Task IDs | Coverage / Consistency Notes |
|---|---|---|---|
| `DishPhoto.id` | 004 data-model.md:40, 95 | T285 (cited) | Matches: `AUTOINCREMENT`, tested in T279 |
| `DishPhoto.type` | 004 data-model.md:41, 96 | T285 (cited) | Matches: jpeg, png or webp only; T279 refuses `image/gif` |
| `DishPhoto.bytes` | 004 data-model.md:42, 97 | T285 (cited) | Matches: 1 to 1,048,576 bytes in T279, T280 and T287 |
| `Dish.photoId` | 004 data-model.md:46, 76 | T285 (cited) | Matches: nullable foreign key, tested in T279 |
| `DishChange.field` | 004 data-model.md:49–53, 111 | none cited (T285 says "'photo' in its CHECK") | H5 |
| Order count (memory, not a table) | 001 data-model.md:87–99 | T307 (cites the section) | Matches: a time counts while `now - t < 15 min`; T303 checks 14:59.999 and 15:00 |

## Constitution Alignment Issues

- **C1 (baseline, done gate):** the order limit has no recorded approval.
- **C2 (III, privacy):** the raw network address is kept in memory, and the specs don't say whether that counts as storing it.
- **C3 (IV, no-library):** `mermaid-cli` isn't in any Complexity Tracking table.

Checked and fine for privacy and no-library:

- Photos come only from `/photos/{id}` on Mesa Tica's own server.
- The browser makes photos smaller with `createImageBitmap` and `<canvas>`, so there is no image library. Redrawing a photo also removes where a phone photo was taken.
- The CSP `img-src 'self' blob:` loads nothing from other sites, the tracking page included.
- Lazy loading uses the browser's own `loading` attribute.
- The order count is a plain `Map`.
- `dependencies` stays empty, and no new devDependency is added.
- The log line stays `method route-pattern status`.
- Every photo's text is the dish name, as constitution 1.5.0 requires. The placeholder is not a photo, so hiding it from screen readers is fine.

## Unmapped Tasks

These tasks support the work but don't map to a requirement. None of them is a problem:

- T292 and T310: diagram updates (see C3).
- T293 and T311: quickstart rows.
- T297: the Railway deploy check for M6.
- T316: the starting-point check.

T302 (test helper), T305 (placeholder icon) and T298 (aligning 004's documents) support FR-A3-28 and FR-A1-12.

## Metrics

- Total requirements in scope: 46 (001: 13, 004: 17, 005: 16)
- Total tasks in scope: 55 (T278 to T332)
- Coverage: 100% have at least one task (FR-D2-23 only partly, H4)
- Ambiguity count: 3 (H1, M1, M2)
- Duplication count: 1 (D1)
- Critical issues: 3 (C1, C2, C3)
- Total findings: 18 (3 critical, 5 high, 4 medium, 6 low)

## Next Actions

- Resolve C1 to C3 before `/speckit-implement` on any iteration 2 task. C1 and C2 are one decision for Ian: approve the order limit, and say how the address is held. C3 needs one Complexity Tracking row and Ian's approval.
- Fix H3 before anyone runs T282 or T299. As written, they would undo the registry that is already right.
- Edit the task lists by hand for H2 (add 004 `plan.md` and `data-model.md` to T298), H5 (cite `DishChange.field` in T285) and M3 (write "Ian approves" in T312 and T330).
- Decide in the specs for H1, H4, M1 and M2, then run `/speckit-specify` or edit by hand, and adjust T303, T308 and T320 to match.
- The LOW items can wait.

Would you like me to suggest concrete remediation edits for the top 8 issues (C1 to C3, H1 to H5)?

## What happened to each finding

- **C1, C2, C3, H1**: fixed by this run's earlier commits.
- **H2**: mostly fixed by the build already. T298 had updated 004 `plan.md` (principle V) and `data-model.md` (Seed data), but only T299's note said so. T298's own list now names both files. One line still disagreed: 004 research R16's known limit said the `alt` text shows when a photo can't load. It now says 001's placeholder takes its place, as the code does.
- **H3**: partly fixed by the build already. T282 and T299 were done as checks, with no rows added again. T294 still said 19 menu states and 166 screenshots. It now says 21 and 170, and it can pass with the rows 005 T329 adds.
- **H4**: still open, so fixed by narrowing FR-D2-23 (005 spec and `contracts/tokens-and-parts.md`). The placeholder is on the menu card only. The edit form shows "No photo" with no frame, which is what 004 T289's code already does. New task 005 T335 adds that check to the `FR-D2-23` browser test. With no code to change, the check passed when first run.
- **H5**: still open, so fixed in the text. T285 now cites `DishChange.field` (Migration step 4, `'photo'` added). The code and T279's test already had it.
- **M1, M2, M3, M4, D1, L1, L2, L3, L4, L5**: left as they are.
