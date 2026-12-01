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
  if (said.length) announce(said.join(' '));

  lastLabel = board.updated.label;
  $('fresh').textContent = `Last update ${lastLabel}`;
  $('fresh').hidden = false;
  $('orders').replaceChildren(...(board.filter === 'active' ? columns(board.orders) : list(board)));
}

const statusLabel = (status) => el('span', { class: 'status', 'data-status': status }, status);

function orderCard(o) {
  return el('li', {},
    el('article', { class: 'card order-card' },
      el('div', { class: 'order-head' },
        el('h3', { class: 'order-number' }, `#${o.number}`),
        statusLabel(o.status)),
      el('p', { class: 'placed' }, 'Placed ', el('time', { datetime: o.placed.at }, o.placed.label)),
      el('ul', { class: 'lines' }, ...o.lines.map((l) => el('li', {}, `${l.quantity} × ${l.dishName}`))),
      el('p', { class: 'order-total' }, 'Total ', el('span', { class: 'price' }, formatColones(o.total)))));
}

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

// --- Start: a live sign-in goes straight to the board ---

(async () => {
  try {
    const res = await fetch('/api/staff/orders?filter=active', { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok && $('board').hidden && !signingIn) showBoard();
  } catch {
    // Not reachable: the sign-in form stays.
  }
})();
