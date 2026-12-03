# Screenshot Review

The review record for FR-D6-07 and FR-D6-09. Columns as in [data-model.md](data-model.md) "Review
record". Scroll, Text, Parts and Contrast are the four items of the visual checklist: no sideways
scrolling, no cut-off or overlapping text, shared parts used, contrast passed.

| Page | State | Width | Date | Reviewer | Scroll | Text | Parts | Contrast | Result | Image |
|---|---|---|---|---|---|---|---|---|---|---|
| menu | Loading | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Loading | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Menu error | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Menu error | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | No dishes | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | No dishes | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Open | 1280 | 2026-11-30 | Ian | pass | pass | pass | pass | pass | |
| menu | Open | 390 | 2026-11-30 | Ian | pass | pass | pass | pass | pass | |
| menu | Closed | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Closed | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | No matches | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | No matches | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Sold out dish | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Sold out dish | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Low stock | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Low stock | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Contains nuts | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Contains nuts | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Empty cart | 1280 | 2026-11-30 | Claude | pass | pass | fail | pass | fail | |
| menu | Empty cart | 390 | 2026-11-30 | Claude | pass | pass | fail | pass | fail | |
| menu | Quantity refused | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Quantity refused | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Submitting | 1280 | 2026-11-30 | Claude | pass | pass | fail | pass | fail | |
| menu | Submitting | 390 | 2026-11-30 | Claude | pass | pass | fail | pass | fail | |
| menu | Not confirmed yet | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Not confirmed yet | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Menu changed (conflict) | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Menu changed (conflict) | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Refused: closed | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Refused: closed | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Confirmed | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Confirmed | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Last order kept | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Last order kept | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Copy failed | 1280 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Copy failed | 390 | 2026-11-30 | Claude | pass | pass | pass | pass | pass | |
| menu | Open | 1280 | 2026-11-30 | Ian | pass | pass | pass | pass | approved | 7b83a21d67858497c848bbb01f3eaf843c713e9df480175aa8fba089d0e0f5de |
| menu | Open | 390 | 2026-11-30 | Ian | pass | pass | pass | pass | approved | 0562f7a449469f0efdd7bc9183893cac2e72b34d13f09eb4f09b6e64ae274890 |

## Notes

- Menu Open at 1280 and 390: approved by Ian on 2026-11-30 at 15:55, with the note "it looks
  good, I just think it needs a little work on design but that later". The design work is this
  feature's (005). The two reference images in `test/browser/menu-page.test.js-snapshots/` are
  byte for byte the screenshots he approved.
- The other 34 menu rows were checked by Claude (001 T060) and wait for Ian's own review. Scroll,
  Text and Contrast also pass `checkState` (axe-core, sideways scroll, cut-off text, overlap, 200%
  text) at both widths.
- Parts fails in two states, both waiting for 005: Empty cart ("Your cart is empty" in the cart is
  plain text, not the empty block: T260, T262) and Submitting (Place order is off with "Placing
  your order…" in a message, not the busy primary button: T242).
- Not judged in these rows, waiting for 005: the header band, the icons on messages, labels and
  the "Contains nuts" warning, and the final colors. T273 reviews every row again after 005.
