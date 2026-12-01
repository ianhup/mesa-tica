// The States registry (005 data-model.md, contracts/browser-checks.md). Imported by both
// node --test and playwright test. 002 to 004 add their pages' rows.
const menu = (state, key = false) => ({ page: 'menu', state, key });
const tracking = (state, key = false) => ({ page: 'tracking', state, key });
const staff = (state, key = false) => ({ page: 'staff', state, key });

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
  // In the order of the 003 spec's Screen States table.
  tracking('Loading'),
  tracking("Can't load"),
  tracking('Link not valid'),
  tracking('Received', true),
  tracking('Preparing'),
  tracking('Ready', true),
  tracking('Ready, tapped'),
  tracking('Collected'),
  tracking('Cancelled', true),
  tracking('Stale'),
  tracking('Note form'),
  tracking('Note refused'),
  tracking('Not sent'),
  tracking('Note sent'),
  tracking('Note seen'),
  tracking('Note window closed'),
  // In the order of the 002 spec's Screen States table.
  staff('Sign in'),
  staff('Sign-in refused'),
  staff('Too many tries'),
  staff('Sign-in ended'),
  staff('Signed out'),
  staff('Loading'),
  staff('Board', true),
  staff('Empty column'),
  staff('Empty filter'),
  staff('Stale'),
  staff('Order open'),
  staff('Ready', true),
  staff('Collected'),
  staff('Cancelled', true),
  staff('Collect confirm'),
  staff('Cancel form'),
  staff('Change refused'),
  staff('Conflict'),
  staff('Problems list'),
  staff('No problems'),
  staff('Note already handled'),
];

export const WIDTHS = [1280, 390];
export const MOMENT = '2026-11-30T17:30:00Z'; // open, Monday 11:30 Costa Rica
export const CLOSED_MOMENT = '2026-12-01T03:30:00Z'; // closed, opens tomorrow 10:00
