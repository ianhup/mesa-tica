// StaffPage: the only staff module that touches document and fetch (002 plan, Class to module map).
// Text always goes in as text nodes, never as HTML.
import { formatColones } from './format.js';

const $ = (id) => document.getElementById(id);

// el('p', { class: 'x', hidden: true }, 'text', child) → element. false and null attributes are left out.
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.filter((c) => c != null && c !== false));
  return e;
}

const announce = (text) => ($('announce').textContent = text);
const alertText = (text) => ($('alert').textContent = text);

const POLL_MS = 2000;
const TIMEOUT_MS = 5000; // a poll or a save with no answer by then has failed (research R9)
const COLUMNS = ['Received', 'Preparing', 'Ready'];

const WRONG = 'Wrong username or password';
const TOO_MANY = 'Too many tries. Wait 15 minutes.';
const ENDED = 'Your sign-in ended. Sign in again.';
const SIGNED_OUT = 'You signed out.';
const NOT_SAVED = 'Not saved. Check the connection.';

let filter = 'active';
let generation = 0; // bumped by every new poll and by sign-out; older answers are dropped
let timer = null;
let lastLabel = null; // "Last update" of the last good answer
let stale = false;
let known = null; // order numbers in the last answer for this filter, to announce new ones

// --- Sign in and out ---

function showSignIn(text, kind) {
  generation++;
  clearTimeout(timer);
  if ($('panel').open) $('panel').close();
  if ($('problems-panel').open) $('problems-panel').close();
  $('board').hidden = true;
  $('staff-nav').hidden = true;
  $('orders').replaceChildren();
  $('sign-in').hidden = false;
  const msg = $('sign-in-message');
  msg.hidden = !text;
  msg.textContent = text ?? '';
  if (kind) msg.dataset.kind = kind;
  if (text) $('sign-in-heading').focus();
}

function showBoard() {
  $('sign-in').hidden = true;
  $('board').hidden = false;
  $('staff-nav').hidden = false;
  $('fresh').hidden = true;
  $('stale').hidden = true;
  stale = false;
  lastLabel = null;
  known = null;
  openProblems = null;
  setFilter('active');
  $('orders').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading orders…'));
  poll();
}

let signingIn = false;
$('sign-in-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (signingIn) return;
  signingIn = true;
  const button = $('sign-in-button');
  button.dataset.busy = '';
  const refused = (text, kind = 'error') => {
    const msg = $('sign-in-message');
    msg.textContent = text;
    msg.dataset.kind = kind;
    msg.hidden = false;
    alertText(text);
  };
  try {
    const res = await fetch('/api/staff/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('username').value, password: $('password').value }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 200) {
      $('password').value = '';
      $('sign-in-message').hidden = true;
      showBoard();
      $('board-heading').focus();
    } else if (res.status === 401) {
      $('password').value = '';
      refused(WRONG);
      $('password').focus();
    } else if (res.status === 429) {
      refused(TOO_MANY, 'warning');
    } else {
      refused(NOT_SAVED);
    }
  } catch {
    refused(NOT_SAVED);
  } finally {
    signingIn = false;
    delete button.dataset.busy;
  }
});

$('sign-out').addEventListener('click', async () => {
  try {
    const res = await fetch('/api/staff/sign-out', { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status !== 204) throw new Error(res.status);
  } catch {
    return alertText(NOT_SAVED);
  }
  showSignIn(SIGNED_OUT, 'success');
});

// --- Filters ---

function setFilter(name) {
  filter = name;
  for (const b of document.querySelectorAll('.board-tools .filter')) {
    b.setAttribute('aria-pressed', String(b.dataset.filter === name));
  }
}

for (const b of document.querySelectorAll('.board-tools .filter')) {
  b.addEventListener('click', () => {
    if (filter === b.dataset.filter) return;
    setFilter(b.dataset.filter);
    known = null;
    poll();
  });
}

// --- Polling (research R9): every 2 s after the last answer, kept board when one fails ---

async function poll() {
  clearTimeout(timer);
  const mine = ++generation;
  const asked = filter;
  let board = null;
  let signedOut = false;
  try {
    const res = await fetch(`/api/staff/orders?filter=${asked}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 401) signedOut = true;
    else if (res.ok) board = await res.json();
  } catch {
    board = null;
  }
  if (mine !== generation) return; // a newer poll or a sign-out took over
  if (signedOut) return showSignIn(ENDED, 'info');
  if (board) showOrders(board);
  else if (!stale) {
    stale = true;
    const text = lastLabel ? `Updates stopped. Last update ${lastLabel}` : 'Updates stopped.';
    $('stale').textContent = text;
    $('stale').hidden = false;
    announce(text);
  }
  timer = setTimeout(poll, POLL_MS);
}

function showOrders(board) {
  const said = [];
  if (stale) {
    stale = false;
    $('stale').hidden = true;
    said.push('Updates are back.');
  }
  const numbers = board.orders.map((o) => o.number);
  const added = known ? numbers.filter((n) => !known.has(n)) : [];
  known = new Set(numbers);
  if (added.length === 1) said.push(`New order #${added[0]}`);
  else if (added.length > 1) said.push(`New orders ${added.map((n) => `#${n}`).join(', ')}`);
  const badgeChange = showBadge(board.openProblems);
  if (badgeChange) said.push(badgeChange);
  if (said.length) announce(said.join(' '));

  lastLabel = board.updated.label;
  $('fresh').textContent = `Last update ${lastLabel}`;
  $('fresh').hidden = false;
  // The cards are drawn again on every poll; a focused card keeps its focus.
  const focused = document.activeElement?.closest('.open-order')?.dataset.number;
  $('orders').replaceChildren(...(board.filter === 'active' ? columns(board.orders) : list(board)));
  if (focused) opener(focused)?.focus();
}

const statusLabel = (status) => el('span', { class: 'status', 'data-status': status }, status);
const opener = (number) => document.querySelector(`.open-order[data-number="${number}"]`);

function orderCard(o) {
  return el('li', {},
    el('article', { class: 'card order-card' },
      el('div', { class: 'order-head' },
        el('h3', { class: 'order-number' },
          el('button', { class: 'open-order', type: 'button', 'data-number': o.number, 'aria-haspopup': 'dialog' }, `#${o.number}`)),
        statusLabel(o.status)),
      el('p', { class: 'placed' }, 'Placed ', el('time', { datetime: o.placed.at }, o.placed.label)),
      el('ul', { class: 'lines' }, ...o.lines.map((l) => el('li', {}, `${l.quantity} × ${l.dishName}`))),
      el('p', { class: 'order-total' }, 'Total ', el('span', { class: 'price' }, formatColones(o.total))),
      pickedUp(o)));
}

// The customer's "I got it" tap (FR-B4-01); the status stays as staff set it.
const pickedUp = (o) =>
  o.customerConfirmed &&
  el('p', { class: 'picked-up' }, 'Customer says picked up, ', el('time', { datetime: o.customerConfirmed.at }, o.customerConfirmed.label));

function columns(orders) {
  return [el('div', { class: 'columns' }, ...COLUMNS.map((status) => {
    const mine = orders.filter((o) => o.status === status);
    return el('section', { class: 'column' },
      el('h2', {}, statusLabel(status), el('span', { class: 'column-count' }, ` · ${mine.length}`)),
      mine.length
        ? el('ul', { class: 'order-list' }, ...mine.map(orderCard))
        : el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, `No orders ${status}`)));
  }))];
}

const FILTER_NAMES = { collected: 'Collected', cancelled: 'Cancelled', all: 'All' };

function list(board) {
  const name = FILTER_NAMES[board.filter];
  return [
    el('h2', { class: 'vh' }, `${name} orders`),
    board.orders.length
      ? el('ul', { class: 'order-list order-grid' }, ...board.orders.map(orderCard))
      : el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, board.filter === 'all' ? 'No orders today' : `No ${name} orders`)),
  ];
}

// --- The opened order (B2): a modal panel, polled every 2 s like the board ---

let opened = null; // number of the open order
let shown = null; // the order answer on screen
let panelTimer = null;
let panelGeneration = 0;

$('orders').addEventListener('click', (event) => {
  const button = event.target.closest('.open-order');
  if (button) openOrder(Number(button.dataset.number));
});

// Opened from the problems list, the order goes back to that list's Open order; else to its card.
const problemOpener = (number) => document.querySelector(`#problems-list [data-action="open"][data-number="${number}"]`);

function openOrder(number) {
  opened = number;
  shown = null;
  $('panel-heading').textContent = `Order #${number}`;
  $('panel-status').replaceChildren();
  $('panel-details').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading order…'));
  $('panel-moves').replaceChildren();
  $('panel').showModal();
  pollOrder();
}

$('panel-back').addEventListener('click', () => $('panel').close());
$('panel').addEventListener('close', () => {
  const number = opened;
  opened = null;
  panelGeneration++;
  clearTimeout(panelTimer);
  // The typed reason is kept only while the order stays open (FR-B3-12).
  cancelling = false;
  $('cancel-form').hidden = true;
  $('cancel-reason').value = '';
  updateCount();
  hideMessage();
  if ($('problems-panel').open) (problemOpener(number) ?? $('problems-heading')).focus();
  else opener(number)?.focus();
});

async function pollOrder() {
  clearTimeout(panelTimer);
  const mine = ++panelGeneration;
  let order = null;
  let signedOut = false;
  try {
    const res = await fetch(`/api/staff/orders/${opened}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 401) signedOut = true;
    else if (res.ok) order = await res.json();
  } catch {
    // Kept as shown; the board's own poll says when updates stopped.
  }
  if (mine !== panelGeneration) return; // closed, or a newer request took over
  if (signedOut) return showSignIn(ENDED, 'info');
  if (order && !sending) showOrder(order); // a move on its way draws its own answer
  panelTimer = setTimeout(pollOrder, POLL_MS);
}

// Draws the order only when it changed, so a poll with nothing new leaves the panel alone.
function showOrder(o) {
  if (shown && JSON.stringify(shown) === JSON.stringify(o)) return;
  if (shown?.status !== o.status) $('panel-status').replaceChildren(statusLabel(o.status));
  shown = o;
  const cancel = o.status === 'Cancelled' && o.history.findLast((h) => h.toStatus === 'Cancelled');
  $('panel-details').replaceChildren(...[
    el('ul', { class: 'panel-lines' }, ...o.lines.map((l) =>
      el('li', {},
        el('span', { class: 'line-name' }, `${l.quantity} × ${l.dishName}`), ' ',
        el('span', { class: 'line-each' }, `${formatColones(l.price)} each`), ' ',
        el('span', { class: 'line-subtotal price' }, formatColones(l.subtotal))))),
    el('p', { class: 'panel-total' }, 'Total ', el('span', { class: 'price' }, formatColones(o.total))),
    pickedUp(o),
    o.status === 'Cancelled' && el('blockquote', { class: 'reason' }, o.cancellationReason),
    cancel && el('p', { class: 'cancelled-by' }, `Cancelled by ${cancel.employee} at ${cancel.time.label}`),
    el('h3', { class: 'history-heading' }, 'History'),
    el('ol', { class: 'history' },
      el('li', {}, `Placed ${o.placed.label}`),
      ...o.history.map((h) => el('li', {}, `${h.fromStatus} → ${h.toStatus}, ${h.employee}, ${h.time.label}`))),
    o.notes.length > 0 && el('h3', { class: 'history-heading' }, 'Problem note'),
    o.notes.length > 0 && el('ul', { class: 'notes' }, ...o.notes.map((n) =>
      el('li', {},
        el('p', { class: 'note-text' }, n.text), ' ',
        el('p', { class: 'note-meta' }, `Sent ${n.sent.label}. `,
          n.handled ? `Handled by ${n.handledBy} at ${n.handledTime.label}.` : 'Not handled yet.')))),
  ].filter(Boolean));
  drawMoves();
}

// --- Moves (B3): the order's allowed moves, the collect question and the cancel form ---

const MOVE_TEXT = { Preparing: 'Start preparing', Ready: 'Mark ready', Collected: 'Mark collected', Cancelled: 'Cancel' };
let cancelling = false; // the cancel form shows in place of the moves
let sending = false; // a move is on its way: one at a time, so a double press can't conflict with itself

const moveEl = (to) => document.querySelector(`#panel-moves .move[data-to="${to}"]`);
const updateCount = () => ($('cancel-count').textContent = `${$('cancel-reason').value.length} / 200`);

function tell(text) {
  $('panel-message').textContent = text;
  $('panel-message').hidden = false;
  alertText(text);
}
const hideMessage = () => ($('panel-message').hidden = true);

function drawMoves() {
  if (!shown.moves.includes('Cancelled')) cancelling = false;
  $('cancel-form').hidden = !cancelling;
  const focused = document.activeElement?.closest('#panel-moves .move')?.dataset.to;
  $('panel-moves').replaceChildren(...(cancelling ? [] : shown.moves.map((to) =>
    el('button', { class: `btn ${to === 'Cancelled' ? 'btn-secondary' : 'btn-primary'} move`, type: 'button', 'data-to': to },
      el('span', { class: 'idle' }, MOVE_TEXT[to]),
      el('span', { class: 'busy' }, 'Saving…')))));
  if (focused) moveEl(focused)?.focus();
}

$('panel-moves').addEventListener('click', (event) => {
  const button = event.target.closest('.move');
  if (!button || sending) return;
  const to = button.dataset.to;
  hideMessage();
  if (to === 'Cancelled') {
    cancelling = true;
    drawMoves();
    updateCount();
    $('cancel-reason').focus();
  } else if (to === 'Collected') {
    $('collect-heading').textContent = `Mark #${opened} collected?`;
    $('collect-confirm').returnValue = '';
    $('collect-confirm').showModal();
  } else {
    send(to, button);
  }
});

// Escape and Go back close with no 'confirm' and send nothing (005 research R6).
$('collect-confirm').addEventListener('close', () => {
  if ($('collect-confirm').returnValue === 'confirm' && moveEl('Collected')) send('Collected', moveEl('Collected'));
  else moveEl('Collected')?.focus();
});

$('cancel-reason').addEventListener('input', updateCount);
$('cancel-form').addEventListener('submit', (event) => {
  event.preventDefault();
  send('Cancelled', $('confirm-cancel'));
});
$('keep-order').addEventListener('click', () => {
  cancelling = false;
  hideMessage();
  drawMoves();
  moveEl('Cancelled')?.focus();
});

function refusalText(r) {
  if (r.reason === 'not_allowed') return `Move it to ${r.next} first`;
  if (r.reason === 'reason_required') return 'Enter a reason';
  if (r.reason === 'reason_too_long') return 'Use 200 characters or fewer';
  if (r.reason === 'final') return `This order is ${shown.status}. It can't change.`;
  return NOT_SAVED;
}

function conflictText(o) {
  const last = o.history.at(-1);
  return last ? `${last.employee} changed this order to ${last.toStatus} at ${last.time.label}` : `This order is now ${o.status}.`;
}

// Sends one move on the version on screen. Never resent on its own (FR-B3-10).
async function send(to, button) {
  if (sending) return;
  sending = true;
  const number = opened;
  button.dataset.busy = '';
  const controls = [...document.querySelectorAll('#panel-moves button'), $('confirm-cancel')];
  for (const b of controls) b.disabled = true;
  let res = null;
  let body = null;
  try {
    res = await fetch(`/api/staff/orders/${number}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: shown.version, to, ...(to === 'Cancelled' ? { reason: $('cancel-reason').value } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await res.json();
  } catch {
    res = null; // no answer, too late, or not JSON: nothing was saved as far as the page knows
  }
  sending = false;
  delete button.dataset.busy;
  for (const b of controls) b.disabled = false;
  if (opened !== number) return; // the panel was closed meanwhile
  if (res?.status === 200) {
    cancelling = false;
    $('cancel-reason').value = '';
    showOrder(body);
    announce(`Order #${number} is now ${body.status}`);
    (document.querySelector('#panel-moves .move') ?? $('panel-heading')).focus();
  } else if (res?.status === 409) {
    showOrder(body.order); // the typed reason stays in its field
    tell(conflictText(body.order));
  } else if (res?.status === 422) {
    tell(refusalText(body));
  } else if (res?.status === 401) {
    showSignIn(ENDED, 'info');
  } else {
    tell(NOT_SAVED); // FR-B3-14: the panel stays as it was
  }
}

// --- Problems (B4): the badge from each board poll, and the list in its own panel, polled every 2 s ---

let openProblems = null; // the badge count in the last board answer
let problemNotes = []; // the server's unhandled notes on screen
let problemsDrawn = null; // what was drawn, so a poll with nothing new leaves the list alone
let problemsTimer = null;
let problemsGeneration = 0;
let marking = false; // a Mark handled is on its way: one at a time
const takenFirst = new Map(); // note id → { note, text }: "already handled" stays by its note until the list closes

const problemsText = (n) => (n === 0 ? 'No open problems' : n === 1 ? '1 open problem' : `${n} open problems`);

// Shows n on the badge (no number at 0) and returns what to announce when it changed (FR-AX-02).
function showBadge(n) {
  const badge = $('problems-badge');
  badge.textContent = n ? String(n) : '';
  badge.hidden = !n;
  const changed = openProblems !== null && n !== openProblems;
  openProblems = n;
  return changed ? problemsText(n) : null;
}

$('problems').addEventListener('click', () => {
  takenFirst.clear();
  problemNotes = [];
  problemsDrawn = null;
  $('problems-list').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading problems…'));
  $('problems-panel').showModal();
  pollProblems();
});
$('problems-back').addEventListener('click', () => $('problems-panel').close());
$('problems-panel').addEventListener('close', () => {
  problemsGeneration++;
  clearTimeout(problemsTimer);
  takenFirst.clear();
  if (!$('board').hidden) $('problems').focus();
});

async function pollProblems() {
  clearTimeout(problemsTimer);
  const mine = ++problemsGeneration;
  let list = null;
  let signedOut = false;
  try {
    const res = await fetch('/api/staff/problems', { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 401) signedOut = true;
    else if (res.ok) list = await res.json();
  } catch {
    // Kept as shown; the board's own poll says when updates stopped.
  }
  if (mine !== problemsGeneration) return; // closed, or a newer request took over
  if (signedOut) return showSignIn(ENDED, 'info');
  if (list && !marking) showProblems(list.notes);
  problemsTimer = setTimeout(pollProblems, POLL_MS);
}

// Draws the notes, oldest first, with any "already handled" note kept in its place.
function showProblems(notes) {
  problemNotes = notes;
  const ids = new Set(notes.map((n) => n.id));
  const all = [...notes, ...[...takenFirst.values()].map((t) => t.note).filter((n) => !ids.has(n.id))]
    .sort((a, b) => a.sent.at.localeCompare(b.sent.at) || a.id - b.id);
  const drawn = JSON.stringify([all, [...takenFirst]]);
  if (drawn === problemsDrawn) return;
  problemsDrawn = drawn;
  const focused = document.activeElement?.closest('#problems-list button');
  const keep = focused && `.note-row[data-id="${focused.closest('.note-row').dataset.id}"] [data-action="${focused.dataset.action}"]`;
  $('problems-list').replaceChildren(all.length
    ? el('ul', { class: 'note-list' }, ...all.map(noteRow))
    : el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, 'No open problems')));
  if (focused) ($('problems-list').querySelector(keep) ?? $('problems-heading')).focus();
}

function noteRow(n) {
  const heading = `note-${n.id}`;
  const taken = takenFirst.get(n.id)?.text;
  return el('li', { class: 'note-row', 'data-id': n.id },
    el('article', { class: 'card note', 'aria-labelledby': heading },
      el('div', { class: 'note-head' },
        el('h3', { id: heading }, `#${n.orderNumber}`),
        el('p', { class: 'sent' }, 'Sent ', el('time', { datetime: n.sent.at }, n.sent.label))),
      el('p', { class: 'note-text' }, n.text),
      taken && el('div', { class: 'msg', 'data-kind': 'warning' }, taken),
      el('div', { class: 'note-actions' },
        el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'open', 'data-number': n.orderNumber, 'aria-describedby': heading, 'aria-haspopup': 'dialog' }, 'Open order'),
        !taken && el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'handle', 'aria-describedby': heading },
          el('span', { class: 'idle' }, 'Mark handled'),
          el('span', { class: 'busy' }, 'Saving…')))));
}

$('problems-list').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.action === 'open') openOrder(Number(button.dataset.number));
  else if (button?.dataset.action === 'handle') markHandled(Number(button.closest('.note-row').dataset.id), button);
});

// Sends one Mark handled. A failure leaves the note, its button and the badge as they were (FR-B3-14).
async function markHandled(id, button) {
  if (marking) return;
  marking = true;
  button.dataset.busy = '';
  const buttons = [...document.querySelectorAll('#problems-list [data-action="handle"]')];
  for (const b of buttons) b.disabled = true;
  let res = null;
  let body = null;
  try {
    res = await fetch(`/api/staff/problems/${id}/handled`, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    body = await res.json();
  } catch {
    res = null; // no answer, too late, or not JSON: nothing was saved as far as the page knows
  }
  marking = false;
  delete button.dataset.busy;
  for (const b of buttons) b.disabled = false;
  if (!$('problems-panel').open) return;
  const note = problemNotes.find((n) => n.id === id);
  if (res?.status === 200) {
    const next = problemNotes[problemNotes.indexOf(note) + 1];
    showProblems(problemNotes.filter((n) => n.id !== id));
    announce(`Note on #${note.orderNumber} marked handled`);
    ($('problems-list').querySelector(`.note-row[data-id="${next?.id}"] [data-action="handle"]`) ?? $('problems-heading')).focus();
  } else if (res?.status === 409) {
    const text = `${body.handledBy} already handled this at ${body.handledTime.label}`;
    takenFirst.set(id, { note, text });
    showProblems(problemNotes);
    alertText(text);
    $('problems-list').querySelector(`.note-row[data-id="${id}"] [data-action="open"]`)?.focus();
  } else if (res?.status === 401) {
    showSignIn(ENDED, 'info');
  } else {
    alertText(NOT_SAVED);
  }
}

// --- Start: a live sign-in goes straight to the board ---

(async () => {
  try {
    const res = await fetch('/api/staff/orders?filter=active', { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok && $('board').hidden && !signingIn) showBoard();
  } catch {
    // Not reachable: the sign-in form stays.
  }
})();
