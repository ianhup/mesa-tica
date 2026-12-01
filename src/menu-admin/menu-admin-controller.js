// MenuAdminController (module M): the staff menu list and dish saves (004 plan, research R3 to R11).
// The clock now() and the restaurant zone are passed in.
import { time, todayIn } from '../time.js';

// soldOutWhy (data-model.md "Derived, never stored").
const why = (d) => (!d.available && d.stock === 0 ? 'both' : !d.available ? 'staff' : d.stock === 0 ? 'empty' : null);

// The contract's dish object, key by key in its order. Every answer that returns a dish uses it.
export const dishView = (d, today) => ({
  code: d.code,
  name: d.name,
  description: d.description,
  ingredients: d.ingredients,
  price: d.price,
  tags: d.tags,
  containsNuts: d.containsNuts,
  available: d.available,
  stock: d.stock,
  endDate: d.endDate,
  version: d.version,
  soldOut: !d.available || d.stock === 0,
  soldOutWhy: why(d),
  ended: d.endDate !== null && d.endDate < today,
});

const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = Number.isSafeInteger;

// The fields a save may send and their JSON types (contracts/menu-admin-api.md). Later stories add theirs.
const FIELDS = { available: 'boolean', stock: 'string' };

// 400 unless version is whole, changes is an object of known fields with the right types, and
// stockSeen is whole when stock is sent (research R6). The page never sends anything else.
function badShape(version, stockSeen, changes) {
  if (!whole(version) || !isObject(changes)) return true;
  if (Object.entries(changes).some(([k, v]) => !Object.hasOwn(FIELDS, k) || typeof v !== FIELDS[k])) return true;
  return Object.hasOwn(changes, 'stock') && !whole(stockSeen);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Parses the fields as typed (research R6). values: the parsed fields that differ from dish;
// errors: one code per refused field. Pure.
export function checkDish(dish, changes, today) {
  const values = {};
  const errors = {};
  if (Object.hasOwn(changes, 'stock')) {
    const typed = changes.stock.trim();
    if (/^\d+$/.test(typed) && Number(typed) <= 999) values.stock = Number(typed);
    else errors.stock = 'stock_format';
  }
  if (Object.hasOwn(changes, 'available')) values.available = changes.available;
  // Back in stock needs some left (FR-M2-03); setting only the stock to 0 is fine (FR-M2-04, -06).
  if (changes.available === true && !errors.stock && (values.stock ?? dish.stock) === 0) errors.stock = 'stock_required';
  for (const k of Object.keys(values)) if (dish && same(values[k], dish[k])) delete values[k];
  return { values, errors };
}

export class MenuAdminController {
  constructor({ restaurantStore, orderStore, now, timeZone }) {
    this.restaurantStore = restaurantStore;
    this.orderStore = orderStore;
    this.now = now;
    this.timeZone = timeZone;
  }

  // Every dish, sold out and ended too, in name order (FR-M1-05 to -07).
  listDishes() {
    const now = this.now();
    const today = todayIn(this.timeZone, now);
    return {
      updated: time(now, now, this.timeZone),
      today,
      dishes: this.restaurantStore.readMenu().sort(byName).map((d) => dishView(d, today)),
    };
  }

  // One save, one transaction (research R4). Returns { dish } or { refusal }. employee is the
  // session's username, never one from the body.
  saveDish(code, version, stockSeen, changes, employee) {
    if (badShape(version, stockSeen, changes)) return { refusal: { reason: 'bad_request' } };
    return this.orderStore.transaction(() => {
      const now = this.now();
      const today = todayIn(this.timeZone, now);
      const find = () => this.restaurantStore.readMenu().find((d) => d.code === code);
      const dish = find();
      if (!dish) return { refusal: { reason: 'not_found' } };
      const { values, errors } = checkDish(dish, changes, today);
      if (Object.keys(errors).length) return { refusal: { reason: 'invalid', errors } };
      // Orders lower the stock without a new version, so a different stock means orders took some (R5).
      if (Object.hasOwn(values, 'stock') && dish.stock !== stockSeen) {
        return { refusal: { reason: 'stock_changed', ordered: stockSeen - dish.stock, left: dish.stock, dish: dishView(dish, today) } };
      }
      if (!Object.keys(values).length) return { dish: dishView(dish, today) };
      this.restaurantStore.updateDish(code, dish.version, values, employee, now.toISOString());
      return { dish: dishView(find(), today) };
    });
  }
}
