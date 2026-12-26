import { getDatabase } from '@netlify/database';
import { remind } from '../../src/remind.mjs';

export default async () => {
  const done = await remind(getDatabase().pool, k => Netlify.env.get(k), Date.now(), fetch);
  console.log('Reminders:', JSON.stringify(done));
  return new Response('ok');
};
export const config = { schedule: '0 3 * * *' };
