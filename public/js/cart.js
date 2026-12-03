// Cart (contracts/cart-module.md): DOM-free, storage passed in, saved under mesa-tica.cart
// after every change. Editing methods return { ok: true } or { ok: false, error } and change
// nothing on an error.
const KEY = 'mesa-tica.cart';
const OK = { ok: true };
const fail = (error, extra) => ({ ok: false, error, ...extra });
// A line never goes above the stock it was seen with (FR-A5-02).
const onlyLeft = (line) => fail('only_left', { left: line.stock });

export class Cart {
  constructor(storage) {
    this.storage = storage;
    let saved = null;
    try {
      saved = JSON.parse(storage.getItem(KEY));
    } catch {}
    this.state = {
      lines: Array.isArray(saved?.lines) ? saved.lines : [],
      submissionId: saved?.submissionId ?? null,
      locked: saved?.locked === true,
    };
  }

  save() {
    this.storage.setItem(KEY, JSON.stringify(this.state));
  }

  line(dishCode) {
    return this.state.lines.find((l) => l.dishCode === dishCode);
  }

  // dish is one entry from GET /api/menu.
  add(dish) {
    if (this.state.locked) return fail('locked');
    if (dish.soldOut) return fail('sold_out');
    const line = this.line(dish.code);
    if (line) {
      if (line.quantity >= 99) return fail('max_99');
      if (line.quantity >= line.stock) return onlyLeft(line);
      line.quantity += 1;
    } else {
      const { code: dishCode, price, name, containsNuts, tags, stock } = dish;
      this.state.lines.push({ dishCode, quantity: 1, price, name, containsNuts, tags: [...tags], stock });
    }
    this.save();
    return OK;
  }

  // text is the raw typed text (research R9).
  setQuantity(dishCode, text) {
    if (this.state.locked) return fail('locked');
    const line = this.line(dishCode);
    if (!line) return fail('not_in_cart');
    const t = String(text).trim();
    const n = Number(t);
    if (!/^\d+$/.test(t) || n < 1 || n > 99) return fail('whole_number');
    if (n > line.stock) return onlyLeft(line);
    line.quantity = n;
    this.save();
    return OK;
  }

  remove(dishCode) {
    if (this.state.locked) return fail('locked');
    this.state.lines = this.state.lines.filter((l) => l.dishCode !== dishCode);
    this.save();
    return OK;
  }

  total() {
    return this.state.lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  }

  count() {
    return this.state.lines.reduce((sum, l) => sum + l.quantity, 0);
  }

  // The id is made once per order attempt (16 random bytes as hex, research R7) and locks the
  // cart until an answer comes (research R18). Returns the POST /api/orders body.
  getSubmission() {
    this.state.submissionId ??= Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, '0')).join('');
    this.state.locked = true;
    this.save();
    const items = this.state.lines.map(({ dishCode, quantity, price, name, containsNuts, tags }) =>
      ({ dishCode, quantity, price, name, containsNuts, tags: [...tags] }));
    return { submissionId: this.state.submissionId, items };
  }

  // After a 422 menu_changed: the lines take the current menu; sold-out and missing ones go.
  updatePrices(menu) {
    this.state.lines = this.state.lines.flatMap((line) => {
      const d = menu.find((m) => m.code === line.dishCode);
      if (!d || d.soldOut) return [];
      const { price, name, containsNuts, tags, stock } = d;
      return [{ ...line, price, name, containsNuts, tags: [...tags], stock, quantity: Math.min(line.quantity, stock) }];
    });
    this.unlock();
  }

  // After a 200: the order is placed, so the cart starts over.
  clear() {
    this.state = { lines: [], submissionId: null, locked: false };
    this.save();
  }

  isLocked() {
    return this.state.locked;
  }

  unlock() {
    this.state.locked = false;
    this.save();
  }

  lines() {
    return this.state.lines.map((l) => ({ ...l, tags: [...l.tags] }));
  }
}
