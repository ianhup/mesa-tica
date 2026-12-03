// OrderingController (module A): the menu, open or closed, and placing an order.
// The clock now() is passed in (research R1).

// The restaurant-time parts of a moment (research R1). Never depends on the server's zone.
function partsIn(date, timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return { weekday: p.weekday, hhmm: `${p.hour}:${p.minute}`, y: +p.year, m: +p.month, d: +p.day };
}

// The UTC moment of a wall-clock time in timeZone on a calendar day.
function zonedToUtc(y, m, d, hhmm, timeZone) {
  const [H, M] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, H, M);
  const p = partsIn(new Date(guess), timeZone);
  const [h2, m2] = p.hhmm.split(':').map(Number);
  return new Date(guess - (Date.UTC(p.y, p.m - 1, p.d, h2, m2) - guess));
}

export class OrderingController {
  constructor({ restaurantStore, orderStore, orderLimit, now }) {
    this.restaurantStore = restaurantStore;
    this.orderStore = orderStore;
    this.orderLimit = orderLimit;
    this.now = now;
  }

  // Open when opens <= HH:MM < closes (FR-A1-08); else the next opening, today then up to
  // 7 days ahead (research R2).
  openStatus(now) {
    const { timeZone, weeklyHours } = this.restaurantStore.readRestaurant();
    const today = partsIn(now, timeZone);
    const hoursOn = (weekday) => weeklyHours.find((h) => h.day === weekday);
    const t = hoursOn(today.weekday);
    if (t && t.opens <= today.hhmm && today.hhmm < t.closes) {
      return { open: true, closesAt: t.closes, nextOpening: null };
    }
    for (let i = 0; i <= 7; i++) {
      const date = new Date(Date.UTC(today.y, today.m - 1, today.d + i));
      const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
      const h = hoursOn(weekday);
      if (!h || (i === 0 && today.hhmm >= h.opens)) continue;
      const at = zonedToUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), h.opens, timeZone);
      const day = i === 0 ? 'today' : i === 1 ? 'tomorrow' : weekday;
      return { open: false, closesAt: null, nextOpening: { day, time: h.opens, at: at.toISOString() } };
    }
    return { open: false, closesAt: null, nextOpening: null };
  }

  // The dishes in season on the restaurant's date (research R3): ended ones are left out, so
  // neither the menu nor search can show them (FR-A5-07).
  dishes(now) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: this.restaurantStore.readRestaurant().timeZone }).format(now);
    return this.restaurantStore.readMenu()
      .filter((d) => d.endDate === null || d.endDate >= today)
      .map(({ version, ...d }) => ({ ...d, soldOut: !d.available || d.stock === 0 })); // no version for customers (004 R12)
  }

  // { type, bytes } of one dish photo, or null (004 research R19).
  getPhoto(id) {
    return this.restaurantStore.readPhoto(id);
  }

  getMenu() {
    const { name } = this.restaurantStore.readRestaurant();
    const now = this.now();
    return { restaurant: { name }, ...this.openStatus(now), dishes: this.dishes(now) };
  }

  // One transaction: a known submission returns its order, never counted; else the order limit
  // for address, validate, create, and count it (contracts/ordering-api.md, Order of checks;
  // plan "The order limit sits inside that transaction"). Returns { order } or { refusal }.
  placeOrder(submissionId, items, address) {
    let counted = null; // the time recorded, taken back out if the COMMIT fails
    try {
      return this.orderStore.transaction(() => {
        const existing = this.orderStore.findBySubmission(submissionId);
        if (existing) return { order: existing };
        const now = this.now();
        if (!this.orderLimit.allows(address, now.getTime())) return { refusal: { reason: 'too_many_orders' } };
        const refusal = this.validate(items, now);
        if (refusal) return { refusal };
        const order = this.orderStore.createOrder(submissionId, items, now);
        counted = now.getTime();
        this.orderLimit.record(address, counted);
        return { order };
      });
    } catch (err) {
      if (counted !== null) this.orderLimit.forget(address, counted);
      throw err;
    }
  }

  // The first failing check, or null (FR-A3-07 to -11, -27, FR-A5-03, -08).
  validate(items, now) {
    if (Array.isArray(items) && items.length === 0) return { reason: 'empty_cart' };
    if (!Array.isArray(items) || !items.every(isLine) || new Set(items.map((i) => i.dishCode)).size !== items.length) {
      return { reason: 'bad_items' };
    }
    const badQuantity = items.find((i) => !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 99);
    if (badQuantity) return { reason: 'bad_quantity', dishCode: badQuantity.dishCode };

    const status = this.openStatus(now);
    if (!status.open) return { reason: 'closed', nextOpening: status.nextOpening };

    const dishes = this.dishes(now);
    const changes = items.flatMap((seen) => changesFor(seen, dishes.find((d) => d.code === seen.dishCode)));
    return changes.length ? { reason: 'menu_changed', changes, dishes } : null;
  }
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isLine = (i) =>
  isObject(i) &&
  typeof i.dishCode === 'string' &&
  typeof i.price === 'number' &&
  typeof i.name === 'string' &&
  typeof i.containsNuts === 'boolean' &&
  Array.isArray(i.tags) && i.tags.every((t) => typeof t === 'string');

// A diet tag the customer saw that is gone refuses the order; spicy and added tags never do.
const DIET_TAGS = ['vegan', 'vegetarian', 'gluten free', 'nut free'];

// Every change for one line, in the order of the changes[] table. name is the name seen.
function changesFor(seen, dish) {
  const base = { dishCode: seen.dishCode, name: seen.name };
  if (!dish) return [{ ...base, change: 'ended' }];
  if (dish.soldOut) return [{ ...base, change: 'sold_out' }];
  const out = [];
  if (seen.quantity > dish.stock) out.push({ ...base, change: 'stock', to: dish.stock });
  if (seen.price !== dish.price) out.push({ ...base, change: 'price', from: seen.price, to: dish.price });
  if (seen.name !== dish.name) out.push({ ...base, change: 'renamed', from: seen.name, to: dish.name });
  if (!seen.containsNuts && dish.containsNuts) out.push({ ...base, change: 'contains_nuts' });
  for (const tag of DIET_TAGS) {
    if (seen.tags.includes(tag) && !dish.tags.includes(tag)) out.push({ ...base, change: 'lost_tag', tag });
  }
  return out;
}
