// npm run add-staff -- <username> "<display name>": adds an employee (contracts/staff-commands.md).
// The password comes from stdin only and is never printed or logged.
import { openStaffDb, migrate } from '../src/db.js';
import { StaffStore } from '../src/data/staff-store.js';
import { hashPassword } from '../src/staff/password.js';
import { readPassword } from '../src/staff/read-password.js';

// Never echoes an argument it refuses: one may be a password.
function refuse(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 2) refuse('Usage: npm run add-staff -- <username> "<display name>"');
const [username, displayName] = [args[0], args[1].trim()];
// 200 is the longest sign-in accepts (src/server.js isField).
if (!/^[a-z]{1,200}$/.test(username)) refuse('The username must be 1 to 200 lowercase letters, a to z.');
if (!displayName) refuse('The display name must not be empty.');

const db = openStaffDb();
migrate(db);
const store = new StaffStore(db);

let result = store.takenBy(username); // before asking for a password
if (!result) {
  const password = await readPassword(process.stdin, process.stderr);
  if (password === null) refuse("The passwords don't match. Nothing changed.");
  if (!password) refuse('No password given. Nothing changed.');
  if (password.length > 200) refuse('The password must be at most 200 characters. Nothing changed.');
  result = store.addEmployee(username, displayName, await hashPassword(password));
}
db.close();

if (result === 'added') {
  console.log(`${username} is on the staff.`);
} else {
  console.error(`${username} ${result === 'removed' ? 'was removed from' : 'is already on'} the staff. Nothing changed.`);
  process.exitCode = 1;
}
