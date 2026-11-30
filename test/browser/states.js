// The States registry (005 data-model.md, contracts/browser-checks.md). Imported by both
// node --test and playwright test. 002 to 004 add their pages' rows.
const menu = (state, key = false) => ({ page: 'menu', state, key });

// In the order of the 001 spec's Screen States table.
export const STATES = [
  menu('Loading'),
  menu('Menu error'),
  menu('No dishes'),
  menu('Open', true),
  menu('Closed'),
  menu('No matches'),
  menu('Sold out dish'),
  menu('Low stock'),
  menu('Contains nuts'),
  menu('Empty cart'),
  menu('Quantity refused'),
  menu('Submitting'),
  menu('Not confirmed yet'),
  menu('Menu changed (conflict)'),
  menu('Refused: closed'),
  menu('Confirmed'),
  menu('Last order kept'),
  menu('Copy failed'),
];

export const WIDTHS = [1280, 390];
export const MOMENT = '2026-11-30T17:30:00Z'; // open, Monday 11:30 Costa Rica
export const CLOSED_MOMENT = '2026-12-01T03:30:00Z'; // closed, opens tomorrow 10:00
