import { body, fail, oneOf, text, uuid } from '../http.mjs';
import { makeLink, normalLogin, normalPhone } from '../auth.mjs';
import { log } from '../access.mjs';

const LANGS = ['en', 'ur'];
const contact = b => {
  const phone = b.phone ? normalPhone(b.phone) || fail(400, 'invalid_login') : '';
  const email = text(b.email, 200).toLowerCase();
  if (email && !email.includes('@')) fail(400, 'invalid_login');
  return { phone, email };
};
// Adds a client who signs in with their mobile number, or their email address if there is no number.
export async function addClient(db, b) {
  const { phone, email } = contact(b);
  const login = normalLogin(phone || email), name = text(b.name, 120, { required: true }), lang = oneOf(b.lang ?? 'en', LANGS);
  const { rows } = await db.query(`INSERT INTO users (role, name, login, phone, email, lang) VALUES ('client', $1, $2, $3, $4, $5)
    ON CONFLICT (login) DO NOTHING RETURNING id, name, login, phone, email, lang`, [name, login, phone, email, lang]);
  return rows[0] || fail(409, 'in_use');
}

export default {
  'GET /api/office/clients': async ({ db }) => ({ clients: (await db.query(`SELECT u.id, u.name, u.login, u.phone, u.email, u.lang, u.disabled, u.password_hash IS NOT NULL AS active,
      (SELECT count(*)::int FROM cases c WHERE c.client_id = u.id AND c.status = 'open') AS open_cases
    FROM users u WHERE role = 'client' ORDER BY lower(name)`)).rows }),
  'POST /api/office/clients': async ({ db, req, url, user }) => {
    const client = await addClient(db, await body(req));
    await log(db, user, 'client_added', client.id);
    return { client, link: await makeLink(db, client.id, url.origin) };
  },
  'POST /api/office/clients/:id/link': async ({ db, url, user, params }) => {
    const { rows: [c] } = await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'client' AND NOT disabled`, [uuid(params.id)]);
    if (!c) fail(404, 'not_found');
    await log(db, user, 'link_made', c.id);
    return { link: await makeLink(db, c.id, url.origin) };
  },
  'PUT /api/office/clients/:id': async ({ db, req, user, params }) => {
    const b = await body(req), id = uuid(params.id), { phone, email } = contact(b), disabled = b.disabled === true;
    const { rows: [before] } = await db.query(`SELECT login, phone, email FROM users WHERE id = $1 AND role = 'client'`, [id]);
    if (!before) fail(404, 'not_found');
    // Whoever signs in with their number or email signs in with the new one after a change.
    const { rows: [client] } = await db.query(`UPDATE users SET name = $2, phone = $3, email = $4, lang = $5, disabled = $6,
        login = CASE WHEN login = phone AND $3 <> '' THEN $3 WHEN login = email AND $4 <> '' THEN $4 ELSE login END
      WHERE id = $1 AND role = 'client' RETURNING id, name, login, phone, email, lang, disabled`,
    [id, text(b.name, 120, { required: true }), phone, email, oneOf(b.lang ?? 'en', LANGS), disabled])
      .catch(e => (e.code === '23505' ? fail(409, 'in_use') : Promise.reject(e)));
    if (!client) fail(404, 'not_found');
    // A link already sent may have gone to the old number, so a change of number or email ends it.
    if (client.login !== before.login || phone !== before.phone || email !== before.email) await db.query('DELETE FROM links WHERE user_id = $1', [id]);
    if (disabled) for (const t of ['sessions', 'links']) await db.query(`DELETE FROM ${t} WHERE user_id = $1`, [id]);
    await log(db, user, disabled ? 'client_disabled' : 'client_changed', id);
    return { client };
  },
  'GET /api/office/activity': async ({ db }) => ({ activity: (await db.query(`SELECT a.id, a.action, a.item, a.at, u.name FROM activity a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200`)).rows }),
};
