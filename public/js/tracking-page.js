// TrackingPage: the only tracking module that touches document and fetch (003 plan, Class to
// module map; research R5, R8, R10). Server text always goes in as text nodes, never as HTML.
import { formatColones } from './format.js';

const $ = (id) => document.getElementById(id);

// el('p', { class: 'x' }, 'text', child) → element. false and null attributes are left out.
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

const POLL_MS = 2000; // the next check starts this long after the last one ends
const LIMIT_MS = 5000; // a check with no answer by then has failed; also the stale age on return

// The token as it is in the path, never decoded (research R1). /track and /track/ give ''.
const token = location.pathname.replace(/^\/track\/?/, '');

let order = null; // the last order shown
let lastOkAt = null; // Date.now() of the last 200
let failed = false; // the last check failed
let sentAt = null; // Date.now() when the check in flight started; null when none is
let stopped = false; // after a 404
let timer = null;
let stale = false;

function showBlock(kind, ...children) {
  const role = kind === 'loading' ? 'status' : 'alert';
  $('view').replaceChildren(el('div', { class: 'block', 'data-kind': kind, role }, ...children));
}

const showNotValid = () =>
  showBlock('error', el('p', {}, 'This link is not valid'), el('p', {}, 'Check that you opened the whole link from your order confirmation.'));

function render(o) {
  const status = el('section', { class: 'card status-area', 'aria-labelledby': 'status-heading' },
    el('h2', { id: 'status-heading' },
      el('span', { class: 'vh' }, 'Status: '),
      el('span', { class: 'status status-lg', 'data-status': o.status }, o.status)),
    el('p', { class: 'out-of-date', hidden: !stale }, 'May be out of date'));

  const details = el('section', { class: 'card order', 'aria-labelledby': 'order-heading' },
    el('h2', { id: 'order-heading' }, `Order #${o.number}`),
    el('p', { class: 'placed' }, `Placed ${o.placed.label}`),
    el('ul', { class: 'lines' }, ...o.lines.map((l) => el('li', {}, `${l.quantity} × ${l.dishName}`))),
    el('p', { class: 'order-total' }, 'Total ', el('span', { class: 'price price-total' }, formatColones(o.total))));

  $('view').replaceChildren(status, details);
  $('fresh').textContent = `Last checked ${o.checked.label}`;
  $('fresh').hidden = false;
}

// Shows or clears "Updates unavailable" (FR-C2-05 to -07). Returns what to announce, or ''.
function setStale(on) {
  if (on === stale || !order) return '';
  stale = on;
  const text = `Updates unavailable. Last checked ${order.checked.label}`;
  $('stale').textContent = on ? text : '';
  $('stale').hidden = !on;
  const note = document.querySelector('.status-area .out-of-date');
  if (note) note.hidden = !on;
  return on ? text : 'Updates are back.';
}

function says(...parts) {
  const text = parts.filter(Boolean).join(' ');
  if (text) announce(text);
}

// One check at a time; the next starts POLL_MS after this one ends (research R5).
async function check() {
  if (stopped || sentAt !== null) return;
  clearTimeout(timer);
  sentAt = Date.now();
  let res = null;
  let body = null;
  try {
    res = await fetch(`/api/track/${token}`, { signal: AbortSignal.timeout(LIMIT_MS) });
    if (res.status === 200) body = await res.json();
  } catch {
    body = null;
  }
  sentAt = null;
  if (res?.status === 404) {
    stopped = true;
    order = null;
    $('stale').hidden = true;
    $('fresh').hidden = true;
    return showNotValid();
  }
  if (body) {
    const changed = order && body.status !== order.status ? `Your order is now ${body.status}.` : '';
    order = body;
    failed = false;
    lastOkAt = Date.now();
    render(body); // the current order first, then the warning clears (FR-C2-06)
    says(changed, setStale(false));
  } else {
    failed = true;
    if (order) says(setStale(true));
    else if (!document.querySelector('#view .cant-load')) {
      showBlock('error', el('p', { class: 'cant-load' }, "Can't load your order right now. Trying again."));
    }
  }
  timer = setTimeout(check, POLL_MS);
}

// In view: stale only for a failed check or one in flight too long, never for the time since
// the last good check alone (FR-C2-04).
setInterval(() => {
  if (failed || (sentAt !== null && Date.now() - sentAt > LIMIT_MS)) says(setStale(true));
}, 1000);

// Back from the background: stale at once when the last good check is too old, and check now (FR-C2-09).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || stopped) return;
  if (failed || (lastOkAt !== null && Date.now() - lastOkAt > LIMIT_MS)) says(setStale(true));
  check();
});

check();
