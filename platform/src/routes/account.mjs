import { body, fail, json, text, oneOf } from '../http.mjs';
import { checkPassword, clearLimit, endCookie, endSession, hashPassword, limit, normalLogin, same, sha, startSession } from '../auth.mjs';
import { log, tx } from '../access.mjs';

const shown = u => ({ id: u.id, role: u.role, name: u.name, login: u.login, lang: u.lang });

export default {
  'GET /api/me': async ({ user }) => ({ user: user && shown(user) }),

  'POST /api/sign-in': async ({ db, req, ip }) => {
    const b = await body(req);
    const login = normalLogin(b.login);
    await limit(db, `in-ip:${ip}`, 30, 15);
    await limit(db, `in:${login}`, 8, 15);
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE login = $1 AND NOT disabled', [login]);
    if (!(await checkPassword(b.password, u?.password_hash))) fail(401, 'wrong');
    await clearLimit(db, `in:${login}`);
    await log(db, u, 'sign_in');
    return json({ user: shown(u) }, 200, { 'Set-Cookie': await startSession(db, u) });
  },

  'POST /api/sign-out': async ({ db, req }) => { await endSession(db, req); return json({ ok: true }, 200, { 'Set-Cookie': endCookie }); },

  // From a one-time link. The link is spent and every earlier session ends.
  'POST /api/set-password': async ({ db, req, ip }) => {
    const b = await body(req);
    await limit(db, `set-ip:${ip}`, 20, 15);
    const hash = await hashPassword(b.password);
    const user = await tx(db, async c => {
      const { rows: [l] } = await c.query(`UPDATE links SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha(text(b.token, 200))]);
      if (!l) fail(400, 'link_expired');
      const { rows: [u] } = await c.query('UPDATE users SET password_hash = $1 WHERE id = $2 AND NOT disabled RETURNING *', [hash, l.user_id]);
      if (!u) fail(400, 'link_expired');
      await c.query('DELETE FROM sessions WHERE user_id = $1', [u.id]);
      await log(c, u, 'password_set');
      return u;
    });
    return json({ user: shown(user) }, 200, { 'Set-Cookie': await startSession(db, user) });
  },

  // The first office user, once.
  'POST /api/setup': async ({ db, req, ip, env }) => {
    const b = await body(req);
    await limit(db, `setup:${ip}`, 5, 60);
    const code = env('OFFICE_SETUP_CODE');
    if (!code || code.length < 16 || !same(b.code, code)) fail(403, 'setup_closed');
    const login = normalLogin(b.login), name = text(b.name, 120, { required: true }), lang = oneOf(b.lang ?? 'en', ['en', 'ur']);
    const hash = await hashPassword(b.password);
    const user = await tx(db, async c => {
      await c.query('LOCK TABLE users IN EXCLUSIVE MODE');
      if ((await c.query(`SELECT 1 FROM users WHERE role = 'office'`)).rowCount) fail(403, 'setup_closed');
      return (await c.query(`INSERT INTO users (role, name, login, lang, password_hash) VALUES ('office', $1, $2, $3, $4) RETURNING *`, [name, login, lang, hash])).rows[0];
    });
    return json({ user: shown(user) }, 200, { 'Set-Cookie': await startSession(db, user) });
  },
};
