import { body, fail, json, text, oneOf } from '../http.mjs';
import { checkPassword, clearLimit, endCookie, endSession, hashPassword, limit, network, normalLogin, same, sha, startSession } from '../auth.mjs';
import { log, tx } from '../access.mjs';

const shown = u => ({ id: u.id, role: u.role, name: u.name, login: u.login, lang: u.lang });

export default {
  'GET /api/me': async ({ user }) => ({ user: user && shown(user) }),

  'POST /api/sign-in': async ({ db, req, ip }) => {
    const b = await body(req);
    const login = normalLogin(b.login);
    // Counted for this account from this connection, so a stranger guessing elsewhere cannot lock the owner out.
    // The wide limit only slows an attack from many places at once.
    const from = network(ip), key = `in:${login}:${from}`;
    await limit(db, `in-ip:${from}`, 30, 15);
    await limit(db, key, 8, 15);
    await limit(db, `in-all:${login}`, 200, 15);
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE login = $1 AND NOT disabled', [login]);
    if (!(await checkPassword(b.password, u?.password_hash))) fail(401, 'wrong');
    await clearLimit(db, key);
    await log(db, u, 'sign_in');
    return json({ user: shown(u) }, 200, { 'Set-Cookie': await startSession(db, u) });
  },

  'POST /api/sign-out': async ({ db, req }) => { await endSession(db, req); return json({ ok: true }, 200, { 'Set-Cookie': endCookie }); },

  // From a one-time link. The link is spent and every earlier session ends.
  'POST /api/set-password': async ({ db, req, ip }) => {
    const b = await body(req);
    await limit(db, `set-ip:${network(ip)}`, 20, 15);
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

  // Signed in and changing it. Every other session ends.
  'POST /api/password': async ({ db, req, user }) => {
    const b = await body(req);
    await limit(db, `pw:${user.id}`, 8, 15);
    const { rows: [u] } = await db.query('SELECT * FROM users WHERE id = $1', [user.id]);
    if (!(await checkPassword(b.current, u.password_hash))) fail(400, 'wrong_password');
    const hash = await hashPassword(b.password);
    await tx(db, async c => {
      await c.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, u.id]);
      for (const t of ['sessions', 'links']) await c.query(`DELETE FROM ${t} WHERE user_id = $1`, [u.id]);
      await log(c, u, 'password_set');
    });
    await clearLimit(db, `pw:${user.id}`);
    return json({ ok: true }, 200, { 'Set-Cookie': await startSession(db, u) });
  },

  // The first office user, once. Later, only if the office is locked out: OFFICE_RESET_CODE is set by hand in the
  // hosting settings, gives the office user with this sign-in a new password, and each code works a single time.
  'POST /api/setup': async ({ db, req, ip, env }) => {
    const b = await body(req);
    await limit(db, `setup:${network(ip)}`, 5, 60);
    const login = normalLogin(b.login), name = text(b.name, 120, { required: true }), lang = oneOf(b.lang ?? 'en', ['en', 'ur']);
    const fits = k => { const code = env(k); return Boolean(code) && code.length >= 16 && same(b.code, code); };
    if (!fits('OFFICE_SETUP_CODE') && !fits('OFFICE_RESET_CODE')) fail(403, 'setup_closed');
    const hash = await hashPassword(b.password);
    const user = await tx(db, async c => {
      await c.query('LOCK TABLE users IN EXCLUSIVE MODE');
      if (!(await c.query(`SELECT 1 FROM users WHERE role = 'office'`)).rowCount) {
        if (!fits('OFFICE_SETUP_CODE')) fail(403, 'setup_closed');
        return (await c.query(`INSERT INTO users (role, name, login, lang, password_hash) VALUES ('office', $1, $2, $3, $4) RETURNING *`, [name, login, lang, hash])).rows[0];
      }
      if (!fits('OFFICE_RESET_CODE')) fail(403, 'setup_closed');
      const used = await c.query(`INSERT INTO settings (key, value) VALUES ($1, 'true') ON CONFLICT DO NOTHING`, [`reset:${sha(String(b.code))}`]);
      if (!used.rowCount) fail(403, 'setup_closed');
      const { rows: [u] } = await c.query(`UPDATE users SET password_hash = $1 WHERE login = $2 AND role = 'office' RETURNING *`, [hash, login]);
      if (!u) fail(403, 'setup_closed');
      await c.query('DELETE FROM sessions WHERE user_id = $1', [u.id]);
      await log(c, u, 'password_reset');
      return u;
    });
    return json({ user: shown(user) }, 200, { 'Set-Cookie': await startSession(db, user) });
  },
};
