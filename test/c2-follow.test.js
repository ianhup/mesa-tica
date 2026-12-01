// Story C2, follow the status automatically (plan Test Plan, research R4).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { ROOT, makeDataDir, runSetup, startServer, signIn, staffFetch, placeTracked, moveOrder, trackFetch } from './helpers.js';
import { secondsLabel } from '../src/time.js';

const MOMENT = '2026-11-30T17:20:04Z'; // Monday 11:20:04 in Costa Rica
const ZONE = 'America/Costa_Rica';
const hhmmss = (at) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(at));

let server; // at MOMENT, started under TZ=Asia/Tokyo so nothing may lean on the server's own zone
let luis;

before(async () => {
  const dataDir = makeDataDir();
  runSetup(dataDir);
  server = await startServer({ dataDir, now: MOMENT, env: { TZ: 'Asia/Tokyo' } });
  luis = await signIn(server, 'luis');
});
after(() => server?.close());

// The server clock, read through 002's board.
const serverNow = async () => Date.parse((await (await staffFetch(server, '/api/staff/orders', { cookie: luis })).json()).updated.at);

test('FR-C2-03 secondsLabel gives HH:MM:SS in the restaurant zone, also under TZ=Asia/Tokyo', () => {
  assert.equal(secondsLabel(ZONE, new Date('2026-11-30T17:20:04Z')), '11:20:04');
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    "import { secondsLabel } from './src/time.js'; console.log(secondsLabel('America/Costa_Rica', new Date('2026-11-30T17:20:04Z')))"],
  { cwd: ROOT, env: { ...process.env, TZ: 'Asia/Tokyo' }, encoding: 'utf8' });
  assert.equal(r.stdout.trim(), '11:20:04', r.stderr);
});

test('FR-C2-03 checked is the server clock, labelled to the second, and moves on with it', async () => {
  const { token } = await placeTracked(server);
  const before = await serverNow();
  const first = (await trackFetch(server, token)).body.checked;
  const afterRead = await serverNow();
  const at = Date.parse(first.at);
  assert.ok(at >= before && at <= afterRead, `checked.at ${first.at} is not the server clock`);
  assert.match(first.label, /^\d\d:\d\d:\d\d$/);
  assert.equal(first.label, hhmmss(first.at));

  await server.clock.advance(1000);
  const second = (await trackFetch(server, token)).body.checked;
  const step = Date.parse(second.at) - at;
  assert.ok(step >= 1000 && step < 2000, `checked moved on by ${step} ms`);
  assert.equal(second.label, hhmmss(second.at));
  assert.notEqual(second.label, first.label);
});

test('FR-C2-02 a staff move between two checks shows in the next one, with its time and a later check', async () => {
  const { number, token } = await placeTracked(server);
  const first = (await trackFetch(server, token)).body;
  assert.equal(first.status, 'Received');
  await server.clock.advance(1000);
  await moveOrder(server, luis, number, 'Preparing');
  const { history } = await (await staffFetch(server, `/api/staff/orders/${number}`, { cookie: luis })).json();
  const second = (await trackFetch(server, token)).body;
  assert.equal(second.status, 'Preparing');
  assert.deepStrictEqual(second.statusTime, history.at(-1).time);
  assert.ok(Date.parse(second.checked.at) > Date.parse(first.checked.at));
  assert.match(second.checked.label, /^\d\d:\d\d:\d\d$/);
});
