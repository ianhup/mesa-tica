// Reads a new password from input, never echoing it. On a terminal it is asked twice, since an
// account can't be changed. Returns '' if none was given, null if the two entries differ.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

export async function readPassword(input, output) {
  const terminal = Boolean(input.isTTY);
  // readline's own output is thrown away, so nothing typed is echoed.
  const muted = new Writable({ write: (chunk, encoding, done) => done() });
  const rl = createInterface({ input, output: muted, terminal });
  rl.on('SIGINT', () => rl.close()); // Ctrl-C: closing leaves raw mode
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
    rl.close();
  }
}
