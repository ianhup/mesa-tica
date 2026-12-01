// The data sets the browser checks run on (005 data-model.md, Demo set).
// longTextSet waits for 004's POST /api/staff/menu (005 research R11).
import { STAFF, placeOrder, signIn, staffFetch } from '../helpers.js';

// The demo orders, placed in this order (005 data-model.md), then moved by luis (002 T101).
const ORDERS = [
  ['received', [{ dishCode: 'M1', quantity: 1 }, { dishCode: 'S2', quantity: 1 }, { dishCode: 'D2', quantity: 2 }], []],
  ['preparing', [{ dishCode: 'M2', quantity: 1 }], ['Preparing']],
  ['ready', [{ dishCode: 'S2', quantity: 2 }], ['Preparing', 'Ready']],
  ['collected', [{ dishCode: 'D1', quantity: 1 }], ['Preparing', 'Ready', 'Collected']],
  ['cancelled', [{ dishCode: 'M1', quantity: 1 }], ['Cancelled']],
];
const RICE = 'We ran out of rice today. Sorry!';
// The note on #4, sent at 11:25 through 003's note route (002 T110, 003 T160).
export const NOTE = { text: 'My horchata was missing from the bag.', sentAt: '2026-11-30T17:25:00.000Z' };

// server is what test/helpers.js startServer returns, on an open moment.
export async function demoSet(server) {
  const orders = {};
  const tracking = {}; // role → tracking token, cut from the trackingLink
  for (const [role, items] of ORDERS) {
    const { number, trackingLink } = await placeOrder(server, items);
    orders[role] = number;
    tracking[role] = trackingLink.slice('/track/'.length);
  }
  const cookie = await signIn(server, 'luis');
  for (const [role, , path] of ORDERS) {
    for (const [i, to] of path.entries()) {
      const body = { version: i + 1, to, ...(to === 'Cancelled' ? { reason: RICE } : {}) };
      const res = await staffFetch(server, `/api/staff/orders/${orders[role]}/status`, { method: 'POST', cookie, body });
      if (res.status !== 200) throw new Error(`demo #${orders[role]} to ${to} got ${res.status}: ${await res.text()}`);
    }
  }
  // The note goes through the route, as a customer sends it, with the server clock set back to
  // NOTE.sentAt for the one request and then forward again.
  const noteUrl = `${server.baseUrl}/api/track/${tracking.collected}`;
  const { checked } = await (await fetch(noteUrl)).json();
  const back = Date.parse(NOTE.sentAt) - Date.parse(checked.at);
  await server.clock.advance(back);
  const sent = await fetch(`${noteUrl}/note`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: NOTE.text }),
  });
  await server.clock.advance(-back);
  if (sent.status !== 200) throw new Error(`demo note got ${sent.status}: ${await sent.text()}`);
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
    tracking, // role → tracking token
  };
}
