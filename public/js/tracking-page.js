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
let drawnStatus = null; // the status on screen, so only a real change fades the label in

function showBlock(kind, ...children) {
  const role = kind === 'loading' ? 'status' : 'alert';
  $('view').replaceChildren(el('div', { class: 'block', 'data-kind': kind, role }, ...children));
}

const showNotValid = () =>
  showBlock('error', el('p', {}, 'This link is not valid'), el('p', {}, 'Check that you opened the whole link from your order confirmation.'));

// The words and time line for each status (FR-C3-01, contracts/tracking-api.md "What the page shows").
const STATUS = {
  Received: { words: 'The restaurant has your order and will start it soon', since: (o) => `Placed ${o.placed.label}` },
  Preparing: { words: 'The kitchen is working on your meal', since: (o) => `Preparing since ${o.statusTime.label}` },
  Ready: { words: 'Your order is ready for pickup', since: (o) => `Ready since ${o.statusTime.label}` },
  Collected: { words: 'You picked up your order. Enjoy your meal', since: (o) => `Collected at ${o.statusTime.label}` },
  Cancelled: { words: 'The restaurant cancelled your order', since: (o) => `Cancelled at ${o.statusTime.label}` },
};
const STEPS = ['Received', 'Preparing', 'Ready', 'Collected'];
const STEP_STATE = { done: 'done', current: 'current step', todo: 'to come' };

// Received to Collected, none on Cancelled; every step done once Collected. A screen reader reads
// "Step 2 of 4: Preparing, current step"; the word beside the icon is for the eye only.
function steps(status) {
  const at = STEPS.indexOf(status);
  if (at < 0) return null;
  return el('ol', { class: 'steps', 'aria-label': 'Progress' }, ...STEPS.map((name, i) => {
    const step = status === 'Collected' || i < at ? 'done' : i === at ? 'current' : 'todo';
    return el('li', { 'data-step': step, 'aria-current': step === 'current' && 'step' },
      el('span', { class: 'vh' }, `Step ${i + 1} of 4: ${name}, ${STEP_STATE[step]}`),
      el('span', { 'aria-hidden': 'true' }, name));
  }));
}

const NOT_SENT = 'Not sent. Try again.';
const thanksText = (o) => `Thanks. You said you got it at ${o.gotIt.label}. The restaurant will mark it collected.`;

let drawn = ''; // the answer last drawn, without checked: a check that changes nothing redraws nothing
let tapping = false;
let tapFailed = false; // the last "I got it" was not sent (FR-C4-06)

const NOTE_MAX = 200;
const SENT_MSG = 'Sent. The restaurant will look at it.';
const SEEN_MSG = 'The restaurant has seen your note';
let noteForm = null; // made once and moved between redraws, so typed text is never lost
let keptText = ''; // a refused note's text, kept on screen so it can be copied (spec edge case "midnight")
let sending = false;

const left = (n) => `${Math.max(0, NOTE_MAX - n)} character${NOTE_MAX - n === 1 ? '' : 's'} left`;

// The note form (FR-C5-02; research R10): a native form, label, textarea and the count.
function makeNoteForm() {
  const text = el('textarea', {
    id: 'note-text', name: 'text', maxlength: NOTE_MAX, rows: 3,
    'aria-describedby': 'note-count note-error', 'data-keep': 'note-text',
  });
  const count = el('p', { id: 'note-count', class: 'count' }, left(0));
  const error = el('p', { id: 'note-error', class: 'field-error', hidden: true });
  const failed = el('p', { class: 'msg', 'data-kind': 'error', hidden: true }); // NOT_SENT only while shown
  const form = el('form', { class: 'note-form', novalidate: true },
    el('div', { class: 'field' }, el('label', { for: 'note-text' }, 'What went wrong?'), text, count, error),
    failed,
    el('button', { class: 'btn btn-primary', type: 'submit', 'data-keep': 'note-send' }, 'Send'));
  text.addEventListener('input', () => (count.textContent = left(text.value.length)));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendNote();
  });
  return { form, text, count, error, failed };
}

function fieldError(words) {
  noteForm.error.textContent = words;
  noteForm.error.hidden = !words;
  if (words) noteForm.text.setAttribute('aria-invalid', 'true');
  else noteForm.text.removeAttribute('aria-invalid');
  alertText(words);
}

// The note card: the form while a note can be sent, the sent note and its state, or the contact
// once the window has closed (FR-C5-01, -06, -07, -11). Every note text goes in as text.
function noteCard(o) {
  // The field went away (the window closed, or a note came from another page) with text in it: keep it.
  if (noteForm && !o.noteOpen && noteForm.text.value.trim()) {
    keptText = noteForm.text.value;
    noteForm.text.value = '';
    noteForm.count.textContent = left(0);
  }
  const parts = [];
  if (o.note) {
    parts.push(
      el('p', { class: 'note-text' }, o.note.text),
      el('p', { class: 'sent' }, `Sent ${o.note.sent.label}`),
      el('p', { class: 'msg note-msg', 'data-kind': o.note.seen ? 'info' : 'success', tabindex: '-1', 'data-keep': 'note-msg' },
        o.note.seen ? SEEN_MSG : SENT_MSG));
  } else if (o.noteOpen) {
    noteForm ??= makeNoteForm();
    parts.push(noteForm.form);
  } else if (o.status === 'Collected' && o.contact) {
    parts.push(el('p', { class: 'contact' }, `To report a problem, contact the restaurant: ${o.contact}`));
  }
  if (keptText) parts.push(el('p', {}, 'Your note was not sent. You can copy it from here:'), el('blockquote', { class: 'kept' }, keptText));
  if (!parts.length) return null;
  return el('section', { class: 'card note-card', 'aria-labelledby': 'note-heading' },
    el('h2', { id: 'note-heading' }, o.note ? 'Your note' : 'Problem with your order?'), ...parts);
}

// "I got it" while it can be tapped, then the thanks line in its place (FR-C4-01, -04).
function confirmBlock(o) {
  if (o.status !== 'Ready') return [];
  if (o.gotIt) return [el('p', { class: 'msg thanks', 'data-kind': 'success', tabindex: '-1', 'data-keep': 'thanks' }, thanksText(o))];
  if (!o.canConfirm) return [];
  return [
    el('button', { class: 'btn btn-primary got-it', type: 'button', 'data-keep': 'got-it' }, 'I got it'),
    tapFailed && el('p', { class: 'msg', 'data-kind': 'error' }, NOT_SENT),
  ];
}

// Draws the order. Redraws only when something on it changed (or force), and puts focus back on
// the control or message that had it, so a check never takes focus away (FR-AX-01).
function render(o, force = false) {
  $('fresh').textContent = `Last checked ${o.checked.label}`;
  $('fresh').hidden = false;
  const key = JSON.stringify({ ...o, checked: null });
  if (key === drawn && !force) return;
  drawn = key;
  const keep = document.activeElement?.dataset?.keep;
  // The label fades in only when the status really changed (005 research R7).
  const changed = drawnStatus !== null && drawnStatus !== o.status;
  drawnStatus = o.status;

  const { words, since } = STATUS[o.status] ?? { words: '', since: () => '' };
  const ready = o.status === 'Ready' && [
    el('p', { class: 'order-number' }, `#${o.number}`),
    o.pickupInstructions && el('p', { class: 'instructions' }, o.pickupInstructions),
    el('p', { class: 'pay' }, `Pay at pickup: ${formatColones(o.total)}`),
  ];
  const cancelled = o.status === 'Cancelled' && [
    o.cancellationReason && el('blockquote', { class: 'reason' }, o.cancellationReason),
    o.contact && el('p', { class: 'contact' }, `Contact the restaurant: ${o.contact}`),
  ];
  const status = el('section', { class: 'card status-area', 'data-status': o.status, 'aria-labelledby': 'status-heading' },
    el('h2', { id: 'status-heading' },
      el('span', { class: 'vh' }, 'Status: '),
      el('span', { class: 'status status-lg', 'data-status': o.status, 'data-changed': changed }, o.status)),
    el('p', { class: 'out-of-date', hidden: !stale }, 'May be out of date'),
    el('p', { class: 'explain' }, words),
    el('p', { class: 'since' }, since(o)),
    ...(ready || []),
    ...confirmBlock(o),
    ...(cancelled || []),
    steps(o.status));

  const details = el('section', { class: 'card order', 'aria-labelledby': 'order-heading' },
    el('h2', { id: 'order-heading' }, `Order #${o.number}`),
    el('p', { class: 'placed' }, `Placed ${o.placed.label}`),
    el('ul', { class: 'lines' }, ...o.lines.map((l) => el('li', {}, `${l.quantity} × ${l.dishName}`))),
    el('p', { class: 'order-total' }, 'Total ', el('span', { class: 'price price-total' }, formatColones(o.total))));

  $('view').replaceChildren(...[status, details, noteCard(o)].filter(Boolean));
  if (keep) document.querySelector(`[data-keep="${keep}"]`)?.focus({ preventScroll: true });
}

// An answer from a tap or a note: drawn, but not a check, so "Last checked" and the warning stay
// as they are (contracts/tracking-api.md "How the page uses the answers"). Announces a new status.
function show(o) {
  const changed = o.status !== order.status ? `Your order is now ${o.status}.` : '';
  order = { ...o, checked: order.checked };
  render(order);
  return changed;
}

function stop() {
  stopped = true;
  clearTimeout(timer);
  order = null;
  $('stale').hidden = true;
  $('fresh').hidden = true;
  showNotValid();
}

// POST /api/track/<token>/<action> → { status, body }; status 0 for no answer.
async function post(action, value) {
  try {
    const res = await fetch(`/api/track/${token}/${action}`, {
      method: 'POST',
      headers: value === undefined ? {} : { 'Content-Type': 'application/json' },
      body: value === undefined ? undefined : JSON.stringify(value),
      signal: AbortSignal.timeout(LIMIT_MS),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

// The alert region says it again even when the text is the same.
function alertText(text) {
  $('alert').textContent = '';
  if (text) setTimeout(() => ($('alert').textContent = text), 50);
}

// "I got it" (FR-C4-02 to -06; research R10).
async function gotIt() {
  if (tapping || !order) return;
  tapping = true;
  const { status, body } = await post('got-it');
  tapping = false;
  if (!order) return;
  if (status === 404) return stop();
  if (status === 200 && body) {
    tapFailed = false;
    alertText('');
    show(body);
    announce(thanksText(order));
    document.querySelector('.thanks')?.focus();
  } else if (status === 422 && body?.tracking) {
    tapFailed = false;
    alertText('');
    says(show(body.tracking));
  } else {
    tapFailed = true;
    render(order, true);
    alertText(NOT_SENT);
  }
}

// Send (FR-C5-02 to -09; contracts/tracking-api.md "POST /api/track/{token}/note").
async function sendNote() {
  if (sending || !order) return;
  const { text, failed } = noteForm;
  const trimmed = text.value.trim();
  failed.hidden = true;
  failed.textContent = '';
  const problem = !trimmed ? 'Write what went wrong' : trimmed.length > NOTE_MAX ? 'Keep it under 200 characters' : '';
  if (problem) {
    fieldError(problem);
    return text.focus();
  }
  fieldError('');
  sending = true;
  const { status, body } = await post('note', { text: text.value });
  sending = false;
  if (!order) return;
  if (status === 404) return stop();
  if (status === 200 && body) {
    text.value = '';
    text.dispatchEvent(new Event('input'));
    keptText = '';
    alertText('');
    show(body);
    announce(body.note?.seen ? SEEN_MSG : SENT_MSG);
    document.querySelector('.note-msg')?.focus();
  } else if (status === 422 && body?.tracking) {
    keptText = text.value; // note_exists or note_closed: drawn below, with the text kept to copy
    text.value = '';
    text.dispatchEvent(new Event('input'));
    alertText('Your note was not sent.');
    says(show(body.tracking));
    render(order, true);
  } else if (status === 422 && body?.reason === 'note_too_long') {
    fieldError('Keep it under 200 characters');
  } else if (status === 422 && body?.reason === 'note_empty') {
    fieldError('Write what went wrong');
  } else {
    failed.textContent = NOT_SENT;
    failed.hidden = false;
    alertText(NOT_SENT);
  }
}

$('view').addEventListener('click', (e) => {
  if (e.target.closest('[data-keep="got-it"]')) gotIt();
});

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
  if (res?.status === 404) return stop();
  if (body) {
    const changed = order && body.status !== order.status ? `Your order is now ${body.status}.` : '';
    const seen = order && body.note?.seen && !order.note?.seen ? SEEN_MSG : '';
    order = body;
    failed = false;
    lastOkAt = Date.now();
    render(body); // the current order first, then the warning clears (FR-C2-06)
    says(changed, seen, setStale(false));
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
