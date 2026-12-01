// TrackingController (module C): the order behind a tracking link (003 plan, Class to module map).
// The token is the only key; every miss is { reason: 'not_found' } (research R1).
import { time, secondsLabel, todayIn } from '../time.js';

const TOKEN = /^[A-Za-z0-9_-]{22}$/;
const isToken = (token) => typeof token === 'string' && TOKEN.test(token);
const NOTE_MAX = 200;

// A note can be sent while Ready, or Collected on the same restaurant day (FR-C5-01, -03; research R7).
// order is { status, statusChangedAt }, as findByToken gives it. Pure: zone and now are passed in.
export function canSendNote(order, now, zone) {
  if (order.status === 'Ready') return true;
  return order.status === 'Collected' && todayIn(zone, new Date(order.statusChangedAt)) === todayIn(zone, now);
}

export class TrackingController {
  constructor({ orderStore, restaurantStore, now }) {
    this.orderStore = orderStore;
    this.restaurantStore = restaurantStore;
    this.now = now;
  }

  // The answer in contracts/tracking-api.md, or { reason: 'not_found' }.
  getTracking(token) {
    const o = isToken(token) && this.orderStore.findByToken(token);
    return o ? this.answer(o) : { reason: 'not_found' };
  }

  // "I got it" (research R6): { tracking } when Ready (the first tap's time is kept),
  // { reason: 'not_ready', tracking } otherwise, or { reason: 'not_found' }. Never changes the status.
  confirmPickup(token) {
    if (!isToken(token)) return { reason: 'not_found' };
    return this.orderStore.transaction(() => {
      const o = this.orderStore.findByToken(token);
      if (!o) return { reason: 'not_found' };
      if (o.status !== 'Ready') return { reason: 'not_ready', tracking: this.answer(o) };
      if (!o.customerConfirmedAt) this.orderStore.saveConfirmation(o.number, this.now());
      return { tracking: this.answer(this.orderStore.findByToken(token)) };
    });
  }

  // A problem note (contracts/tracking-api.md "POST /api/track/{token}/note"), checks in the
  // contract's order: { tracking } when saved or resent, { reason } or { reason, tracking } otherwise.
  sendNote(token, text) {
    if (typeof text !== 'string') return { reason: 'bad_request' };
    const trimmed = text.trim();
    if (!trimmed) return { reason: 'note_empty' };
    if (trimmed.length > NOTE_MAX) return { reason: 'note_too_long' };
    if (!isToken(token)) return { reason: 'not_found' };
    return this.orderStore.transaction(() => {
      const o = this.orderStore.findByToken(token);
      if (!o) return { reason: 'not_found' };
      if (o.note) return o.note.text === trimmed ? { tracking: this.answer(o) } : { reason: 'note_exists', tracking: this.answer(o) };
      const now = this.now();
      if (!canSendNote(o, now, this.zone())) return { reason: 'note_closed', tracking: this.answer(o) };
      this.orderStore.saveNote(o.number, trimmed, now);
      return { tracking: this.answer(this.orderStore.findByToken(token)) };
    });
  }

  zone() {
    return this.restaurantStore.readRestaurant().timeZone;
  }

  // Built key by key so no other field can reach the page (research R3).
  answer(o) {
    const now = this.now();
    const { timeZone: zone, collectionInstructions, contact } = this.restaurantStore.readRestaurant();
    const at = (t) => time(t, now, zone);
    const gotIt = o.customerConfirmedAt ? at(o.customerConfirmedAt) : null;
    const noteWindow = canSendNote(o, now, zone);
    // The contact: on Cancelled, or on Collected once the note window closed with no note (FR-C3-04, FR-C5-11).
    const showContact = o.status === 'Cancelled' || (o.status === 'Collected' && !noteWindow && !o.note);
    return {
      number: o.number,
      status: o.status,
      placed: at(o.submittedAt),
      statusTime: o.status === 'Received' || !o.statusChangedAt ? null : at(o.statusChangedAt),
      lines: o.lines.map((l) => ({ dishName: l.dishName, quantity: l.quantity })),
      total: o.total,
      cancellationReason: o.cancellationReason,
      // Sent only when the page may show them (data-model "Derived, never stored"; research R8).
      pickupInstructions: o.status === 'Ready' ? collectionInstructions : null,
      contact: showContact ? contact : null,
      gotIt,
      canConfirm: o.status === 'Ready' && gotIt === null,
      note: o.note ? { text: o.note.text, sent: at(o.note.sentAt), seen: o.note.handled } : null,
      noteOpen: noteWindow && !o.note,
      checked: { at: now.toISOString(), label: secondsLabel(zone, now) },
    };
  }
}
