// A throwaway Postgres server and helpers that act as different people. Data is invented.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { createApp } from '../src/app.mjs';
import { memoryFiles } from '../src/files.mjs';

const root = new URL('..', import.meta.url).pathname;
const bin = process.env.PG_BIN || (() => { const d = '/usr/lib/postgresql'; return join(d, readdirSync(d).sort((a, b) => b - a)[0], 'bin'); })();
export const ORIGIN = 'http://localhost:8890';

export async function start({ port = 54000 + (process.pid % 1000) } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'platform-pg-'));
  chmodSync(dir, 0o777);
  // Postgres refuses to run as root.
  const run = (cmd, args) => userInfo().uid === 0 ? execFileSync('runuser', ['-u', 'postgres', '--', join(bin, cmd), ...args], { stdio: 'ignore', cwd: '/tmp' }) : execFileSync(join(bin, cmd), args, { stdio: 'ignore' });
  run('initdb', ['-D', join(dir, 'd'), '-U', 'test', '-A', 'trust', '--no-sync']);
  run('pg_ctl', ['-D', join(dir, 'd'), '-o', `-p ${port} -k ${dir} -h 127.0.0.1 -F`, '-l', join(dir, 'log'), '-w', 'start']);
  const db = new pg.Pool({ host: '127.0.0.1', port, user: 'test', database: 'postgres' });
  const mig = join(root, 'netlify/database/migrations');
  for (const f of readdirSync(mig).sort()) await db.query(readFileSync(join(mig, f), 'utf8'));
  const files = memoryFiles(), vars = { OFFICE_SETUP_CODE: 'test-setup-code-0001' };
  const app = createApp({ db, files, env: k => vars[k] });
  const stop = async () => { await db.end(); run('pg_ctl', ['-D', join(dir, 'd'), '-m', 'immediate', 'stop']); rmSync(dir, { recursive: true, force: true }); };
  return { db, files, app, vars, stop };
}

// A browser of its own: keeps its cookie between calls. `call` resolves to { status, data, res }.
export function person(app, ip = '10.0.0.1') {
  let cookie = '';
  return async function call(method, path, data, headers = {}) {
    const raw = data instanceof Uint8Array;
    const res = await app(new Request(ORIGIN + path, {
      method, body: data === undefined ? undefined : raw ? data : JSON.stringify(data),
      headers: { ...(method === 'GET' ? {} : { origin: ORIGIN }), ...(data === undefined ? {} : { 'content-type': raw ? 'application/octet-stream' : 'application/json' }), ...(cookie && { cookie }), ...headers },
    }), { ip });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    const isJson = (res.headers.get('content-type') || '').includes('json');
    return { status: res.status, data: isJson ? await res.json() : new Uint8Array(await res.arrayBuffer()), res };
  };
}
export const PASSWORD = 'long test password';
export async function office(app) {
  const call = person(app, '10.0.0.9');
  await call('POST', '/api/setup', { code: 'test-setup-code-0001', name: 'Test Office', login: 'office@example.com', password: PASSWORD });
  return call;
}
// Adds a client through the office and signs them in with their one-time link. Needs the clients routes.
export async function client(app, off, name, phone) {
  const { data } = await off('POST', '/api/office/clients', { name, phone });
  const call = person(app, '10.0.1.' + (phone.at(-1) | 0));
  await call('POST', '/api/set-password', { token: data.link.split('#')[1], password: PASSWORD });
  return { call, id: data.client.id };
}
