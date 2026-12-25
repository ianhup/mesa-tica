// StaffStore: employees, sessions and refused sign-ins (002 research R1 to R3).
// Times are ISO UTC strings, so they compare as text.
import { randomBytes } from 'node:crypto';

const SESSION_MS = 8 * 3600e3; // FR-B1-06
const KEEP_REFUSALS_MS = 30 * 60e3;

export class StaffStore {
  constructor(db) {
    this.db = db;
  }

  // Only an employee on the staff (FR-B1-04, FR-B5-02).
  findEmployee(username) {
    const e = this.db.prepare('SELECT * FROM Employee WHERE username = ? AND onStaff = 1').get(username);
    return e ? { ...e } : null;
  }

  createSession(employeeId, at) {
    this.db.prepare('DELETE FROM Session WHERE endsAt <= ?').run(at.toISOString());
    const id = randomBytes(32).toString('base64url');
    this.db
      .prepare('INSERT INTO Session (id, employeeId, startedAt, endsAt) VALUES (?, ?, ?, ?)')
      .run(id, employeeId, at.toISOString(), new Date(at.getTime() + SESSION_MS).toISOString());
    return id;
  }

  // The caller checks endsAt against its clock. A removed employee's sessions never come back (FR-B5-03).
  findSession(sessionId) {
    const s = this.db
      .prepare(
        `SELECT s.id, s.endsAt, e.username, e.displayName FROM Session s
         JOIN Employee e ON e.username = s.employeeId WHERE s.id = ? AND e.onStaff = 1`,
      )
      .get(sessionId);
    return s ? { id: s.id, endsAt: s.endsAt, employee: { username: s.username, displayName: s.displayName } } : null;
  }

  endSession(sessionId) {
    this.db.prepare('DELETE FROM Session WHERE id = ?').run(sessionId);
  }

  // Who holds username: 'already_on_staff', 'removed' or null.
  takenBy(username) {
    const e = this.db.prepare('SELECT onStaff FROM Employee WHERE username = ?').get(username);
    if (!e) return null;
    return e.onStaff === 1 ? 'already_on_staff' : 'removed';
  }

  // 'added', or takenBy's answer with nothing changed, also when another process added it first.
  // Not INSERT OR IGNORE, which would swallow a CHECK failure too.
  addEmployee(username, displayName, passwordHash) {
    const { changes } = this.db
      .prepare(
        `INSERT INTO Employee (username, displayName, passwordHash, onStaff) VALUES (?, ?, ?, 1)
         ON CONFLICT(username) DO NOTHING`,
      )
      .run(username, displayName, passwordHash);
    return changes === 1 ? 'added' : this.takenBy(username);
  }

  // Takes an employee off the staff (research R12, FR-B5-01): 'removed', 'already_removed' or 'unknown'.
  // The row is kept, so the history still names them (FR-B5-04).
  removeEmployee(username) {
    const { changes } = this.db.prepare('UPDATE Employee SET onStaff = 0 WHERE username = ? AND onStaff = 1').run(username);
    if (changes === 1) return 'removed';
    return this.db.prepare('SELECT 1 FROM Employee WHERE username = ?').get(username) ? 'already_removed' : 'unknown';
  }

  // The 10 newest refusal times for address, newest first.
  recentRefusals(address) {
    return this.db
      .prepare('SELECT at FROM RefusedSignIn WHERE address = ? ORDER BY at DESC LIMIT 10')
      .all(address)
      .map((r) => r.at);
  }

  recordRefusal(address, at) {
    this.db.prepare('INSERT INTO RefusedSignIn (address, at) VALUES (?, ?)').run(address, at.toISOString());
    this.db.prepare('DELETE FROM RefusedSignIn WHERE at < ?').run(new Date(at.getTime() - KEEP_REFUSALS_MS).toISOString());
  }
}
