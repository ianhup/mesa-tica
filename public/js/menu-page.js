// MenuPage: the only module that touches document, fetch and localStorage (plan, Class to module map).
// Text always goes in as text nodes, never as HTML.
import { formatColones, stockLabel } from './format.js';
import { Cart } from './cart.js';
import { FILTER_TAGS, filterMenu } from './menu-filter.js';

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

const vh = (text) => el('span', { class: 'vh' }, text);
const announce = (text) => {
  $('announce').textContent = text;
  const inDialog = document.querySelector('dialog[open] > [aria-live]');
  if (inDialog) inDialog.textContent = text;
};

const LAST_KEY = 'mesa-tica.lastConfirmation';
const WHOLE_NUMBER = 'Enter a whole number from 1 to 99';
const PLACING = 'Placing your order…';
const NOT_CONFIRMED = 'Not confirmed yet. Press Place order to try again.';
const WENT_WRONG = 'Something went wrong. Try again.';
const TOO_MANY = 'Too many orders from this connection. Try again in a few minutes.';

const cart = new Cart(localStorage);
let menu = null; // the last GET /api/menu answer
let submitting = false; // a Place order request is waiting for its answer
let showingConfirmation = false; // the cart shows the confirmation of the order just placed

const announceTotal = () => announce(`Cart total ${formatColones(cart.total())}`);
// The text for a refused Add or quantity: how many are left (FR-A5-02), else the 1 to 99 rule.
const refusalText = (r) => (r.error === 'only_left' ? `Only ${r.left} left` : WHOLE_NUMBER);

// --- Menu ---

async function loadMenu() {
  $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'loading', role: 'status' }, 'Loading the menu…'));
  try {
    const res = await fetch('/api/menu');
    if (!res.ok) throw new Error(res.status);
    menu = await res.json();
  } catch {
    const retry = el('button', { class: 'btn btn-primary', type: 'button' }, 'Try again');
    retry.addEventListener('click', loadMenu);
    $('dishes').replaceChildren(
      el('div', { class: 'block', 'data-kind': 'error', role: 'alert' }, el('p', {}, 'The menu could not load'), retry),
    );
    return;
  }
  renderStatus();
  renderMenu();
  renderCart();
}

const closedText = ({ nextOpening: n }) => (n ? `Closed. Opens ${n.day} at ${n.time}` : 'Closed');

function renderStatus() {
  const line = $('open-status');
  line.textContent = menu.open ? `Open now · Closes at ${menu.closesAt}` : closedText(menu);
  line.dataset.kind = menu.open ? 'success' : 'info';
  line.hidden = false;
}

// The 4:3 photo frame every card starts with (research R20): the photo from this server with the
// dish name as its text (FR-A1-11), or the placeholder, hidden from screen readers, when there is
// none or it can't load (FR-A1-12). width and height keep the space before it arrives (FR-A1-13).
const placeholder = () => el('span', { class: 'dish-photo-placeholder', 'aria-hidden': 'true' });
function photoFrame(d) {
  if (typeof d.photo !== 'string') return el('div', { class: 'dish-photo' }, placeholder());
  const img = el('img', { src: d.photo, alt: d.name, width: 1200, height: 900, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(placeholder()), { once: true });
  return el('div', { class: 'dish-photo' }, img);
}

function dishCard(d) {
  const low = !d.soldOut && stockLabel(d.stock);
  const add = el('button', { class: 'btn btn-primary add', type: 'button', 'data-code': d.code }, 'Add', vh(` ${d.name}`));
  // A refused Add shows here, on the card: at phone width the cart is closed (FR-A5-02).
  const refused = el('p', { class: 'field-error', hidden: true });
  add.addEventListener('click', () => {
    const r = cart.add(d);
    refused.textContent = r.ok ? '' : refusalText(r);
    refused.hidden = r.ok;
    if (!r.ok) return announce(refused.textContent);
    clearCartMessage();
    renderCart();
    announceTotal();
  });
  return el('li', {},
    el('article', { class: 'card dish', 'data-code': d.code },
      photoFrame(d),
      // The frame across the top at the card's full width, the rest under it (FR-D3-21).
      el('div', { class: 'dish-body' },
        el('h2', { class: 'dish-name' }, d.name),
        el('p', {}, el('span', { class: 'price price-dish' }, formatColones(d.price))),
        el('p', {}, d.description),
        el('p', {}, `Ingredients: ${d.ingredients.join(', ')}`),
        d.tags.length > 0 && el('ul', { class: 'tags' }, ...d.tags.map((t) => el('li', {}, el('span', { class: 'tag' }, t)))),
        (d.containsNuts || d.soldOut || low) && el('p', { class: 'labels' },
          d.containsNuts && el('span', { class: 'nuts' }, 'Contains nuts'),
          d.soldOut && el('span', { class: 'dish-label', 'data-kind': 'sold-out', id: `sold-${d.code}` }, 'Sold out'),
          low && el('span', { class: 'dish-label', 'data-kind': 'low' }, low)),
        el('div', { class: 'add-row' }, add, refused)),
    ));
}

const pickedTags = () => [...document.querySelectorAll('#filters .filter[aria-pressed="true"]')].map((b) => b.textContent);

function renderMenu() {
  $('menu-tools').hidden = menu.dishes.length === 0;
  const shown = filterMenu(menu.dishes, $('search').value, pickedTags());
  if (menu.dishes.length === 0) {
    $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, 'No dishes available right now')));
  } else if (shown.length === 0) {
    const clear = el('button', { class: 'btn btn-secondary', type: 'button' }, 'Clear search and tags');
    clear.addEventListener('click', clearSearch);
    $('dishes').replaceChildren(el('div', { class: 'block', 'data-kind': 'empty' }, el('p', {}, 'No dishes match'), clear));
  } else {
    $('dishes').replaceChildren(el('ul', { class: 'dish-grid' }, ...shown.map(dishCard)));
  }
  renderControls();
  return shown.length;
}

// --- Search and tags (research R11): filtered in the page, announced in the live region ---

function applySearch() {
  if (!menu) return;
  const n = renderMenu();
  announce(`${n} ${n === 1 ? 'dish' : 'dishes'} shown`);
}

function clearSearch() {
  $('search').value = '';
  for (const b of document.querySelectorAll('#filters .filter')) b.setAttribute('aria-pressed', 'false');
  applySearch();
  $('search').focus();
}

$('search').addEventListener('input', applySearch);
$('filters').replaceChildren(...FILTER_TAGS.map((tag) => {
  const b = el('button', { class: 'filter', type: 'button', 'aria-pressed': 'false' }, tag);
  b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    applySearch();
  });
  return el('li', {}, b);
}));

// --- Cart ---

function cartLine(line) {
  const id = `qty-${line.dishCode}`;
  const field = el('input', { id, class: 'qty', type: 'text', inputmode: 'numeric', autocomplete: 'off', value: line.quantity });
  field.addEventListener('change', () => {
    const r = cart.setQuantity(line.dishCode, field.value);
    if (!r.ok) {
      field.value = cart.lines().find((l) => l.dishCode === line.dishCode).quantity;
      return showLineError(line.dishCode, refusalText(r));
    }
    showLineError(line.dishCode, '');
    clearCartMessage();
    updateTotals();
    announceTotal();
  });
  const remove = el('button', { class: 'btn btn-secondary remove', type: 'button' }, 'Remove', vh(` ${line.name}`));
  remove.addEventListener('click', () => {
    cart.remove(line.dishCode);
    clearCartMessage();
    renderCart();
    $('cart-heading').focus();
    announceTotal();
  });
  return el('li', { class: 'cart-line', 'data-code': line.dishCode },
    el('p', { class: 'line-name' }, line.name),
    el('p', { class: 'line-subtotal' }, vh('Subtotal '), el('span', { class: 'subtotal price' }, formatColones(line.price * line.quantity))),
    el('p', { class: 'line-unit' }, el('span', { class: 'unit-price' }, formatColones(line.price)), ' each'),
    el('div', { class: 'field line-qty' },
      el('label', { for: id }, 'Quantity', vh(` of ${line.name}`)),
      field,
      el('p', { class: 'field-error', id: `${id}-error`, hidden: true })),
    el('p', { class: 'line-remove' }, remove),
  );
}

function showLineError(dishCode, text) {
  const error = $(`qty-${dishCode}-error`);
  if (!error) return;
  error.textContent = text;
  error.hidden = !text;
  // The refused field gets the error border while its problem shows (005 FR-D2-07).
  if (text) $(`qty-${dishCode}`).setAttribute('aria-invalid', 'true');
  else $(`qty-${dishCode}`).removeAttribute('aria-invalid');
  if (text) announce(text);
}

function renderCart() {
  $('cart-lines').replaceChildren(...cart.lines().map(cartLine));
  updateTotals();
}

// Subtotals, total and the phone bar, without rebuilding the lines (keeps focus).
function updateTotals() {
  const lines = cart.lines();
  for (const l of lines) {
    const sub = document.querySelector(`.cart-line[data-code="${l.dishCode}"] .subtotal`);
    if (sub) sub.textContent = formatColones(l.price * l.quantity);
  }
  const empty = lines.length === 0;
  const total = formatColones(cart.total());
  $('cart-empty').hidden = !empty;
  $('cart-total-row').hidden = empty;
  $('cart-total').textContent = total;
  const n = cart.count();
  // The cart count: the number of units, in the shared badge (005 FR-D2-21).
  $('cart-count').textContent = empty ? '' : String(n);
  $('cart-count').hidden = empty;
  $('bar-summary').textContent = empty ? 'Your cart is empty' : `${n} ${n === 1 ? 'item' : 'items'} · ${total}`;
  renderControls();
}

// Which controls are off, and the visible reason each one names (005 checkState check 8).
function renderControls() {
  const locked = cart.isLocked();
  const lockText = submitting ? PLACING : NOT_CONFIRMED;
  for (const id of ['cart-locked', 'bar-locked']) {
    $(id).hidden = !locked;
    $(id).textContent = locked ? lockText : '';
  }
  $('cart-locked').dataset.kind = submitting ? 'info' : 'warning';

  const lockedBy = 'cart-locked bar-locked';
  for (const add of document.querySelectorAll('.dish .add')) {
    const soldOut = menu?.dishes.find((d) => d.code === add.dataset.code)?.soldOut;
    add.disabled = soldOut || locked;
    setDescribedBy(add, [soldOut && `sold-${add.dataset.code}`, locked && lockedBy].filter(Boolean).join(' '));
  }
  for (const field of document.querySelectorAll('#cart-lines .qty')) {
    field.disabled = locked;
    setDescribedBy(field, `${field.id}-error${locked ? ' cart-locked' : ''}`);
  }
  for (const remove of document.querySelectorAll('#cart-lines .remove')) {
    remove.disabled = locked;
    setDescribedBy(remove, locked && 'cart-locked');
  }

  // Place order. A locked cart may always be sent again: a retry after closing still gets
  // its confirmation (A3 scenario 5).
  const empty = cart.lines().length === 0;
  const closed = menu && !menu.open && !locked;
  const place = $('place-order');
  $('place-reason').hidden = !(closed && !empty);
  if (closed && !empty) $('place-reason').textContent = closedText(menu);
  place.disabled = submitting || empty || closed;
  // Busy: "Placing your order…" in the same box (005 FR-D2-04, research R5).
  place.toggleAttribute('data-busy', submitting);
  setDescribedBy(place, submitting ? 'cart-locked' : empty ? 'cart-empty' : closed ? 'place-reason' : null);
}

function setDescribedBy(control, ids) {
  if (ids) control.setAttribute('aria-describedby', ids);
  else control.removeAttribute('aria-describedby');
}

// --- Place order (contracts/cart-module.md, "How MenuPage uses it on Place order") ---

const setCartMessage = (node) => $('cart-message').replaceChildren(node);
function clearCartMessage() {
  $('cart-message').replaceChildren();
  if (showingConfirmation) {
    showingConfirmation = false;
    renderLastOrder();
  }
}
const message = (kind, ...children) => el('div', { class: 'msg', 'data-kind': kind }, ...children);

const CHANGE_TEXT = {
  ended: (c) => `${c.name} is no longer on the menu`,
  sold_out: (c) => `${c.name} sold out`,
  stock: (c) => `Only ${c.to} ${c.name} left`,
  price: (c) => `${c.name} now costs ${formatColones(c.to)} (was ${formatColones(c.from)})`,
  renamed: (c) => `${c.from} is now called ${c.to}`,
  contains_nuts: (c) => `${c.name} now contains nuts`,
  lost_tag: (c) => `${c.name} is no longer ${c.tag}`,
};

async function placeOrder() {
  const { submissionId, items } = cart.getSubmission();
  submitting = true;
  clearCartMessage();
  renderControls();
  announce(PLACING);

  let res = null;
  let body = null;
  try {
    res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ submissionId, items }),
      signal: AbortSignal.timeout(10000),
    });
    body = await res.json().catch(() => null);
  } catch {
    res = null; // no answer: the cart stays locked
  }
  submitting = false;

  if (!res || (res.status === 200 && !body?.trackingLink)) {
    renderControls();
    announce(NOT_CONFIRMED);
  } else if (res.status === 200) {
    return confirmed(body);
  } else if (res.status === 422 && body?.reason === 'menu_changed') {
    cart.updatePrices(body.dishes);
    menu = { ...menu, dishes: body.dishes };
    renderMenu();
    renderCart();
    const changes = body.changes.map((c) => (CHANGE_TEXT[c.change] ?? ((x) => `${x.name} changed`))(c));
    const intro = 'Your cart was updated. Check it, then press Place order again.';
    setCartMessage(message('warning', el('p', {}, intro), el('ul', {}, ...changes.map((t) => el('li', {}, t)))));
    announce(`${intro} ${changes.join('. ')}.`);
  } else {
    cart.unlock();
    let text = WENT_WRONG;
    if (res.status === 422 && body?.reason === 'closed') {
      const n = body.nextOpening;
      text = n ? `We are closed. Opens ${n.day} at ${n.time}` : 'We are closed';
      menu = { ...menu, open: false, closesAt: null, nextOpening: n };
      renderStatus();
    } else if (res.status === 429 && body?.reason === 'too_many_orders') {
      text = TOO_MANY; // the order limit (FR-A3-28): lines and submissionId kept for later
    }
    renderControls();
    setCartMessage(message('error', el('p', {}, text)));
    announce(text);
  }
  focusBack();
}

function focusBack() {
  const now = document.activeElement;
  if (now && now !== document.body && !now.disabled) return;
  ($('place-order').disabled ? $('cart-heading') : $('place-order')).focus();
}

// The status kept and shown is always the one at acceptance, Received (FR-A3-18, -25).
function confirmed({ number, trackingLink }) {
  const conf = { number, trackingLink, status: 'Received' };
  localStorage.setItem(LAST_KEY, JSON.stringify(conf));
  cart.clear();
  renderCart();
  setCartMessage(message('success', ...confirmationParts(conf, 'confirmed')));
  $('cart-message').firstChild.classList.add('confirmation');
  // Place order turns off as the cart empties; focus goes to the order number, not the body.
  const heading = $('cart-message').querySelector('.order-number');
  heading.tabIndex = -1;
  heading.focus();
  showingConfirmation = true;
  renderLastOrder();
  announce(`Order #${number} placed. Status Received. Pay at pickup.`);
}

function confirmationParts(conf, prefix) {
  const fieldId = `${prefix}-link`;
  const field = el('textarea', { id: fieldId, class: 'tracking-link', readonly: true, rows: 1, spellcheck: 'false' });
  field.value = location.origin + conf.trackingLink;
  const result = el('p', { class: 'msg copy-result', hidden: true });
  const copy = el('button', { class: 'btn btn-secondary', type: 'button' }, 'Copy link');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      result.textContent = 'Link copied';
      result.dataset.kind = 'success';
    } catch {
      field.focus();
      field.select();
      result.textContent = 'Copy the link by hand';
      result.dataset.kind = 'info';
    }
    result.hidden = false;
    announce(result.textContent);
  });
  return [
    el('p', { class: 'order-number' }, `Order #${conf.number}`),
    el('p', {}, el('span', { class: 'status', 'data-status': conf.status }, conf.status)),
    el('div', { class: 'field' },
      el('label', { for: fieldId }, 'Tracking link'),
      el('div', { class: 'link-row' }, field, copy),
      result),
    el('p', {}, 'Save this link: paste it into a note or bookmark the tracking page.'),
    el('p', { class: 'pay' }, 'Pay at pickup.'),
  ];
}

// The kept confirmation, above the menu, until Dismiss. It is never sent anywhere (FR-A3-26).
function renderLastOrder() {
  let conf = null;
  try {
    conf = JSON.parse(localStorage.getItem(LAST_KEY));
  } catch {}
  const slot = $('last-order');
  if (!conf?.trackingLink || showingConfirmation) {
    slot.hidden = true;
    slot.replaceChildren();
    return;
  }
  const dismiss = el('button', { class: 'btn btn-secondary', type: 'button' }, 'Dismiss');
  dismiss.addEventListener('click', () => {
    localStorage.removeItem(LAST_KEY);
    renderLastOrder();
    $('menu-heading').focus();
  });
  slot.replaceChildren(
    el('h2', { id: 'last-order-heading' }, 'Your last order'),
    ...confirmationParts(conf, 'last'),
    el('p', {}, dismiss),
  );
  slot.hidden = false;
}

$('place-order').addEventListener('click', placeOrder);

// --- Phone cart: the cart moves into a modal dialog (research R10) ---

const dialog = $('cart-dialog');
$('view-cart').addEventListener('click', () => {
  dialog.append($('cart'));
  dialog.showModal();
  $('cart-heading').focus();
});
$('cart-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  dialog.querySelector(':scope > [aria-live]').textContent = '';
  document.querySelector('.menu-layout').append($('cart'));
  $('view-cart').focus();
});
matchMedia('(width >= 60em)').addEventListener('change', (e) => e.matches && dialog.open && dialog.close());

renderLastOrder();
renderCart();
loadMenu();
