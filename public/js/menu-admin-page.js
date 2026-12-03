// MenuAdminPage: the only menu admin module that touches document and fetch (004 plan, research R11, R13).
// Text always goes in as text nodes, never as HTML.
import { formatColones } from './format.js';
import { poll } from './poll.js';
import { FILTER_TAGS as TAGS } from './menu-filter.js';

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

const toRegions = (id, selector) => (text) => {
  $(id).textContent = text;
  const inDialog = document.querySelector(`dialog[open] > ${selector}`);
  if (inDialog) inDialog.textContent = text;
};
const announce = toRegions('announce', '[aria-live]');
const alertText = toRegions('alert', '[role="alert"]');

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

// code → { ed, typed, step, endOpen, error, note, saved, busy, conflict }. ed: { dish } freezes the row on the dish
// it showed when the employee started typing (its version and stock are what a save sends);
// polls never touch a frozen row. typed: the text in its fields. step: Back in stock asks how
// many. error: { field, text }. note: the text under the stock field. busy: the action saving.
// conflict: { head, lines }, who saved first and what they changed (FR-M5-09). endOpen: the
// end date field is open.
const rows = new Map();
const rowState = (code) => rows.get(code) ?? rows.set(code, { typed: {} }).get(code);
const shownDish = (code) => rows.get(code)?.ed?.dish ?? answer.dishes.find((d) => d.code === code);

// code → { key, el }: a row is drawn again only when what it shows changed, so a poll leaves a
// row being typed in (and its focus and caret) alone.
const rowEls = new Map();

function drawList() {
  if (!answer.dishes.length) {
    rowEls.clear();
    const add = el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'add' }, 'Add dish');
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
    const key = JSON.stringify([shown, answer.today, st.step, st.endOpen, st.error, st.note, st.saved, st.busy, st.conflict]);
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
  if (e?.tagName === 'INPUT' && e.type === 'text') e.setSelectionRange(e.value.length, e.value.length);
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
const message = (cls, kind, text, ...more) => el('div', { class: `msg ${cls}`, 'data-kind': kind }, el('p', {}, text), ...more);
const conflictMessage = (c) => message('row-msg conflict', 'warning', c.head, c.lines.length > 0 && el('ul', {}, ...c.lines.map((l) => el('li', {}, l))));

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
      st.conflict && conflictMessage(st.conflict),
      el('div', { class: 'dish-main' },
        el('h2', { id: heading, class: 'dish-name' }, d.name),
        d.tags.length > 0 && el('ul', { class: 'tags', 'aria-label': 'Tags' }, ...d.tags.map((t) => el('li', {}, el('span', { class: 'tag' }, t)))),
        (d.containsNuts || label) && el('p', { class: 'labels' },
          d.containsNuts && el('span', { class: 'nuts' }, 'Contains nuts'),
          label && el('span', { class: 'dish-label', 'data-kind': label[0] }, label[1])),
        el('div', { class: 'row-actions' },
          toggle && busyButton(toggle, { class: 'btn btn-secondary', type: 'button', 'data-action': 'toggle', 'data-code': d.code }, st.busy === 'toggle'),
          el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'edit' }, 'Edit'),
          el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'history' }, 'History'))),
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
        el('div', { class: 'value' }, el('dt', {}, 'End date'), el('dd', {}, el('p', { class: 'end-text' }, endDate(d)), endControls(d, st)))),
      st.step && el('form', { class: 'step', 'data-code': d.code },
        el('div', { class: 'field' },
          el('label', { for: stepId }, 'How many are left?'),
          stockInput(stepId, st.typed?.step ?? '', error('step')),
          fieldError(stepId, error('step'))),
        el('div', { class: 'actions' },
          busyButton('Save', { class: 'btn btn-primary', type: 'submit', 'data-action': 'save-step', 'data-code': d.code }, st.busy === 'step'),
          el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'step-cancel' }, 'Cancel')))));
}

// Set end date, or Change and Remove; Set and Change open a native date field from today
// (FR-M3-01 to -03, research R10).
function endControls(d, st) {
  const id = `end-${d.code}`;
  const error = st.error?.field === 'end' ? st.error.text : null;
  if (st.endOpen) {
    const today = answer.today;
    return el('form', { class: 'end-form', 'data-code': d.code, novalidate: true },
      el('label', { for: id }, 'Last day on sale'),
      el('input', {
        id, type: 'date', min: today, value: st.typed.endDate ?? (d.endDate && d.endDate >= today ? d.endDate : today),
        'aria-invalid': error ? 'true' : null, 'aria-describedby': error ? `${id}-error` : null,
      }),
      fieldError(id, error),
      el('div', { class: 'actions' },
        busyButton('Save', { class: 'btn btn-secondary', type: 'submit', 'data-action': 'save-end', 'data-code': d.code }, st.busy === 'end'),
        el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'end-cancel' }, 'Cancel')));
  }
  const open = (text) => el('button', { class: 'btn btn-secondary', type: 'button', 'data-action': 'end-open' }, text);
  return el('div', { class: 'end-actions' },
    d.endDate === null ? open('Set end date') : open('Change end date'),
    d.endDate !== null && busyButton('Remove end date', { class: 'btn btn-secondary', type: 'button', 'data-action': 'end-remove', 'data-code': d.code }, st.busy === 'end-remove'));
}

// --- Row actions: one POST each (SC-008), never resent on their own ---

const ERRORS = {
  stock_format: 'Enter a whole number from 0 to 999',
  stock_required: 'How many are left? Enter a number from 1 to 999',
  end_date_past: 'Pick today or a later date',
  name_required: 'Enter a name',
  name_too_long: 'Use 60 characters or fewer',
  name_taken: 'A dish with this name already exists',
  description_required: 'Enter a description',
  description_too_long: 'Use 300 characters or fewer',
  ingredients_required: 'Enter at least one ingredient',
  ingredient_too_long: 'Each ingredient can have 40 characters or fewer',
  price_format: 'Enter a price in whole colones from 1 to 999,999',
  tag_unknown: 'Pick tags from the list',
  vegan_needs_vegetarian: 'A vegan dish is also vegetarian',
  nut_free_and_nuts: 'A dish with Contains nuts can\'t be nut free',
  nuts_required: 'Choose Yes or No for Contains nuts',
  photo_invalid: 'Use a JPEG, PNG or WebP photo under 1 MB.',
};
const STILL = 'Still marked sold out. Press Back in stock to sell it.';

$('dishes').addEventListener('input', (event) => {
  const form = event.target.closest('form.stock-form, form.step, form.end-form');
  if (!form) return;
  const code = form.dataset.code;
  const st = rowState(code);
  st.ed ??= { dish: shownDish(code) };
  st.typed[form.classList.contains('step') ? 'step' : form.classList.contains('end-form') ? 'endDate' : 'stock'] = event.target.value;
});

$('dishes').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (button?.dataset.action === 'add') return openEditor(null);
  const code = button?.closest('.dish-row')?.dataset.code;
  if (!code) return;
  const d = shownDish(code);
  const st = rowState(code);
  if (button.dataset.action === 'history') return openHistory(d);
  if (button.dataset.action === 'edit') return openEditor(d);
  if (button.dataset.action === 'toggle') {
    if (d.available) return save(code, { available: false }, 'toggle');
    if (d.stock > 0) return save(code, { available: true }, 'toggle');
    st.ed ??= { dish: d };
    st.step = true;
    st.saved = false;
    drawList();
    focusIn(code, `#step-${code}`);
  } else if (button.dataset.action === 'step-cancel') {
    cancel(code, 'step');
  } else if (button.dataset.action === 'end-open') {
    st.ed ??= { dish: d };
    Object.assign(st, { endOpen: true, saved: false });
    drawList();
    focusIn(code, `#end-${code}`);
  } else if (button.dataset.action === 'end-cancel') {
    cancel(code, 'end');
  } else if (button.dataset.action === 'end-remove') {
    save(code, { endDate: null }, 'end-remove');
  }
});

// Escape closes an open step or end date field, like Cancel.
$('dishes').addEventListener('keydown', (event) => {
  const form = event.key === 'Escape' && event.target.closest('form.step, form.end-form');
  if (!form) return;
  event.preventDefault();
  cancel(form.dataset.code, form.classList.contains('step') ? 'step' : 'end');
});

// Closes the step or the end date field and drops what was typed in it. The row follows the
// polls again once nothing typed is left.
function cancel(code, which) {
  const st = rowState(code);
  if (which === 'step') st.step = false;
  else st.endOpen = false;
  delete st.typed[which === 'step' ? 'step' : 'endDate'];
  if (st.error?.field === which) st.error = null;
  if (!Object.keys(st.typed).length && !st.step && !st.endOpen) delete st.ed;
  drawList();
  focusIn(code, which === 'step' ? '[data-action="toggle"]' : '[data-action="end-open"]');
}

$('dishes').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const code = form.dataset.code;
  const typed = form.querySelector('input').value;
  if (form.classList.contains('step')) save(code, { available: true, stock: typed }, 'step');
  else if (form.classList.contains('end-form')) {
    // An empty or half-typed date field has no day to send.
    if (typed) return save(code, { endDate: typed }, 'end');
    rowState(code).error = { field: 'end', text: ERRORS.end_date_past };
    drawList();
    alertText(ERRORS.end_date_past);
    focusIn(code, `#end-${code}`);
  } else save(code, { stock: typed }, 'stock');
});

// Sends one save on the version and stock the row showed (research R3, R5).
async function save(code, changes, action) {
  const st = rowState(code);
  if (st.busy) return;
  const shown = shownDish(code);
  const body = { version: shown.version, changes };
  if (Object.hasOwn(changes, 'stock')) body.stockSeen = shown.stock;
  Object.assign(st, { busy: action, saved: false, note: null, error: null, conflict: null });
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
  const field = { step: 'step', end: 'end', 'end-remove': 'end' }[action] ?? 'stock';
  const buttons = action.startsWith('end') ? '[data-action="end-open"]' : ':is([data-action="toggle"], [data-action="history"])';
  if (res?.status === 200) {
    answer.dishes = answer.dishes.map((d) => (d.code === code ? out : d));
    const still = Object.hasOwn(changes, 'stock') && out.stock > 0 && !out.available;
    rows.set(code, { typed: {}, saved: true, note: still ? { kind: 'info', text: STILL } : null });
    drawList();
    announce(still ? `Saved. ${STILL}` : 'Saved');
    focusIn(code, action === 'stock' ? `#stock-${code}` : buttons);
  } else if (res?.status === 422) {
    const text = ERRORS[Object.values(out.errors ?? {})[0]] ?? NOT_SAVED;
    st.error = { field, text };
    drawList();
    alertText(text);
    focusIn(code, `#${field}-${code}`);
  } else if (res?.status === 409 && out.reason === 'conflict') {
    // Someone saved first: show who and what, draw the current values, keep what was typed, and
    // take the version and stock from the 409 for the next Save (FR-M5-09, -10). Never resent.
    st.conflict = conflictText(out, changes);
    if (Object.keys(st.typed).length) st.ed = { dish: out.dish };
    else {
      delete st.ed;
      answer.dishes = answer.dishes.map((d) => (d.code === code ? out.dish : d));
    }
    drawList();
    alertText([st.conflict.head, st.conflict.lines.join(', ')].filter(Boolean).join(' '));
    focusIn(code, ['toggle', 'end-remove'].includes(action) ? buttons : `#${field}-${code}`);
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

// --- History and conflicts in words (research R9) ---

const FIELD = {
  name: 'Name', description: 'Description', ingredients: 'Ingredients', price: 'Price', tags: 'Tags',
  containsNuts: 'Nuts warning', available: 'Status', stock: 'Stock', endDate: 'End date', photo: 'Photo',
};

// A photo change is written without its addresses (contract "History"): added, replaced or removed.
const photoWord = (c) => (c.from === null ? 'added' : c.to === null ? 'removed' : 'replaced');

function valueText(field, v) {
  if (field === 'price') return formatColones(v);
  if (field === 'available') return v ? 'On sale' : 'Sold out';
  if (field === 'containsNuts') return v ? 'Contains nuts' : 'No nuts warning';
  if (field === 'endDate') return v === null ? 'No end date' : dayLabel(v);
  if (field === 'tags') return v.length ? v.join(', ') : 'No tags';
  if (field === 'ingredients') return v.join(', ');
  return String(v);
}
const changeText = (c) => `${valueText(c.field, c.from)} → ${valueText(c.field, c.to)}`;

// Whether the typed value is already the dish's value, as the server would read it.
function sameAs(field, typed, dish) {
  if (field === 'price' || field === 'stock') return Number(typed.trim().replace(/^₡/, '').replaceAll(',', '')) === dish[field];
  if (field === 'ingredients') return typed.split(',').map((i) => i.trim()).filter(Boolean).join() === dish.ingredients.join();
  if (field === 'tags') return [...typed].sort().join() === [...dish.tags].sort().join();
  if (typeof typed === 'string' && field !== 'endDate') return typed.trim() === dish[field];
  return typed === dish[field];
}

// The 409 conflict in words: "Elena already marked it sold out at 12:41" when the save would
// change nothing now (M5 scenario 6), else who changed what.
function conflictText(out, changes) {
  const lc = out.lastChange;
  if (!lc) return { head: 'Someone changed this dish. Check the values and save again.', lines: [] };
  if (Object.hasOwn(changes, 'available') && Object.entries(changes).every(([k, v]) => sameAs(k, v, out.dish))) {
    return { head: `${lc.employee} already marked it ${changes.available ? 'back in stock' : 'sold out'} at ${lc.time.label}`, lines: [] };
  }
  return {
    head: `${lc.employee} changed this dish at ${lc.time.label}:`,
    lines: lc.changes.map((c) => (c.field === 'photo' ? `photo ${photoWord(c)}` : `${FIELD[c.field].toLowerCase()} ${changeText(c)}`)),
  };
}

let historyOf = null; // the code whose history is open

// Read once when opened; a poll never touches it.
async function openHistory(d) {
  historyOf = d.code;
  $('history-heading').textContent = `${d.name} history`;
  $('history-list').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading the history…'));
  $('history').showModal();
  $('history-heading').focus();
  let res = null;
  let out = null;
  try {
    res = await fetch(`/api/staff/menu/${encodeURIComponent(d.code)}/history`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    out = await res.json();
  } catch {
    res = null;
  }
  if (historyOf !== d.code || !$('history').open) return;
  if (res?.status === 401) return toSignIn();
  if (res?.status !== 200) {
    $('history-list').replaceChildren(el('div', { class: 'block', 'data-kind': 'error', role: 'alert' }, el('p', {}, 'The history could not load')));
    return;
  }
  const items = out.entries.map((e) =>
    el('li', {}, e.field === 'added'
      ? `Added, ${e.employee}, ${e.time.label}`
      : e.field === 'photo'
        ? `Photo ${photoWord(e)}, ${e.employee}, ${e.time.label}`
        : `${FIELD[e.field]} ${changeText(e)}, ${e.employee}, ${e.time.label}`));
  if (!out.entries.some((e) => e.field === 'added')) items.push(el('li', {}, 'Added at setup'));
  $('history-list').replaceChildren(el('ul', { class: 'history-list' }, ...items));
}

$('history-close').addEventListener('click', () => $('history').close());
$('history').addEventListener('close', () => {
  const code = historyOf;
  historyOf = null;
  focusIn(code, '[data-action="history"]');
});

// --- Edit and Add dish: one native form in the panel (research R13) ---

// The form as the employee sees it: every field as text, tags as a list, containsNuts true,
// false or undefined (Add: not answered yet).
const formOf = (d) => ({
  name: d.name, description: d.description, ingredients: d.ingredients.join(', '), price: String(d.price),
  tags: d.tags, containsNuts: d.containsNuts,
});
const EMPTY = { name: '', description: '', ingredients: '', price: '', tags: [], containsNuts: undefined, stock: '', endDate: '' };
const COUNTED = { name: 60, description: 300 };

// { code, name, base, version, photo } for an edit (base: what the form opened with, or the 409's
// dish after a conflict), { code: null } for an add. photo: { url, data, preview, preparing, error }:
// url is the saved photo's address; data is undefined (no change), null (Remove photo) or the
// picked photo as base64, shown from preview, a blob: address released on Undo, Save and close.
let editing = null;

const left = (field, text) => `${COUNTED[field] - text.length} characters left`;

function textField(field, label, value, { textarea = false, hint, ...attrs } = {}) {
  const id = `f-${field}`;
  const notes = [COUNTED[field] && `${field}-count`, hint && `${field}-hint`].filter(Boolean);
  const input = el(textarea ? 'textarea' : 'input', {
    id, name: field, autocomplete: 'off', maxlength: COUNTED[field], 'aria-describedby': notes.join(' ') || null,
    'data-notes': notes.join(' '), ...attrs,
  });
  input.value = value;
  return el('div', { class: 'field', 'data-field': field },
    el('label', { for: id }, label),
    input,
    hint && el('p', { class: 'count', id: `${field}-hint` }, hint),
    COUNTED[field] && el('p', { class: 'count', id: `${field}-count` }, left(field, value)));
}

function choices(field, legend, ...labels) {
  return el('fieldset', { class: 'choices', id: field, 'data-field': field, 'data-notes': '' },
    el('legend', {}, legend), el('div', { class: 'choice-row' }, ...labels));
}
// text is a string, or the part it shows as (a tag in the shared .tag look).
const choice = (type, name, value, text, checked) =>
  el('label', { class: 'choice' }, el('input', { type, name, value, checked }), ' ', text);

function openEditor(d) {
  const adding = !d;
  editing = adding ? { code: null } : { code: d.code, name: d.name, base: formOf(d), version: d.version, photo: { url: d.photo } };
  const v = adding ? EMPTY : editing.base;
  const form = el('form', { class: 'dish-form', novalidate: true },
    el('div', { id: 'editor-message' }),
    // A textarea so a 60-character name wraps instead of being cut off; Enter still saves.
    textField('name', 'Name', v.name, { textarea: true, rows: 2 }),
    textField('description', 'Description', v.description, { textarea: true }),
    textField('ingredients', 'Ingredients', v.ingredients, { textarea: true, rows: 2, hint: 'Separate them with commas' }),
    textField('price', 'Price', v.price, { hint: 'In colones, for example 4500' }),
    choices('tags', 'Tags', ...TAGS.map((t) => choice('checkbox', 'tags', t, el('span', { class: 'tag' }, t), v.tags.includes(t)))),
    choices('containsNuts', el('span', { class: 'nuts' }, 'Contains nuts'),
      choice('radio', 'containsNuts', 'yes', 'Yes', v.containsNuts === true),
      choice('radio', 'containsNuts', 'no', 'No', v.containsNuts === false)),
    !adding && photoField(),
    adding && textField('stock', 'Stock left', '', { inputmode: 'numeric' }),
    adding && textField('endDate', 'Last day on sale', '', { type: 'date', min: answer.today, hint: 'Leave it empty for no end date' }),
    el('div', { class: 'actions' },
      busyButton(adding ? 'Add dish' : 'Save', { class: 'btn btn-primary', type: 'submit', id: 'editor-save', 'data-code': 'form' }, false),
      el('button', { class: 'btn btn-secondary', type: 'button', id: 'editor-cancel' }, 'Cancel')));
  $('editor-heading').textContent = adding ? 'Add dish' : `Edit ${d.name}`;
  $('editor-body').replaceChildren(form);
  $('editor').showModal();
  $('f-name').focus();
}

// --- The photo field, edit form only (FR-M6-01 to -06, -08, research R20) ---

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO = 1048576;
const NOT_SAVED_YET = 'Not saved yet. Press Save to keep this photo change.';

// The photo or "No photo"; Add photo or Replace photo (a native file input, its label the button),
// Remove photo; after a change the note with Undo photo change; a refusal under it all.
function photoField() {
  const p = editing.photo;
  const src = p.data === undefined ? p.url : p.data && p.preview;
  const error = p.error && ERRORS.photo_invalid;
  return el('fieldset', { class: 'photo-field', id: 'photo' },
    el('legend', {}, 'Photo'),
    src ? el('div', { class: 'dish-photo' }, el('img', { src, alt: editing.name })) : el('p', { class: 'no-photo' }, 'No photo'),
    p.preparing && el('p', { class: 'photo-status', id: 'photo-preparing', role: 'status' }, 'Preparing photo…'),
    el('div', { class: 'photo-actions' },
      el('label', { class: 'btn btn-secondary photo-pick' }, src ? 'Replace photo' : 'Add photo',
        el('input', {
          type: 'file', id: 'f-photo', class: 'vh', accept: PHOTO_TYPES.join(','),
          'aria-invalid': error ? 'true' : null, 'aria-describedby': error ? 'photo-error' : null,
        })),
      src && el('button', { class: 'btn btn-secondary', type: 'button', 'data-photo': 'remove' }, 'Remove photo')),
    p.data !== undefined && message('photo-note', 'info', NOT_SAVED_YET,
      el('button', { class: 'btn btn-secondary', type: 'button', 'data-photo': 'undo' }, 'Undo photo change')),
    error && el('p', { class: 'field-error', id: 'photo-error' }, error));
}

// Draws the field again, Save off while a photo is made, and focus on selector inside it.
function drawPhoto(selector) {
  const p = editing.photo;
  formEl().querySelector('#photo').replaceWith(photoField());
  const save = $('editor-save');
  save.disabled = Boolean(p.preparing);
  if (p.preparing) save.setAttribute('aria-describedby', 'photo-preparing');
  else save.removeAttribute('aria-describedby');
  if (selector) (formEl().querySelector(`#photo ${selector}`) ?? $('f-photo')).focus();
}

function dropPreview(p) {
  if (p?.preview) URL.revokeObjectURL(p.preview);
  if (p) p.preview = null;
}

// At most 1200 px wide, height in proportion, always redrawn: that turns a phone photo the right
// way up and leaves out what the file carried, such as where it was taken (FR-M6-04, -05).
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const width = Math.min(1200, bitmap.width);
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
  const canvas = el('canvas', { width, height });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const make = (type) => new Promise((done) => canvas.toBlob(done, type, 0.85));
  const blob = await make(file.type);
  // A browser that can't write the type (WebP in Safari) makes a large PNG; JPEG keeps it small.
  return blob && blob.type !== file.type ? make('image/jpeg') : blob;
}

const base64 = (blob) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = fail;
  reader.readAsDataURL(blob);
});

// A refused photo leaves the one shown as it was (FR-M6-06).
function photoRefused() {
  Object.assign(editing.photo, { preparing: false, error: true });
  drawPhoto('#f-photo');
  alertText(ERRORS.photo_invalid);
}

async function pickPhoto(file) {
  const was = editing;
  const p = was?.photo;
  if (!p || !file) return;
  p.error = false;
  const pickNo = (p.picks = (p.picks ?? 0) + 1); // a later pick wins over one still being made
  if (!PHOTO_TYPES.includes(file.type)) return photoRefused();
  p.preparing = true;
  drawPhoto('#f-photo');
  let blob = null;
  let data = null;
  try {
    blob = await shrink(file);
    if (blob && blob.size <= MAX_PHOTO) data = await base64(blob);
  } catch {
    data = null; // won't decode: not a photo, whatever its name says
  }
  if (editing !== was || p.picks !== pickNo) return; // closed or picked again meanwhile
  if (!data) return photoRefused();
  dropPreview(p);
  Object.assign(p, { preparing: false, data, preview: URL.createObjectURL(blob) });
  drawPhoto('#f-photo');
}

$('editor-body').addEventListener('change', (event) => {
  if (event.target.id === 'f-photo') pickPhoto(event.target.files[0]);
});

$('editor-body').addEventListener('click', (event) => {
  const action = event.target.closest('button[data-photo]')?.dataset.photo;
  const p = editing?.photo;
  if (!action || !p || p.preparing) return;
  dropPreview(p);
  p.error = false;
  // Remove photo on a photo just picked for a dish with none is the same as Undo.
  p.data = action === 'remove' && p.url ? null : undefined;
  drawPhoto(p.data === null ? '[data-photo="undo"]' : '#f-photo');
});

const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const formEl = () => $('editor-body').querySelector('form.dish-form');

function readForm() {
  const form = formEl();
  const val = (f) => form.elements[f]?.value;
  const nuts = form.querySelector('input[name="containsNuts"]:checked')?.value;
  const out = {
    name: val('name'), description: val('description'), ingredients: val('ingredients'), price: val('price'),
    tags: [...form.querySelectorAll('input[name="tags"]:checked')].map((i) => i.value),
    containsNuts: nuts === undefined ? undefined : nuts === 'yes',
  };
  if (!editing.code) Object.assign(out, { stock: val('stock'), endDate: val('endDate') || null });
  return out;
}

// Puts a current value in a field the employee didn't change, so Save again never sends back an
// old value someone else already changed (FR-M5-10: the current values, the typed values kept).
function setField(field, v) {
  const form = formEl();
  if (field === 'tags') form.querySelectorAll('input[name="tags"]').forEach((i) => (i.checked = v.includes(i.value)));
  else if (field === 'containsNuts') form.querySelectorAll('input[name="containsNuts"]').forEach((i) => (i.checked = (i.value === 'yes') === v));
  else {
    form.elements[field].value = v;
    if (COUNTED[field]) $(`${field}-count`).textContent = left(field, v);
  }
}

// Each problem under its field, linked, and the typed values kept (FR-M4-11, FR-AX-02).
function showErrors(errors) {
  const form = formEl();
  form.querySelectorAll('.field-error').forEach((e) => e.remove());
  let first = null;
  for (const box of form.querySelectorAll('[data-field]')) {
    const field = box.dataset.field;
    const target = box.tagName === 'FIELDSET' ? box : box.querySelector('input, textarea');
    const text = ERRORS[errors[field]];
    const ids = [target.dataset.notes, text && `${field}-error`].filter(Boolean).join(' ');
    if (text) target.setAttribute('aria-invalid', 'true');
    else target.removeAttribute('aria-invalid');
    if (ids) target.setAttribute('aria-describedby', ids);
    else target.removeAttribute('aria-describedby');
    if (!text) continue;
    box.append(el('p', { class: 'field-error', id: `${field}-error` }, text));
    first ??= box.querySelector('input, textarea');
  }
  first?.focus();
}

function formMessage(node) {
  $('editor-message').replaceChildren(...(node ? [node] : []));
}

// Tab and Shift+Tab stay inside the question (005 FR-D2-18): a native modal dialog lets focus
// leave for the browser's own controls. The board has the same few lines for its question.
$('confirm').addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const buttons = [$('confirm-safe'), $('confirm-go')];
  const i = buttons.indexOf(document.activeElement);
  if (e.shiftKey ? i === 0 : i === buttons.length - 1) {
    e.preventDefault();
    buttons.at(e.shiftKey ? -1 : 0).focus();
  }
});

// Asks the confirm question; true when the second choice was picked (005 research R6).
function ask(question, safe, go) {
  $('confirm-heading').textContent = question;
  $('confirm-safe').textContent = safe;
  $('confirm-go').textContent = go;
  $('confirm').returnValue = '';
  $('confirm').showModal();
  return new Promise((resolve) => $('confirm').addEventListener('close', () => resolve($('confirm').returnValue === 'confirm'), { once: true }));
}

$('editor-body').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.name === 'name') {
    event.preventDefault();
    formEl().requestSubmit();
  }
});

$('editor-body').addEventListener('input', (event) => {
  const field = event.target.name;
  if (COUNTED[field]) $(`${field}-count`).textContent = left(field, event.target.value);
});

// Picking vegan checks vegetarian; clearing vegetarian while vegan is checked asks first (FR-M4-19).
$('editor-body').addEventListener('change', async (event) => {
  const box = event.target;
  if (box.name !== 'tags') return;
  const form = formEl();
  const tag = (t) => form.querySelector(`input[name="tags"][value="${t}"]`);
  if (box.value === 'vegan' && box.checked) tag('vegetarian').checked = true;
  if (box.value === 'vegetarian' && !box.checked && tag('vegan').checked) {
    box.checked = true;
    if (await ask('Remove vegan as well?', 'Keep both', 'Remove both')) {
      tag('vegan').checked = false;
      box.checked = false;
    }
    box.focus();
  }
});

$('editor-body').addEventListener('click', (event) => {
  if (event.target.closest('#editor-cancel')) $('editor').close();
});

$('editor').addEventListener('close', () => {
  $('editor').querySelectorAll(':scope > [aria-live], :scope > [role="alert"]').forEach((r) => (r.textContent = ''));
  dropPreview(editing?.photo);
  const code = editing?.code;
  editing = null;
  if (code) focusIn(code, '[data-action="edit"]');
  else ($('dishes').querySelector('[data-action="add"]') ?? $('add-dish')).focus();
});

$('add-dish').addEventListener('click', () => openEditor(null));

$('editor-body').addEventListener('submit', async (event) => {
  event.preventDefault();
  const save = $('editor-save');
  if (!editing || save.disabled) return;
  const typed = readForm();
  let url = '/api/staff/menu';
  let body;
  if (!editing.code) body = { fields: typed };
  else {
    // Only what differs from the form as it opened (FR-M5-14); nothing changed sends nothing.
    const changes = {};
    for (const [k, v] of Object.entries(typed)) if (JSON.stringify(v) !== JSON.stringify(editing.base[k])) changes[k] = v;
    // The photo only when it differs from the one the form opened with (FR-M5-14).
    if (editing.photo.data !== undefined) changes.photo = editing.photo.data;
    if (!Object.keys(changes).length) return $('editor').close();
    if (changes.containsNuts === false
      && !(await ask(`Remove Contains nuts from ${editing.name}?`, 'Keep warning', 'Remove'))) {
      formEl().querySelector('input[name="containsNuts"][value="yes"]').checked = true;
      return;
    }
    url = `/api/staff/menu/${encodeURIComponent(editing.code)}`;
    body = { version: editing.version, changes };
  }
  const was = editing;
  save.disabled = true;
  save.dataset.busy = '';
  let res = null;
  let out = null;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    out = await res.json();
  } catch {
    res = null;
  }
  save.disabled = false;
  delete save.dataset.busy;
  if (editing !== was) return; // closed meanwhile
  if (res?.status === 401) return toSignIn();
  if (res?.status === 200 || res?.status === 201) {
    answer.dishes = [...answer.dishes.filter((d) => d.code !== out.code), out].sort(byName);
    if (was.code) {
      const st = rowState(out.code);
      st.saved = true;
      if (st.ed) st.ed.dish = out;
    }
    drawList();
    announce(was.code ? 'Saved' : `${out.name} added`);
    $('editor').close();
  } else if (res?.status === 422) {
    showErrors(out.errors ?? {});
    if (editing.photo) {
      editing.photo.error = Boolean(out.errors?.photo);
      drawPhoto(document.activeElement === save && editing.photo.error ? '#f-photo' : null);
    }
    alertText(Object.values(out.errors ?? {}).map((c) => ERRORS[c]).filter(Boolean).join('. '));
  } else if (res?.status === 413 && typeof body.changes?.photo === 'string') {
    // Only a photo makes a save this big (research R17); the picked photo stays in the form.
    showErrors({});
    editing.photo.error = true;
    drawPhoto('#f-photo');
    alertText(ERRORS.photo_invalid);
  } else if (res?.status === 409 && out.reason === 'conflict') {
    // The typed values and a picked photo stay; the next Save is checked against the current
    // dish (FR-M5-10, FR-M6-08).
    const c = conflictText(out, body.changes);
    const fresh = formOf(out.dish);
    const typed = readForm();
    for (const [k, v] of Object.entries(fresh)) if (JSON.stringify(typed[k]) === JSON.stringify(editing.base[k])) setField(k, v);
    Object.assign(editing, { base: fresh, version: out.dish.version });
    if (editing.photo) {
      editing.photo.url = out.dish.photo;
      drawPhoto();
    }
    answer.dishes = answer.dishes.map((d) => (d.code === out.dish.code ? out.dish : d));
    drawList();
    showErrors({});
    formMessage(conflictMessage(c));
    alertText([c.head, c.lines.join(', ')].filter(Boolean).join(' '));
    $('editor-heading').focus();
  } else {
    formMessage(message('', 'error', NOT_SAVED));
    alertText(NOT_SAVED);
  }
});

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

// The problems badge, as on the board (005 FR-D1-12): the number of open notes, no number at 0.
// The list's own poll handles a stale answer and a sign-in that ends.
poll('/api/staff/problems', {
  onData: ({ notes }) => {
    $('problems-badge').textContent = notes.length ? String(notes.length) : '';
    $('problems-badge').hidden = !notes.length;
  },
  onSignedOut: () => {},
});
