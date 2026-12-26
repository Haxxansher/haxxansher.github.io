import { getDatabase } from '@netlify/database';
import { createApp } from '../../src/app.mjs';
import { blobFiles } from '../../src/files.mjs';
import { json } from '../../src/http.mjs';

const env = k => Netlify.env.get(k);
let app;
function start() {
  const db = getDatabase().pool;
  db.on('error', e => console.error('Database connection closed:', e?.code ?? '')); // an idle one; the pool opens another
  return createApp({ db, files: blobFiles(), env });
}
export default (req, context) => {
  // Only the live site at its own address. A preview's database is a copy of real client data, and an older
  // deploy's address would run old code on live data, so neither answers.
  const home = env('URL');
  if (context.deploy?.context !== 'production' || !home || new URL(req.url).host !== new URL(home).host) return json({ error: 'not_here' }, 403);
  app ??= start();
  return app(req, { ip: context.ip });
};
export const config = { path: '/api/*' };
