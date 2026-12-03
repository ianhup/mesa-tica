// npm run setup: migrate, then add the restaurant, the menu and the staff accounts only if
// missing (research R19; 002 research R11, contracts/staff-commands.md).
import { openDb, migrate } from '../src/db.js';
import { hashPassword } from '../src/staff/password.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const RESTAURANT = {
  name: 'Mesa Tica',
  timeZone: 'America/Costa_Rica',
  weeklyHours: DAYS.map((day) => ({ day, opens: '10:00', closes: '21:00' })),
  collectionInstructions:
    'Collect at the Mesa Tica pickup counter. Show your order number and pay at collection.',
  contact: 'demo-contact@example.invalid (Demo contact, not monitored)',
};

// [code, name, description, price, available, ingredients, tags, containsNuts, stock, endDate]
const DISHES = [
  ['M1', 'Chicken casado', 'Rice, beans, chicken, salad and plantain.', 4500, 1, ['rice', 'beans', 'chicken', 'salad', 'plantain'], ['gluten free', 'nut free'], 0, 40, null],
  ['M2', 'Vegetarian casado', 'Rice, beans, vegetables, salad and plantain.', 4000, 1, ['rice', 'beans', 'vegetables', 'salad', 'plantain'], ['vegetarian', 'gluten free', 'nut free'], 0, 30, null],
  ['M3', 'Fish casado', 'Rice, beans, fish and salad.', 5000, 0, ['rice', 'beans', 'fish', 'salad'], ['gluten free', 'nut free'], 0, 20, null],
  ['M4', 'Cordon bleu', 'Breaded fillet filled with ham and cheese, with fries.', 5500, 1, ['chicken', 'ham', 'cheese', 'breadcrumbs', 'potato'], ['nut free'], 0, 15, null],
  ['S1', 'Beef empanada', 'Corn pastry filled with seasoned beef.', 1500, 1, ['corn dough', 'beef', 'onion', 'chili'], ['gluten free', 'spicy', 'nut free'], 0, 3, null],
  ['S2', 'Cheese empanada', 'Corn pastry filled with cheese.', 1400, 1, ['corn dough', 'cheese'], ['vegetarian', 'gluten free', 'nut free'], 0, 25, null],
  ['S3', 'Garden salad', 'Lettuce, tomato and cucumber.', 2500, 1, ['lettuce', 'tomato', 'cucumber', 'lime'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], 0, 20, null],
  ['S4', 'Plantain side', 'Sweet fried plantain.', 1200, 1, ['ripe plantain', 'oil'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], 0, 30, null],
  ['T1', 'Tres leches', 'Sponge cake soaked in three milks.', 2200, 1, ['flour', 'eggs', 'milk', 'cream', 'sugar'], ['vegetarian', 'nut free'], 0, 12, null],
  ['D1', 'Horchata', 'Rice drink, 350 mL.', 1300, 1, ['rice', 'milk', 'cinnamon', 'almonds'], ['vegetarian', 'gluten free'], 1, 30, null],
  ['D2', 'Iced tea', 'Unsweetened tea, 350 mL.', 1000, 1, ['black tea', 'water', 'lime'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], 0, 50, null],
  ['D3', 'Piña natural', 'Fresh pineapple drink, 350 mL.', 1500, 1, ['piña', 'water'], ['vegan', 'vegetarian', 'gluten free', 'nut free'], 0, 20, '2026-12-31'],
];

// [username, displayName, variable]. A password is never printed, logged or saved in clear.
const STAFF = [
  ['luis', 'Luis', 'LUIS_PASSWORD'],
  ['elena', 'Elena', 'ELENA_PASSWORD'],
];

const db = openDb();
migrate(db);

const isEmpty = (table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n === 0;

// Hashed before the transaction: nothing may await inside it.
const newStaff = [];
const notes = [];
for (const [username, displayName, variable] of STAFF) {
  if (db.prepare('SELECT 1 FROM Employee WHERE username = ?').get(username)) continue;
  const password = process.env[variable];
  if (!password) {
    notes.push(`${username} not created: set ${variable}.`);
    continue;
  }
  newStaff.push([username, displayName, await hashPassword(password)]);
}

db.exec('BEGIN IMMEDIATE');
try {
  if (isEmpty('Restaurant')) {
    const r = RESTAURANT;
    db.prepare(
      `INSERT INTO Restaurant (id, name, timeZone, weeklyHours, collectionInstructions, contact)
       VALUES (1, ?, ?, ?, ?, ?)`,
    ).run(r.name, r.timeZone, JSON.stringify(r.weeklyHours), r.collectionInstructions, r.contact);
  }
  if (isEmpty('Dish')) {
    const insert = db.prepare(
      `INSERT INTO Dish (code, name, description, price, available, ingredients, tags, containsNuts, stock, endDate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const [code, name, desc, price, available, ingredients, tags, nuts, stock, endDate] of DISHES) {
      insert.run(code, name, desc, price, available, JSON.stringify(ingredients), JSON.stringify(tags), nuts, stock, endDate);
    }
  }
  const addEmployee = db.prepare(
    'INSERT OR IGNORE INTO Employee (username, displayName, passwordHash, onStaff) VALUES (?, ?, ?, 1)',
  );
  for (const [username, displayName, hash] of newStaff) {
    if (addEmployee.run(username, displayName, hash).changes === 1) notes.push(`${username} created.`);
  }
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}
db.close();
for (const note of notes) console.log(note);
console.log('setup done');
