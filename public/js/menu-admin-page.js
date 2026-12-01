// MenuAdminPage: the only menu admin module that touches document and fetch (004 plan, research R11, R13).
// Text always goes in as text nodes, never as HTML.
import { formatColones } from './format.js';
import { poll } from './poll.js';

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

const TIMEOUT_MS = 5000;
const NOT_SAVED = 'Not saved. Check the connection.';

let answer = null; // the last good list answer
let stale = false;
let stop = () => {};

// "27 Nov" from 'YYYY-MM-DD', with no time zone involved (research R10).
const dayLabel = (ymd) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${ymd}T00:00:00Z`));

// A 401 goes to the board's sign-in, which brings the browser back here (research R1).
function toSignIn() {
  stop();
  location.assign(answer ? '/staff#menu-ended' : '/staff#menu');
}

// --- The list, polled every 2 s (FR-M1-08, -09) ---

function start() {
  stop();
  answer = null;
  rowEls.clear();
  $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading the menu…'));
  stop = poll('/api/staff/menu', { onData: show, onStale: showStale, onSignedOut: toSignIn });
}

function showStale() {
  if (!answer) {
    const again = el('button', { class: 'btn btn-primary', type: 'button' }, 'Try again');
    again.addEventListener('click', start);
    $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'error', role: 'alert' }, el('p', {}, 'The menu could not load'), again));
    return;
  }
  if (stale) return;
  stale = true;
  const text = `Updates stopped. Last update ${answer.updated.label}`;
  $('stale').textContent = text;
  $('stale').hidden = false;
  announce(text);
}

function show(body) {
  answer = body;
  if (stale) {
    stale = false;
    $('stale').hidden = true;
    announce('Updates are back.');
  }
  $('fresh').textContent = `Last update ${body.updated.label}`;
  $('fresh').hidden = false;
  drawList();
}

// --- Rows and what each one is doing (research R5, R13) ---

// code → { ed, typed, step, error, note, saved, busy }. ed: { dish } freezes the row on the dish
// it showed when the employee started typing (its version and stock are what a save sends);
// polls never touch a frozen row. typed: the text in its fields. step: Back in stock asks how
// many. error: { field, text }. note: the text under the stock field. busy: the action saving.
const rows = new Map();
const rowState = (code) => rows.get(code) ?? rows.set(code, { typed: {} }).get(code);
const shownDish = (code) => rows.get(code)?.ed?.dish ?? answer.dishes.find((d) => d.code === code);

// code → { key, el }: a row is drawn again only when what it shows changed, so a poll leaves a
// row being typed in (and its focus and caret) alone.
const rowEls = new Map();

function drawList() {
  if (!answer.dishes.length) {
    rowEls.clear();
    const add = el('button', { class: 'btn btn-secondary', type: 'button' }, 'Add dish');
    $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, 'No dishes yet'), add));
    return;
  }
  let list = $('dishes').querySelector('ul.dish-list');
  if (!list) {
    rowEls.clear();
    list = el('ul', { class: 'dish-list' });
    $('dishes').replaceChildren(list);
  }
  const a = document.activeElement;
  const spot = a?.closest('.dish-row') && { code: a.closest('.dish-row').dataset.code, id: a.id, action: a.dataset.action };
  const els = answer.dishes.map((d) => {
    const st = rows.get(d.code) ?? {};
    const shown = st.ed?.dish ?? d;
    const key = JSON.stringify([shown, st.step, st.error, st.note, st.saved, st.busy]);
    let r = rowEls.get(d.code);
    if (!r || r.key !== key) rowEls.set(d.code, (r = { key, el: dishRow(shown, st) }));
    return r.el;
  });
  const keep = new Set(els);
  for (const old of [...list.children]) if (!keep.has(old)) old.remove();
  els.forEach((e, i) => {
    if (list.children[i] !== e) list.insertBefore(e, list.children[i] ?? null);
  });
  if (spot && !list.contains(a)) focusIn(spot.code, spot.id ? `#${spot.id}` : `[data-action="${spot.action}"]`);
}

function focusIn(code, selector) {
  const e = $('dishes').querySelector(`.dish-row[data-code="${code}"] ${selector}`);
  e?.focus();
  if (e?.tagName === 'INPUT') e.setSelectionRange(e.value.length, e.value.length);
}

// The dish label (data-model.md "Dish status shown to staff"). An ended dish shows only its
// sold-out text here; its end date says it ended.
function statusLabel(d) {
  if (!d.available) return ['marked', `Sold out · marked by staff · ${d.stock} left`];
  if (d.stock === 0) return ['sold-out', 'Sold out · 0 left'];
  return d.ended ? null : ['on-sale', `On sale · ${d.stock} left`];
}

function endDate(d) {
  if (d.endDate === null) return 'No end date';
  if (d.ended) return el('span', { class: 'dish-label', 'data-kind': 'ended' }, `Ended ${dayLabel(d.endDate)} · hidden from customers`);
  return `Ends ${dayLabel(d.endDate)}`;
}

const value = (label, ...content) => el('div', { class: 'value' }, el('dt', {}, label), el('dd', {}, ...content));

// A busy-able button. While its save runs it is off, and its "Saving…" says why (005 check 8).
function busyButton(idle, attrs, busy) {
  const id = `${attrs.id ?? attrs['data-action']}-busy-${attrs['data-code']}`;
  return el('button', { ...attrs, 'data-busy': busy, disabled: busy, 'aria-describedby': busy && id },
    el('span', { class: 'idle' }, idle), el('span', { class: 'busy', id }, 'Saving…'));
}

// A text field with its error under it, linked (FR-AX-02).
function stockInput(id, typed, error) {
  return el('input', {
    id, inputmode: 'numeric', autocomplete: 'off', value: typed,
    'aria-invalid': error ? 'true' : null, 'aria-describedby': error ? `${id}-error` : null,
  });
}
const fieldError = (id, error) => error && el('p', { class: 'field-error', id: `${id}-error` }, error);
const message = (cls, kind, text) => el('div', { class: `msg ${cls}`, 'data-kind': kind }, el('p', {}, text));

function dishRow(d, st) {
  const heading = `dish-${d.code}`;
  const label = statusLabel(d);
  const stockId = `stock-${d.code}`;
  const stepId = `step-${d.code}`;
  const toggle = d.available ? d.stock > 0 && 'Mark sold out' : 'Back in stock';
  const error = (field) => st.error?.field === field ? st.error.text : null;
  return el('li', { class: 'dish-row', 'data-code': d.code },
    el('article', { class: 'card dish-admin', 'aria-labelledby': heading },
      st.saved && message('row-msg', 'success', 'Saved'),
      el('div', { class: 'dish-main' },
        el('h2', { id: heading, class: 'dish-name' }, d.name),
        d.tags.length > 0 && el('ul', { class: 'tags', 'aria-label': 'Tags' }, ...d.tags.map((t) => el('li', {}, el('span', { class: 'tag' }, t)))),
        (d.containsNuts || label) && el('p', { class: 'labels' },
          d.containsNuts && el('span', { class: 'nuts' }, 'Contains nuts'),
          label && el('span', { class: 'dish-label', 'data-kind': label[0] }, label[1])),
        toggle && el('div', { class: 'row-actions' },
          busyButton(toggle, { class: 'btn btn-secondary', type: 'button', 'data-action': 'toggle', 'data-code': d.code }, st.busy === 'toggle'))),
      el('dl', { class: 'values' },
        value('Description', d.description),
        value('Ingredients', d.ingredients.join(', ')),
        value('Price', el('span', { class: 'price' }, formatColones(d.price))),
        el('div', { class: 'value' },
          el('dt', {}, el('label', { for: stockId }, 'Stock left')),
          el('dd', {},
            el('form', { class: 'stock-form', 'data-code': d.code },
              stockInput(stockId, st.typed?.stock ?? String(d.stock), error('stock')),
              busyButton('Save', { class: 'btn btn-secondary', type: 'submit', 'data-action': 'save-stock', 'data-code': d.code }, st.busy === 'stock')),
            fieldError(stockId, error('stock')),
            st.note && message('stock-note', st.note.kind, st.note.text))),
        value('End date', endDate(d))),
      st.step && el('form', { class: 'step', 'data-code': d.code },
        el('div', { class: 'field' },
          el('label', { for: stepId }, 'How many are left?'),
          stockInput(stepId, st.typed?.step ?? '', error('step')),
          fieldError(stepId, error('step'))),
        el('div', { class: 'actions' },
          busyButton('Save', { class: 'btn btn-primary', type: 'submit', 'data-action': 'save-step', 'data-code': d.code }, st.busy === 'step'),
          el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'step-cancel' }, 'Cancel')))));
}

// --- Row actions: one POST each (SC-008), never resent on their own ---

const ERRORS = {
  stock_format: 'Enter a whole number from 0 to 999',
  stock_required: 'How many are left? Enter a number from 1 to 999',
};
const STILL = 'Still marked sold out. Press Back in stock to sell it.';

$('dishes').addEventListener('input', (event) => {
  const form = event.target.closest('form.stock-form, form.step');
  if (!form) return;
  const code = form.dataset.code;
  const st = rowState(code);
  st.ed ??= { dish: shownDish(code) };
  st.typed[form.classList.contains('step') ? 'step' : 'stock'] = event.target.value;
});

$('dishes').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  const code = button?.closest('.dish-row')?.dataset.code;
  if (!code) return;
  const d = shownDish(code);
  const st = rowState(code);
  if (button.dataset.action === 'toggle') {
    if (d.available) return save(code, { available: false }, 'toggle');
    if (d.stock > 0) return save(code, { available: true }, 'toggle');
    st.ed ??= { dish: d };
    st.step = true;
    st.saved = false;
    drawList();
    focusIn(code, `#step-${code}`);
  } else if (button.dataset.action === 'step-cancel') {
    st.step = false;
    delete st.typed.step;
    if (st.error?.field === 'step') st.error = null;
    if (st.typed.stock === undefined) delete st.ed;
    drawList();
    focusIn(code, '[data-action="toggle"]');
  }
});

$('dishes').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const code = form.dataset.code;
  const typed = form.querySelector('input').value;
  if (form.classList.contains('step')) save(code, { available: true, stock: typed }, 'step');
  else save(code, { stock: typed }, 'stock');
});

// Sends one save on the version and stock the row showed (research R3, R5).
async function save(code, changes, action) {
  const st = rowState(code);
  if (st.busy) return;
  const shown = shownDish(code);
  const body = { version: shown.version, changes };
  if (Object.hasOwn(changes, 'stock')) body.stockSeen = shown.stock;
  Object.assign(st, { busy: action, saved: false, note: null, error: null });
  drawList();
  let res = null;
  let out = null;
  try {
    res = await fetch(`/api/staff/menu/${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    out = await res.json();
  } catch {
    res = null; // no answer, too late, or not JSON: nothing was saved as far as the page knows
  }
  st.busy = null;
  if (res?.status === 401) return toSignIn();
  const field = action === 'step' ? 'step' : 'stock';
  if (res?.status === 200) {
    answer.dishes = answer.dishes.map((d) => (d.code === code ? out : d));
    const still = Object.hasOwn(changes, 'stock') && out.stock > 0 && !out.available;
    rows.set(code, { typed: {}, saved: true, note: still ? { kind: 'info', text: STILL } : null });
    drawList();
    announce(still ? `Saved. ${STILL}` : 'Saved');
    focusIn(code, action === 'stock' ? `#stock-${code}` : '[data-action="toggle"]');
  } else if (res?.status === 422) {
    const text = ERRORS[out.errors?.stock] ?? NOT_SAVED;
    st.error = { field, text };
    drawList();
    alertText(text);
    focusIn(code, `#${field}-${code}`);
  } else if (res?.status === 409 && out.reason === 'stock_changed') {
    // The field gets the stock left now, and the next Save is checked against it (FR-M2-09).
    const text = `${out.ordered} were ordered since you opened this. ${out.left} left now.`;
    st.ed = { dish: out.dish };
    st.typed[field] = String(out.left);
    if (field === 'step') st.error = { field, text };
    else st.note = { kind: 'warning', text };
    drawList();
    alertText(text);
    focusIn(code, `#${field}-${code}`);
  } else {
    drawList();
    alertText(NOT_SAVED);
  }
}

// --- Sign out ---

$('sign-out').addEventListener('click', async () => {
  try {
    const res = await fetch('/api/staff/sign-out', { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status !== 204) throw new Error(res.status);
  } catch {
    return alertText(NOT_SAVED);
  }
  stop();
  location.assign('/staff');
});

start();
