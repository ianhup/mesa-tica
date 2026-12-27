# Contract: Staff Commands

All are run by whoever runs the server, on the machine with the SQLite file (`$DATA_DIR`). There
is no staff screen for any of them (FR-B1-02, FR-B5-01).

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

## Which database `add-staff` and `remove-staff` use

Both use `$DATA_DIR/mesa.sqlite`, or `./data/mesa.sqlite` when `DATA_DIR` is not set or empty. They
never make a database: only `npm run setup` and the server do. The lines below go to stderr, with
the file's absolute path, after the argument checks.

| Case | Output | Exit | Changes |
|---|---|---|---|
| no file there, or an empty one | `No database at /abs/data/mesa.sqlite (DATA_DIR is not set). Nothing changed.` (`(DATA_DIR is not set)` only when it isn't; no password asked) | 1 | none, no file or folder made |
| database there, `DATA_DIR` not set | `DATA_DIR is not set; using /abs/data/mesa.sqlite.`, then the command goes on | the command's | the command's |
| database there, `DATA_DIR` set | nothing extra | the command's | the command's |

## `npm run add-staff -- <username> "<display name>"`

Runs `node scripts/add-staff.js <username> "<display name>"` and migrates the DB first if it needs
to. The username is 1 to 200 lowercase letters, a to z. The display name is trimmed.

The password is read from stdin only, never from an argument or a variable, and is at most 200
characters. On a terminal it is asked twice, without echo, with the prompts on stderr. Piped, it is
the first line, with no prompt. It is never printed, logged or saved other than as its scrypt hash.

On a terminal, **wait for the prompt before typing or pasting**: anything entered before it appears
is echoed by the terminal itself, before the command can hide it.

| Case | Output | Exit | Changes |
|---|---|---|---|
| new username | `ana is on the staff.` | 0 | one employee, `onStaff = 1` |
| already on the staff | `ana is already on the staff. Nothing changed.` (no password asked) | 1 | none |
| removed | `ana was removed from the staff. Nothing changed.` (no password asked) | 1 | none |
| not exactly 2 arguments | `Usage: npm run add-staff -- <username> "<display name>"` | 1 | none |
| bad username | `The username must be 1 to 200 lowercase letters, a to z.` | 1 | none |
| empty display name | `The display name must not be empty.` | 1 | none |
| empty password, Ctrl-C or Ctrl-D | `No password given. Nothing changed.` | 1 | none |
| password over 200 characters | `The password must be at most 200 characters. Nothing changed.` | 1 | none |
| the two entries differ | `The passwords don't match. Nothing changed.` | 1 | none |

## `npm run remove-staff -- <username>`

Runs `node scripts/remove-staff.js <username>` and migrates the DB first if it needs to.

| Case | Output | Exit | Changes |
|---|---|---|---|
| on the staff | `elena is off the staff.` | 0 | `onStaff = 0`. Her sessions stop working on their next request (FR-B5-03). |
| unknown username | `No staff member elena.` | 1 | none |
| already removed | `elena was already off the staff.` | 1 | none |
| no username given | `Usage: npm run remove-staff -- <username>` | 1 | none |

There is no way to put a removed employee back in this release (spec Assumptions).
