// RestaurantStore: reads the restaurant row and the menu (research R5).
// Rows come back with a null prototype, so they are mapped to plain objects.
export class RestaurantStore {
  constructor(db) {
    this.db = db;
  }

  readMenu() {
    return this.db
      .prepare('SELECT * FROM Dish ORDER BY rowid')
      .all()
      .map((d) => ({
        code: d.code,
        name: d.name,
        description: d.description,
        price: d.price,
        available: d.available === 1,
        ingredients: JSON.parse(d.ingredients),
        tags: JSON.parse(d.tags),
        containsNuts: d.containsNuts === 1,
        stock: d.stock,
        endDate: d.endDate,
        photo: d.photoId ? `/photos/${d.photoId}` : null, // the address only, never the bytes (004 R16)
        version: d.version,
      }));
  }

  // One photo's { type, bytes }, or null (004 research R19).
  readPhoto(id) {
    const p = this.db.prepare('SELECT type, bytes FROM DishPhoto WHERE id = ?').get(id);
    return p ? { type: p.type, bytes: Buffer.from(p.bytes) } : null;
  }

  // One saved staff change (004 research R4, R9): the changed columns and version + 1, only on the
  // version given, then one DishChange per changed field with the old and new values as JSON.
  // Throws unless exactly 1 row changed. Call inside OrderStore.transaction.
  // values.photo, when there, is { type, bytes } or null (004 research R16): the new DishPhoto row
  // is written first and named in the same UPDATE, the old row is deleted after it, and the
  // history gets the addresses, never the bytes.
  updateDish(code, version, values, employee, at) {
    const old = this.readMenu().find((d) => d.code === code);
    const { photo, ...rest } = values;
    const cols = Object.entries(rest).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v]);
    const after = { ...values };
    if (Object.hasOwn(values, 'photo')) {
      const id = photo && Number(this.db.prepare('INSERT INTO DishPhoto (type, bytes) VALUES (?, ?)').run(photo.type, photo.bytes).lastInsertRowid);
      cols.push(['photoId', id || null]);
      after.photo = id ? `/photos/${id}` : null;
    }
    const set = [...cols.map(([k]) => `${k} = ?`), 'version = version + 1'].join(', ');
    const r = this.db.prepare(`UPDATE Dish SET ${set} WHERE code = ? AND version = ?`).run(...cols.map(([, v]) => v), code, version);
    if (r.changes !== 1) throw new Error(`dish ${code} is not at version ${version}`);
    if (Object.hasOwn(values, 'photo') && old.photo) this.db.prepare('DELETE FROM DishPhoto WHERE id = ?').run(Number(old.photo.split('/')[2]));
    const insert = this.db.prepare(
      'INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const [field, v] of Object.entries(after)) {
      insert.run(code, field, JSON.stringify(old[field]), JSON.stringify(v), employee, at, version + 1);
    }
  }

  // A new dish (research R8): rowid max + 1 and code N<rowid>, never reused since dishes are never
  // deleted; on sale at version 1, with one 'added' history row. Call inside OrderStore.transaction.
  addDish(values, employee, at) {
    const { rowid } = this.db.prepare('SELECT coalesce(max(rowid), 0) + 1 AS rowid FROM Dish').get();
    const code = `N${rowid}`;
    this.db
      .prepare(
        `INSERT INTO Dish (rowid, code, name, description, price, available, ingredients, tags, containsNuts, stock, endDate, version)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 1)`,
      )
      .run(rowid, code, values.name, values.description, values.price, JSON.stringify(values.ingredients),
        JSON.stringify(values.tags), Number(values.containsNuts), values.stock, values.endDate ?? null);
    this.db
      .prepare(
        `INSERT INTO DishChange (dishCode, field, oldValue, newValue, employeeId, changedAt, version)
         VALUES (?, 'added', NULL, NULL, ?, ?, 1)`,
      )
      .run(code, employee, at);
    return code;
  }

  // Every DishChange of the dish, newest first, with the employee's name (research R9). Removed
  // employees keep their row, so their name stays (FR-M5-04).
  readChanges(code) {
    return this.db
      .prepare(
        `SELECT c.field, c.oldValue, c.newValue, e.displayName AS employee, c.changedAt, c.version
         FROM DishChange c JOIN Employee e ON e.username = c.employeeId
         WHERE c.dishCode = ? ORDER BY c.id DESC`,
      )
      .all(code)
      .map((c) => ({
        field: c.field,
        from: JSON.parse(c.oldValue),
        to: JSON.parse(c.newValue),
        employee: c.employee,
        changedAt: c.changedAt,
        version: c.version,
      }));
  }

  readRestaurant() {
    const r = this.db.prepare('SELECT * FROM Restaurant WHERE id = 1').get();
    return r && { ...r, weeklyHours: JSON.parse(r.weeklyHours) };
  }
}
