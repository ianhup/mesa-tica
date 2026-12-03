// Shared test harness (research R13). Each test file calls makeDataDir() itself,
// so no two files share a database.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// node:sqlite prints an ExperimentalWarning on Node 24; it is ignored (research R5).
const NODE_FLAGS = ['--disable-warning=ExperimentalWarning'];

export function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-tica-'));
}

export function runSetup(dataDir) {
  const r = spawnSync(process.execPath, [...NODE_FLAGS, 'scripts/setup.js'], {
    cwd: ROOT,
    env: { ...process.env, DATA_DIR: dataDir },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`setup failed (${r.status}): ${r.stderr}${r.stdout}`);
  return r.stdout;
}

export function startServer({ dataDir, now, env: extra = {} } = {}) {
  const env = { ...process.env, ...extra, DATA_DIR: dataDir, PORT: '0' };
  if (now) env.TEST_NOW = now;
  else delete env.TEST_NOW;
  const child = spawn(process.execPath, [...NODE_FLAGS, 'src/server.js'], { cwd: ROOT, env });
  let out = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`server did not start:\n${out}`));
    }, 10000);
    const onData = (chunk) => {
      out += chunk;
      const m = out.match(/listening on http:\/\/0\.0\.0\.0:(\d+)/);
      if (m && timer) {
        clearTimeout(timer);
        resolve({
          baseUrl: `http://127.0.0.1:${m[1]}`,
          dataDir,
          output: () => out,
          close: () =>
            new Promise((done) => {
              if (child.exitCode !== null) return done();
              child.once('exit', () => done());
              child.kill();
            }),
        });
      }
    };
    child.stdout.setEncoding('utf8').on('data', onData);
    child.stderr.setEncoding('utf8').on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited (${code}):\n${out}`));
    });
  });
}

// For tests that change rows directly (data-model, Seed data). Loaded lazily so the
// browser test workers, which never call it, don't print node:sqlite's ExperimentalWarning.
export function openDb(dataDir) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  return new DatabaseSync(path.join(dataDir, 'mesa.sqlite'));
}
