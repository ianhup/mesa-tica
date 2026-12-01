// TrackingController (module C): the order behind a tracking link (003 plan, Class to module map).
// The token is the only key; every miss is { reason: 'not_found' } (research R1).
import { time, secondsLabel } from '../time.js';

const TOKEN = /^[A-Za-z0-9_-]{22}$/;

export class TrackingController {
  constructor({ orderStore, restaurantStore, now }) {
    this.orderStore = orderStore;
    this.restaurantStore = restaurantStore;
    this.now = now;
  }

  // The answer in contracts/tracking-api.md, built key by key so no other field can reach the page
  // (research R3), or { reason: 'not_found' }.
  getTracking(token) {
    if (typeof token !== 'string' || !TOKEN.test(token)) return { reason: 'not_found' };
    const o = this.orderStore.findByToken(token);
    if (!o) return { reason: 'not_found' };
    const now = this.now();
    const zone = this.restaurantStore.readRestaurant().timeZone;
    const at = (t) => time(t, now, zone);
    return {
      number: o.number,
      status: o.status,
      placed: at(o.submittedAt),
      statusTime: o.status === 'Received' || !o.statusChangedAt ? null : at(o.statusChangedAt),
      lines: o.lines.map((l) => ({ dishName: l.dishName, quantity: l.quantity })),
      total: o.total,
      cancellationReason: o.cancellationReason,
      pickupInstructions: null, // C3
      contact: null, // C3, C5
      gotIt: o.customerConfirmedAt ? at(o.customerConfirmedAt) : null,
      canConfirm: false, // C4
      note: o.note ? { text: o.note.text, sent: at(o.note.sentAt), seen: o.note.handled } : null,
      noteOpen: false, // C5
      checked: { at: now.toISOString(), label: secondsLabel(zone, now) },
    };
  }
}
