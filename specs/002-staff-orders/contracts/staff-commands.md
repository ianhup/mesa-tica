# Contract: Staff Commands

Both are run by whoever runs the server, on the machine with the SQLite file (`$DATA_DIR`). There
is no staff screen for either (FR-B1-02, FR-B5-01).

## `npm run setup` (adds to 001's setup)

| Variable | Use |
|---|---|
| `LUIS_PASSWORD` | the password for `luis` (Luis), used only if `luis` doesn't exist yet |
| `ELENA_PASSWORD` | the password for `elena` (Elena), used only if `elena` doesn't exist yet |

| Case | Output | Exit |
|---|---|---|
| account missing, variable set | `luis created.` | 0 |
| account missing, variable empty | `luis not created: set LUIS_PASSWORD.` (the menu and the other account are still set up) | 0 |
| account exists | nothing, and the account isn't changed, not even its password or `onStaff` | 0 |

A password is never printed, logged or saved other than as its scrypt hash (research R2, R11).

## `npm run remove-staff -- <username>`

Runs `node scripts/remove-staff.js <username>` and migrates the DB first if it needs to.

| Case | Output | Exit | Changes |
|---|---|---|---|
| on the staff | `elena is off the staff.` | 0 | `onStaff = 0`. Her sessions stop working on their next request (FR-B5-03). |
| unknown username | `No staff member elena.` | 1 | none |
| already removed | `elena was already off the staff.` | 1 | none |
| no username given | `Usage: npm run remove-staff -- <username>` | 1 | none |

There is no way to put a removed employee back in this release (spec Assumptions).
