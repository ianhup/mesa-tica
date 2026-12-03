// MenuAdminController (module M): the staff menu list and dish saves (004 plan, research R3 to R11).
// The clock now() and the restaurant zone are passed in.
import { time, todayIn } from '../time.js';
import { normalize, FILTER_TAGS as TAGS } from '../../public/js/menu-filter.js';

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
  photo: d.photo,
  version: d.version,
  soldOut: !d.available || d.stock === 0,
  soldOutWhy: why(d),
  ended: d.endDate !== null && d.endDate < today,
});

const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = Number.isSafeInteger;

// A real calendar day as 'YYYY-MM-DD' (research R10); the date input never sends anything else.
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

// The fields a save may send and their JSON types (contracts/menu-admin-api.md). Later stories add theirs.
const text = (v) => typeof v === 'string';
const bool = (v) => typeof v === 'boolean';
const FIELDS = {
  name: text,
  description: text,
  ingredients: text,
  price: text,
  tags: (v) => Array.isArray(v) && v.every(text),
  containsNuts: bool,
  available: bool,
  stock: text,
  endDate: (v) => v === null || isDay(v),
  // null, or base64 with no data: prefix (research R17, R18). Empty text passes, so an empty file
  // gets photo_invalid like any other bad file.
  photo: (v) => v === null || (typeof v === 'string' && v.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(v)),
};
const knownFields = (fields) => Object.entries(fields).every(([k, v]) => Object.hasOwn(FIELDS, k) && FIELDS[k](v));

// The type a photo's first bytes show, or null (research R18): JPEG, PNG or WebP only.
const MAX_PHOTO = 1048576;
function photoType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// 400 unless version is whole, changes is an object of known fields with the right types, and
// stockSeen is whole when stock is sent (research R6). The page never sends anything else.
function badShape(version, stockSeen, changes) {
  if (!whole(version) || !isObject(changes) || !knownFields(changes)) return true;
  return Object.hasOwn(changes, 'stock') && !whole(stockSeen);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// An add sends every field but available (research R8).
const badAdd = (fields) => !isObject(fields) || ['available', 'photo'].some((k) => Object.hasOwn(fields, k)) || !knownFields(fields);

// Trimmed text of 1 to max characters, else the field's required or too-long code.
function checkText(field, typed, max) {
  const t = typed.trim();
  if (!t) return { error: `${field}_required` };
  return t.length > max ? { error: `${field}_too_long` } : { value: t };
}

// A missing field on an add is its required or format code (research R8).
const MISSING = {
  name: 'name_required', description: 'description_required', ingredients: 'ingredients_required',
  price: 'price_format', stock: 'stock_format', containsNuts: 'nuts_required',
};

// Parses the fields as typed (research R6). dish is null for an add. values: the parsed fields
// that differ from dish; errors: one code per refused field. Pure.
export function checkDish(dish, changes, today) {
  const values = {};
  const errors = {};
  const has = (k) => Object.hasOwn(changes, k);
  if (!dish) {
    for (const [k, code] of Object.entries(MISSING)) if (!has(k)) errors[k] = code;
    if (!has('tags')) values.tags = [];
    if (!has('endDate')) values.endDate = null;
  }
  for (const [field, max] of [['name', 60], ['description', 300]]) {
    if (!has(field)) continue;
    const { value, error } = checkText(field, changes[field], max);
    if (error) errors[field] = error;
    else values[field] = value;
  }
  if (has('ingredients')) {
    const list = changes.ingredients.split(',').map((i) => i.trim()).filter(Boolean);
    if (!list.length) errors.ingredients = 'ingredients_required';
    else if (list.some((i) => i.length > 40)) errors.ingredients = 'ingredient_too_long';
    else values.ingredients = list;
  }
  if (has('price')) {
    const typed = changes.price.trim();
    const n = /^₡?(\d{1,3}(,\d{3})+|\d+)$/.test(typed) ? Number(typed.replace(/[₡,]/g, '')) : NaN;
    if (n >= 1 && n <= 999999) values.price = n;
    else errors.price = 'price_format';
  }
  if (has('tags')) {
    // Distinct tags from the five, stored in their order (FR-M4-08); a repeat is tag_unknown.
    const ok = changes.tags.every((t) => TAGS.includes(t)) && new Set(changes.tags).size === changes.tags.length;
    if (ok) values.tags = TAGS.filter((t) => changes.tags.includes(t));
    else errors.tags = 'tag_unknown';
  }
  if (has('containsNuts')) values.containsNuts = changes.containsNuts;
  if (has('stock')) {
    const typed = changes.stock.trim();
    if (/^\d+$/.test(typed) && Number(typed) <= 999) values.stock = Number(typed);
    else errors.stock = 'stock_format';
  }
  if (Object.hasOwn(changes, 'available')) values.available = changes.available;
  // Only a sent end date is checked, so a dish whose date passed can still be saved (FR-M3-02).
  if (Object.hasOwn(changes, 'endDate')) {
    if (changes.endDate !== null && changes.endDate < today) errors.endDate = 'end_date_past';
    else values.endDate = changes.endDate;
  }
  // A photo is checked by its bytes, never a type the request names (FR-M6-03, -06). null on a
  // dish with no photo is no change (FR-M5-14).
  if (has('photo') && changes.photo !== null) {
    const bytes = Buffer.from(changes.photo, 'base64');
    const type = bytes.length >= 1 && bytes.length <= MAX_PHOTO && photoType(bytes);
    if (type) values.photo = { type, bytes };
    else errors.photo = 'photo_invalid';
  } else if (has('photo') && dish?.photo) values.photo = null;
  // Rules on the dish as it would be saved (R6). A stored dish already passes them.
  const after = { ...dish, ...values };
  if (!errors.tags && after.tags?.includes('vegan') && !after.tags.includes('vegetarian')) errors.tags = 'vegan_needs_vegetarian';
  if (!errors.tags && !errors.containsNuts && after.containsNuts && after.tags?.includes('nut free')) {
    errors.tags = errors.containsNuts = 'nut_free_and_nuts';
  }
  // Back in stock needs some left (FR-M2-03); setting only the stock to 0 is fine (FR-M2-04, -06).
  if (changes.available === true && !errors.stock && after.stock === 0) errors.stock = 'stock_required';
  for (const k of Object.keys(values)) if (dish && same(values[k], dish[k])) delete values[k];
  return { values, errors };
}

// A name is taken when it folds to another dish's name (research R7). Checked against the rows
// read inside the save's transaction, so two adds at once run one after the other (FR-M5-11).
function nameRule(name, menu, code, errors) {
  if (menu.some((d) => d.code !== code && normalize(d.name) === normalize(name))) errors.name = 'name_taken';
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
      const menu = this.restaurantStore.readMenu();
      const dish = menu.find((d) => d.code === code);
      if (!dish) return { refusal: { reason: 'not_found' } };
      // Someone saved since this version was read: say who changed what (FR-M5-07, -09, research R9).
      if (version !== dish.version) {
        return { refusal: { reason: 'conflict', dish: dishView(dish, today), lastChange: this.lastChange(code, dish.version, now) } };
      }
      const { values, errors } = checkDish(dish, changes, today);
      if (Object.hasOwn(values, 'name')) nameRule(values.name, menu, code, errors);
      if (Object.keys(errors).length) return { refusal: { reason: 'invalid', errors } };
      // Orders lower the stock without a new version, so a different stock means orders took some (R5).
      if (Object.hasOwn(values, 'stock') && dish.stock !== stockSeen) {
        return { refusal: { reason: 'stock_changed', ordered: stockSeen - dish.stock, left: dish.stock, dish: dishView(dish, today) } };
      }
      if (!Object.keys(values).length) return { dish: dishView(dish, today) };
      this.restaurantStore.updateDish(code, version, values, employee, now.toISOString());
      return { dish: dishView(find(), today) };
    });
  }

  // A new dish, on sale at version 1 (FR-M4-02, -03, research R8). Returns { dish } or { refusal }.
  addDish(fields, employee) {
    if (badAdd(fields)) return { refusal: { reason: 'bad_request' } };
    return this.orderStore.transaction(() => {
      const now = this.now();
      const today = todayIn(this.timeZone, now);
      const { values, errors } = checkDish(null, fields, today);
      if (!errors.name) nameRule(values.name, this.restaurantStore.readMenu(), null, errors);
      if (Object.keys(errors).length) return { refusal: { reason: 'invalid', errors } };
      const code = this.restaurantStore.addDish(values, employee, now.toISOString());
      return { dish: dishView(this.restaurantStore.readMenu().find((d) => d.code === code), today) };
    });
  }

  // The last save on the dish: its rows all have the dish's current version, one employee and one
  // time (data-model.md "Derived, never stored"). null for a dish nobody has changed.
  lastChange(code, version, now) {
    const rows = this.restaurantStore.readChanges(code).filter((c) => c.version === version).reverse();
    if (!rows.length) return null;
    return {
      employee: rows[0].employee,
      time: time(rows[0].changedAt, now, this.timeZone),
      changes: rows.map(({ field, from, to }) => ({ field, from, to })),
    };
  }

  // Every change to the dish, newest first (FR-M5-03), or not_found.
  getHistory(code) {
    if (!this.restaurantStore.readMenu().some((d) => d.code === code)) return { reason: 'not_found' };
    const now = this.now();
    const entries = this.restaurantStore.readChanges(code).map(({ field, from, to, employee, changedAt, version }) => ({
      field, from, to, employee, time: time(changedAt, now, this.timeZone), version,
    }));
    return { code, entries };
  }
}
