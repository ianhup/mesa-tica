// The Cart module alone, with a Map-backed fake storage (contracts/cart-module.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cart } from '../public/js/cart.js';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    map: m,
  };
}

// Menu entries in the GET /api/menu shape (seed values).
const dish = (code, name, price, extra = {}) => ({
  code, name, price, description: '', available: true, soldOut: false,
  ingredients: [], tags: ['nut free'], containsNuts: false, stock: 40, endDate: null, ...extra,
});
const M1 = dish('M1', 'Chicken casado', 4500, { tags: ['gluten free', 'nut free'] });
const S2 = dish('S2', 'Cheese empanada', 1400);
const D2 = dish('D2', 'Iced tea', 1000);
const M3 = dish('M3', 'Fish casado', 5000, { available: false, soldOut: true });

const OK = { ok: true };

function checkCart() {
  const cart = new Cart(fakeStorage());
  cart.add(M1);
  cart.add(S2);
  cart.add(D2);
  cart.add(D2);
  return cart;
}

test('FR-A2-01 add, setQuantity and remove', () => {
  const cart = new Cart(fakeStorage());
  assert.deepStrictEqual(cart.add(M1), OK);
  assert.deepStrictEqual(cart.setQuantity('M1', '3'), OK);
  assert.equal(cart.lines()[0].quantity, 3);
  assert.deepStrictEqual(cart.remove('M1'), OK);
  assert.deepStrictEqual(cart.lines(), []);
});

test('FR-A2-01 adding a dish already in the cart adds 1 to its line; at 99 it returns max_99', () => {
  const cart = new Cart(fakeStorage());
  const plenty = { ...M1, stock: 999 }; // 99 must be below the stock, or only_left comes first
  cart.add(plenty);
  assert.deepStrictEqual(cart.add(plenty), OK);
  assert.equal(cart.lines().length, 1);
  assert.equal(cart.lines()[0].quantity, 2);
  cart.setQuantity('M1', '99');
  assert.deepStrictEqual(cart.add(plenty), { ok: false, error: 'max_99' });
  assert.equal(cart.lines()[0].quantity, 99);
});

test('FR-A1-04 add of a sold-out dish returns sold_out', () => {
  const cart = new Cart(fakeStorage());
  assert.deepStrictEqual(cart.add(M3), { ok: false, error: 'sold_out' });
  assert.deepStrictEqual(cart.lines(), []);
});

test('FR-A2-02 FR-A2-03 a quantity that is not a whole number from 1 to 99 is refused and the previous one kept', () => {
  const cart = new Cart(fakeStorage());
  cart.add(M1);
  cart.setQuantity('M1', '2');
  for (const bad of ['0', '-1', '1.5', 'abc', '100', '', '1e1', '+2']) {
    assert.deepStrictEqual(cart.setQuantity('M1', bad), { ok: false, error: 'whole_number' }, JSON.stringify(bad));
    assert.equal(cart.lines()[0].quantity, 2, JSON.stringify(bad));
  }
  assert.deepStrictEqual(cart.setQuantity('M1', ' 3 '), OK);
  assert.equal(cart.lines()[0].quantity, 3);
});

test('FR-A2-04 lines() gives each line name, price and quantity', () => {
  const lines = checkCart().lines();
  assert.deepStrictEqual(
    lines.map(({ dishCode, name, price, quantity }) => ({ dishCode, name, price, quantity })),
    [
      { dishCode: 'M1', name: 'Chicken casado', price: 4500, quantity: 1 },
      { dishCode: 'S2', name: 'Cheese empanada', price: 1400, quantity: 1 },
      { dishCode: 'D2', name: 'Iced tea', price: 1000, quantity: 2 },
    ],
  );
  assert.deepStrictEqual(lines[0], {
    dishCode: 'M1', quantity: 1, price: 4500, name: 'Chicken casado',
    containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40,
  });
  lines[0].quantity = 50; // a copy
  assert.equal(checkCart().lines()[0].quantity, 1);
});

test('FR-A2-05 FR-A2-06 total is 7900, 8900 after D2 is set to 3, and 6500 after S2 is removed', () => {
  const cart = checkCart();
  assert.equal(cart.total(), 7900);
  assert.equal(cart.count(), 4);
  cart.setQuantity('D2', '3');
  assert.equal(cart.total(), 8900);

  const other = checkCart();
  other.remove('S2');
  assert.equal(other.total(), 6500);
  assert.equal(new Cart(fakeStorage()).total(), 0);
});

test('FR-A2-07 a new Cart on the same storage has the same lines', () => {
  const storage = fakeStorage();
  const cart = new Cart(storage);
  cart.add(M1);
  cart.add(D2);
  cart.setQuantity('D2', '2');
  assert.ok(storage.map.has('mesa-tica.cart'), 'saved under mesa-tica.cart');
  assert.deepStrictEqual(new Cart(storage).lines(), cart.lines());
  assert.equal(new Cart(storage).total(), 6500);
});

// --- Story A3: the submission and the lock (contracts/cart-module.md, research R18) ---

test('FR-A3-03 getSubmission() creates a 32-hex-character id once, and keeps it after a reload', () => {
  const storage = fakeStorage();
  const cart = new Cart(storage);
  cart.add(M1);
  cart.add(D2);
  const first = cart.getSubmission();
  assert.match(first.submissionId, /^[0-9a-f]{32}$/);
  assert.deepStrictEqual(first.items, [
    { dishCode: 'M1', quantity: 1, price: 4500, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'] },
    { dishCode: 'D2', quantity: 1, price: 1000, name: 'Iced tea', containsNuts: false, tags: ['nut free'] },
  ]);
  assert.equal(cart.getSubmission().submissionId, first.submissionId);
  assert.equal(new Cart(storage).getSubmission().submissionId, first.submissionId);
  assert.notEqual(new Cart(fakeStorage()).getSubmission().submissionId, first.submissionId);
});

test('FR-A3-24 while locked, add, setQuantity and remove return locked; unlock() keeps the lines and id', () => {
  const storage = fakeStorage();
  const cart = new Cart(storage);
  cart.add(M1);
  assert.equal(cart.isLocked(), false);
  const { submissionId } = cart.getSubmission();
  assert.equal(cart.isLocked(), true);
  assert.equal(new Cart(storage).isLocked(), true, 'the lock survives a reload');
  const locked = { ok: false, error: 'locked' };
  assert.deepStrictEqual(cart.add(S2), locked);
  assert.deepStrictEqual(cart.add(M1), locked);
  assert.deepStrictEqual(cart.setQuantity('M1', '5'), locked);
  assert.deepStrictEqual(cart.remove('M1'), locked);
  assert.deepStrictEqual(cart.lines().map((l) => [l.dishCode, l.quantity]), [['M1', 1]]);
  cart.unlock();
  assert.equal(cart.isLocked(), false);
  assert.deepStrictEqual(cart.lines().map((l) => [l.dishCode, l.quantity]), [['M1', 1]]);
  assert.equal(cart.getSubmission().submissionId, submissionId);
});

test('FR-A3-11 updatePrices(menu) rewrites the lines from the menu, unlocks and keeps the id', () => {
  const cart = new Cart(fakeStorage());
  cart.add({ ...M1, price: 4000 });
  cart.add(dish('S1', 'Beef empanada', 1500, { stock: 40 }));
  cart.setQuantity('S1', '5');
  cart.add(dish('M3', 'Fish casado', 5000)); // sold out since
  cart.add(dish('X9', 'Ghost dish', 900)); // gone from the menu
  cart.add(dish('T1', 'Tres leches', 2200, { tags: ['vegetarian', 'nut free'] }));
  const { submissionId } = cart.getSubmission();

  cart.updatePrices([
    M1,
    dish('S1', 'Beef empanada', 1500, { stock: 3 }),
    M3,
    dish('T1', 'Tres leches de coco', 2300, { tags: ['vegetarian'], containsNuts: true, stock: 9 }),
  ]);
  assert.equal(cart.isLocked(), false);
  assert.deepStrictEqual(cart.lines(), [
    { dishCode: 'M1', quantity: 1, price: 4500, name: 'Chicken casado', containsNuts: false, tags: ['gluten free', 'nut free'], stock: 40 },
    { dishCode: 'S1', quantity: 3, price: 1500, name: 'Beef empanada', containsNuts: false, tags: ['nut free'], stock: 3 },
    { dishCode: 'T1', quantity: 1, price: 2300, name: 'Tres leches de coco', containsNuts: true, tags: ['vegetarian'], stock: 9 },
  ]);
  assert.equal(cart.getSubmission().submissionId, submissionId);
});

test('FR-A3-21 the lines and id are cleared only by clear()', () => {
  const storage = fakeStorage();
  const cart = new Cart(storage);
  cart.add(M1);
  const { submissionId } = cart.getSubmission();
  cart.unlock();
  cart.updatePrices([M1]);
  assert.equal(cart.lines().length, 1);
  assert.equal(cart.getSubmission().submissionId, submissionId);
  cart.clear();
  assert.deepStrictEqual(cart.lines(), []);
  assert.equal(cart.isLocked(), false);
  assert.deepStrictEqual(new Cart(storage).lines(), []);
  cart.add(D2);
  assert.notEqual(cart.getSubmission().submissionId, submissionId);
});

// --- Story A5: no more than the stock left (contracts/cart-module.md) ---

test('FR-A5-02 setQuantity above the stock and add at the stock return only_left with left and keep the quantity', () => {
  const S1 = dish('S1', 'Beef empanada', 1500, { stock: 3 });
  const cart = new Cart(fakeStorage());
  cart.add(S1);
  cart.setQuantity('S1', '2');
  assert.deepStrictEqual(cart.setQuantity('S1', '4'), { ok: false, error: 'only_left', left: 3 });
  assert.equal(cart.lines()[0].quantity, 2);
  assert.deepStrictEqual(cart.setQuantity('S1', '100'), { ok: false, error: 'whole_number' });
  assert.deepStrictEqual(cart.setQuantity('S1', '3'), OK);
  assert.deepStrictEqual(cart.add(S1), { ok: false, error: 'only_left', left: 3 });
  assert.equal(cart.lines()[0].quantity, 3);
  assert.equal(cart.total(), 4500);
});
