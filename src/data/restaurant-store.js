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
        version: d.version,
      }));
  }

  // One saved staff change (004 research R4): the changed columns and version + 1, only on the
  // version given; throws unless exactly 1 row changed. Call inside OrderStore.transaction.
  // employee and at are for the history rows (M5).
  updateDish(code, version, values, employee, at) {
    const cols = Object.entries(values).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v]);
    const set = [...cols.map(([k]) => `${k} = ?`), 'version = version + 1'].join(', ');
    const r = this.db.prepare(`UPDATE Dish SET ${set} WHERE code = ? AND version = ?`).run(...cols.map(([, v]) => v), code, version);
    if (r.changes !== 1) throw new Error(`dish ${code} is not at version ${version}`);
  }

  readRestaurant() {
    const r = this.db.prepare('SELECT * FROM Restaurant WHERE id = 1').get();
    return r && { ...r, weeklyHours: JSON.parse(r.weeklyHours) };
  }
}
