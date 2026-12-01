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
    return {
      filter,
      updated: at(now),
      orders: this.orderStore.listOrders(statusFilter).map((o) => ({
        number: o.number,
        status: o.status,
        version: o.version,
        placed: at(o.submittedAt),
        lines: o.lines,
        total: o.total,
        // Only while Ready or Collected (data-model, "I got it" on a Cancelled order).
        customerConfirmed:
          o.customerConfirmedAt && ['Ready', 'Collected'].includes(o.status) ? at(o.customerConfirmedAt) : null,
      })),
    };
  }
}
