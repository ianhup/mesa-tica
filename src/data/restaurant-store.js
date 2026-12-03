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
      }));
  }

  readRestaurant() {
    const r = this.db.prepare('SELECT * FROM Restaurant WHERE id = 1').get();
    return r && { ...r, weeklyHours: JSON.parse(r.weeklyHours) };
  }
}
