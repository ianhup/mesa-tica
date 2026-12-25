// Reads a new password from input, never echoing it. On a terminal it is asked twice, since an
// account can't be changed. Returns '' if none was given, null if the two entries differ.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

export async function readPassword(input, output) {
  const terminal = Boolean(input.isTTY);
  // readline's own output is thrown away, so nothing typed is echoed.
  const muted = new Writable({ write: (chunk, encoding, done) => done() });
  // historySize 0: Up arrow must not recall the first entry at the second prompt.
  const rl = createInterface({ input, output: muted, terminal, historySize: 0 });
  rl.on('SIGINT', () => rl.close()); // Ctrl-C: closing leaves raw mode
  rl.on('SIGTSTP', () => {}); // Ctrl-Z: suspending would leave raw mode, and the rest would be echoed
  // Ctrl-D: readline itself only closes on an empty line.
  const onKey = (char, key) => {
    if (key?.ctrl && key.name === 'd') rl.close();
  };
  input.on('keypress', onKey);
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    if (terminal) output.write(prompt);
    const { value = '' } = await lines.next();
    if (terminal) output.write('\n');
    return value;
  };
  try {
    const password = await ask('Password: ');
    if (!terminal || !password) return password;
    const again = await ask('Password again: ');
    if (!again) return '';
    return again === password ? password : null;
  } finally {
    input.off('keypress', onKey);
    rl.close();
  }
}
