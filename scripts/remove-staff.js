// npm run remove-staff -- <username>: takes an employee off the staff (contracts/staff-commands.md, research R12).
import { openStaffDb, migrate } from '../src/db.js';
import { StaffStore } from '../src/data/staff-store.js';

const username = process.argv[2];
if (!username) {
  console.error('Usage: npm run remove-staff -- <username>');
  process.exit(1);
}

const db = openStaffDb();
migrate(db);
const result = new StaffStore(db).removeEmployee(username);
db.close();

if (result === 'removed') {
  console.log(`${username} is off the staff.`);
} else {
  console.error(result === 'unknown' ? `No staff member ${username}.` : `${username} was already off the staff.`);
  process.exitCode = 1;
}
