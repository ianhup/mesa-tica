// The data sets the browser checks run on (005 data-model.md, Demo set).
// longTextSet waits for 004's POST /api/staff/menu (005 research R11).
import { STAFF, placeOrder, signIn, staffFetch } from '../helpers.js';

// The demo orders, placed in this order (005 data-model.md), then moved by luis (002 T101).
// The note comes with B4 (002 T110).
const ORDERS = [
  ['received', [{ dishCode: 'M1', quantity: 1 }, { dishCode: 'S2', quantity: 1 }, { dishCode: 'D2', quantity: 2 }], []],
  ['preparing', [{ dishCode: 'M2', quantity: 1 }], ['Preparing']],
  ['ready', [{ dishCode: 'S2', quantity: 2 }], ['Preparing', 'Ready']],
  ['collected', [{ dishCode: 'D1', quantity: 1 }], ['Preparing', 'Ready', 'Collected']],
  ['cancelled', [{ dishCode: 'M1', quantity: 1 }], ['Cancelled']],
];
const RICE = 'We ran out of rice today. Sorry!';

// server is what test/helpers.js startServer returns, on an open moment.
export async function demoSet(server) {
  const orders = {};
  for (const [role, items] of ORDERS) orders[role] = (await placeOrder(server, items)).number;
  const cookie = await signIn(server, 'luis');
  for (const [role, , path] of ORDERS) {
    for (const [i, to] of path.entries()) {
      const body = { version: i + 1, to, ...(to === 'Cancelled' ? { reason: RICE } : {}) };
      const res = await staffFetch(server, `/api/staff/orders/${orders[role]}/status`, { method: 'POST', cookie, body });
      if (res.status !== 200) throw new Error(`demo #${orders[role]} to ${to} got ${res.status}: ${await res.text()}`);
    }
  }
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
    staff: { user: 'luis', password: STAFF.luis.password },
    orders, // role → order number
  };
}
