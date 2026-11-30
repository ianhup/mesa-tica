// The data sets the browser checks run on (005 data-model.md, Demo set).
// The order and staff roles wait for 002's routes; longTextSet waits for 004's
// POST /api/staff/menu (005 research R11).

// server is what test/helpers.js startServer returns. The menu roles are setup's seed dishes,
// so nothing is placed yet.
export async function demoSet(server) {
  return {
    dishes: {
      plain: { code: 'M1', name: 'Chicken casado' },
      soldOut: { code: 'M3', name: 'Fish casado' },
      lowStock: { code: 'S1', name: 'Beef empanada' },
      nuts: { code: 'D1', name: 'Horchata' },
      seasonal: { code: 'D3', name: 'Piña natural' },
    },
    cart: [
      { dishCode: 'M1', quantity: 1 },
      { dishCode: 'S2', quantity: 1 },
      { dishCode: 'D2', quantity: 2 },
    ],
  };
}
