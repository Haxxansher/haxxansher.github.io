// The one place that decides whose record a request may touch.
import { fail, uuid } from './http.mjs';

export const isOffice = user => user?.role === 'office';

const OWNED = { cases: 'cases', documents: 'documents', payments: 'payments', bookings: 'bookings' };
// The record, if it is the client's own or the user is the office. Otherwise 404, as for a record that does not exist.
export async function owned(db, user, table, id) {
  const name = OWNED[table];
  if (!name || !user) fail(404, 'not_found');
  const { rows } = await db.query(`SELECT * FROM ${name} WHERE id = $1 AND ($2 OR client_id = $3)`, [uuid(id), isOffice(user), user.id]);
  return rows[0] || fail(404, 'not_found');
}
// Which client a new record is for: always themselves for a client, a named client for the office.
export async function clientFor(db, user, clientId) {
  if (!isOffice(user)) return user.id;
  const { rows } = await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'client'`, [uuid(clientId)]);
  return rows[0]?.id || fail(404, 'not_found');
}
export const log = (db, user, action, item = '') => db.query('INSERT INTO activity (user_id, action, item) VALUES ($1, $2, $3)', [user?.id ?? null, action, String(item)]);

// Runs fn in one transaction.
export async function tx(db, fn) {
  const c = await db.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}
