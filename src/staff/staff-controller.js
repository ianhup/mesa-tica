// StaffController (module B): sign-in, sign-out and the board (002 plan, Class to module map).
// The clock now() and the restaurant zone are passed in (research R8).
import { randomBytes } from 'node:crypto';
import { checkPassword, hashPassword } from './password.js';
import { midnightIn, time } from '../time.js';

const ACTIVE = ['Received', 'Preparing', 'Ready'];
const BLOCK_TRIES = 10;
const BLOCK_MS = 15 * 60e3; // FR-B1-19

// Filter name → OrderStore.listOrders statusFilter, given today's midnight (research R7).
const FILTERS = {
  active: () => ({ statuses: ACTIVE }),
  collected: (midnight) => ({ statuses: ['Collected'], placedSince: midnight, newestFirst: true }),
  cancelled: (midnight) => ({ statuses: ['Cancelled'], placedSince: midnight, newestFirst: true }),
  all: (midnight) => ({ statuses: [...ACTIVE, 'Collected', 'Cancelled'], placedSince: midnight, newestFirst: true, orActive: true }),
};

// The one table for status changes (research R6): the forward move from each active status.
// Cancelled is allowed from every active status; Collected and Cancelled are final.
const NEXT = { Received: 'Preparing', Preparing: 'Ready', Ready: 'Collected' };
export const STATUSES = ['Received', 'Preparing', 'Ready', 'Collected', 'Cancelled'];
const REASON_MAX = 200;

// null when from → to is allowed, else the 422 body (contracts/staff-api.md). Pure.
export function canChange(from, to, reason) {
  if (!Object.hasOwn(NEXT, from)) return { reason: 'final' };
  if (to === 'Cancelled') {
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    if (!trimmed) return { reason: 'reason_required' };
    if (trimmed.length > REASON_MAX) return { reason: 'reason_too_long' };
    return null;
  }
  return to === NEXT[from] ? null : { reason: 'not_allowed', from, to, next: NEXT[from] };
}

// The moves the page may offer for a status (data-model "Order lifecycle").
export const moves = (status) => (Object.hasOwn(NEXT, status) ? [NEXT[status], 'Cancelled'] : []);

// The customer's "I got it" time, only while Ready or Collected (data-model, "I got it" on a Cancelled order).
const confirmed = (o, at) =>
  o.customerConfirmedAt && ['Ready', 'Collected'].includes(o.status) ? at(o.customerConfirmedAt) : null;

export class StaffController {
  constructor({ orderStore, staffStore, now, timeZone }) {
    this.orderStore = orderStore;
    this.staffStore = staffStore;
    this.now = now;
    this.timeZone = timeZone;
    // Unknown and removed usernames are checked against this, so every refusal costs one scrypt (R2).
    this.dummyHash = hashPassword(randomBytes(16).toString('base64url'));
  }

  // { sessionId, displayName } or { refusal: 'too_many_tries' | 'wrong_sign_in' } (contracts/staff-api.md).
  async signIn(username, password, address) {
    const now = this.now();
    // Blocked: 10 refusals within 15 minutes, the newest under 15 minutes ago. Not checked, not recorded (R3).
    const recent = this.staffStore.recentRefusals(address).map(Date.parse);
    if (recent.length === BLOCK_TRIES && recent[0] - recent.at(-1) < BLOCK_MS && now - recent[0] < BLOCK_MS) {
      return { refusal: 'too_many_tries' };
    }
    const employee = this.staffStore.findEmployee(username);
    const ok = await checkPassword(password, employee?.passwordHash ?? (await this.dummyHash));
    if (!employee || !ok) {
      this.staffStore.recordRefusal(address, now);
      return { refusal: 'wrong_sign_in' };
    }
    return { sessionId: this.staffStore.createSession(employee.username, now), displayName: employee.displayName };
  }

  signOut(sessionId) {
    this.staffStore.endSession(sessionId);
  }

  // filter is active, collected, cancelled or all (research R7); null for anything else.
  listOrders(filter) {
    if (!Object.hasOwn(FILTERS, filter)) return null;
    const now = this.now();
    const statusFilter = FILTERS[filter](midnightIn(this.timeZone, now));
    const at = (t) => time(t, now, this.timeZone);
    const { orders, openProblems } = this.orderStore.listOrders(statusFilter);
    return {
      filter,
      updated: at(now),
      openProblems,
      orders: orders.map((o) => ({
        number: o.number,
        status: o.status,
        version: o.version,
        placed: at(o.submittedAt),
        lines: o.lines,
        total: o.total,
        customerConfirmed: confirmed(o, at),
      })),
    };
  }

  // The opened order (contracts/staff-api.md GET /api/staff/orders/{number}), or null.
  // Names and prices are the OrderLine rows, as saved when the order was accepted (FR-B2-02).
  getOrder(number) {
    const o = this.orderStore.getOrder(number);
    if (!o) return null;
    const now = this.now();
    const at = (t) => time(t, now, this.timeZone);
    return {
      number: o.number,
      status: o.status,
      version: o.version,
      placed: at(o.submittedAt),
      lines: o.lines.map((l) => ({ dishName: l.dishName, price: l.price, quantity: l.quantity, subtotal: l.price * l.quantity })),
      total: o.total,
      cancellationReason: o.cancellationReason,
      customerConfirmed: confirmed(o, at),
      history: o.history.map((h) => ({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        employee: h.employee,
        time: at(h.changedAt),
        reason: h.reason,
      })),
      notes: o.notes.map((n) => ({
        id: n.id,
        text: n.text,
        sent: at(n.sentAt),
        handled: n.handled === 1,
        handledBy: n.handledBy,
        handledTime: n.handledAt ? at(n.handledAt) : null,
      })),
      moves: moves(o.status),
    };
  }

  // Unhandled notes, oldest first (contracts/staff-api.md GET /api/staff/problems).
  listProblems() {
    const now = this.now();
    return {
      notes: this.orderStore.listProblems().map((n) => ({
        id: n.id,
        orderNumber: n.orderNumber,
        text: n.text,
        sent: time(n.sentAt, now, this.timeZone),
      })),
    };
  }

  // { note } when this call marked it, { refusal: 'already_handled', note } when someone did first,
  // or null for no such note. note is { id, handledBy, handledTime }. employee is the session's username.
  markHandled(noteId, employee) {
    const now = this.now();
    const n = this.orderStore.markHandled(noteId, employee, now);
    if (!n) return null;
    const note = { id: n.id, handledBy: n.handledBy, handledTime: time(n.handledAt, now, this.timeZone) };
    return n.saved ? { note } : { refusal: 'already_handled', note };
  }

  // contracts/staff-api.md POST /api/staff/orders/{number}/status, in one transaction (research R5):
  // { order } when saved, else { refusal: 'not_found' | 'conflict' (with order) | a canChange body }.
  // employee is the session's username, never the request's.
  changeStatus(number, version, to, reason, employee) {
    const out = this.orderStore.transaction(() => {
      const o = this.orderStore.getOrder(number);
      if (!o) return { refusal: { reason: 'not_found' } };
      if (o.version !== version) return { refusal: { reason: 'conflict' } };
      const refusal = canChange(o.status, to, reason);
      if (refusal) return { refusal };
      this.orderStore.saveStatus(number, version, o.status, to, to === 'Cancelled' ? reason.trim() : null, employee, this.now());
      return {};
    });
    if (out.refusal?.reason === 'conflict') out.refusal.order = this.getOrder(number);
    return out.refusal ? out : { order: this.getOrder(number) };
  }
}
