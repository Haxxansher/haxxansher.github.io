import { getDatabase } from '@netlify/database';
import { cleanup } from '../../src/cleanup.mjs';
import { blobFiles } from '../../src/files.mjs';
import { remind } from '../../src/remind.mjs';

// 08:00 in Lahore. Netlify runs scheduled functions on the live site only.
let db;
export default async () => {
  if (!db) {
    db = getDatabase().pool;
    db.on('error', e => console.error('Database connection closed:', e?.code ?? ''));
  }
  const done = await remind(db, k => Netlify.env.get(k), Date.now(), fetch);
  console.log('Reminders:', JSON.stringify(done), 'Unfinished uploads cleared:', await cleanup(db, blobFiles()));
  return new Response('ok');
};
export const config = { schedule: '0 3 * * *' };
