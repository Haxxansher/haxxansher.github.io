import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, client } from './setup.mjs';
import { cleanup } from '../src/cleanup.mjs';

let env, off;
before(async () => { env = await start({ port: 57000 + (process.pid % 400) }); off = await office(env.app); });
after(() => env.stop());

test('the daily clean-up removes old unfinished uploads and nothing else', async () => {
  const c = await client(env.app, off, 'Clean Up', '+923331110020');
  const add = async () => {
    const { data } = await c.call('POST', '/api/documents', { name: 'a.pdf', type: 'application/pdf', size: 8, kind: 'document' });
    await c.call('PUT', `/api/documents/${data.id}/parts/0`, new TextEncoder().encode('%PDF-1.7'));
    return data.id;
  };
  const old = await add(), kept = await add(), fresh = await add();
  await c.call('POST', `/api/documents/${kept}/finish`, {});
  await env.db.query(`UPDATE documents SET created_at = now() - interval '9 days' WHERE id = ANY($1)`, [[old, kept]]);
  await env.db.query(`INSERT INTO rate_limits VALUES ('gone', 1, now() - interval '1 minute')`);
  assert.equal(await cleanup(env.db, env.files), 1);
  const { rows } = await env.db.query('SELECT id FROM documents');
  assert.deepEqual(rows.map(r => r.id).sort(), [kept, fresh].sort());
  assert.equal(env.files.size(), 2);
  assert.equal((await env.db.query(`SELECT 1 FROM rate_limits WHERE key = 'gone'`)).rowCount, 0);
  assert.equal((await c.call('GET', `/api/documents/${kept}/file`)).status, 200);
});
