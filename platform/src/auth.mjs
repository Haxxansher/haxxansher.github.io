// Passwords, sessions, one-time links and limits on tries.
import { scrypt as scryptCb, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './http.mjs';

const scrypt = promisify(scryptCb);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COOKIE = '__Host-session';
const HOURS = { office: 12, client: 24 * 7 };
export const LINK_HOURS = 72;

export const sha = v => createHash('sha256').update(v).digest('hex');
export const same = (a, b) => timingSafeEqual(Buffer.from(sha(String(a))), Buffer.from(sha(String(b))));
export const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12) fail(400, 'password_short');
  if (password.length > 200) fail(400, 'invalid');
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await scrypt(password.normalize('NFKC'), salt, 32, COST)).toString('base64')}`;
}
// Does the same work when there is no such user, so the time taken does not show who has an account.
const NOBODY = `${Buffer.alloc(16).toString('base64')}:${Buffer.alloc(32).toString('base64')}`;
export async function checkPassword(password, stored) {
  const [salt, hash] = (stored || NOBODY).split(':').map(x => Buffer.from(x, 'base64'));
  const got = await scrypt(String(password ?? '').slice(0, 200).normalize('NFKC'), salt, 32, COST);
  return timingSafeEqual(got, hash) && Boolean(stored);
}

// An email address in lower case, or a phone number as +<digits>. A local 03xx number is taken as Pakistani.
export function normalLogin(v) {
  v = String(v ?? '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200) return v;
  return normalPhone(v) || fail(400, 'invalid_login');
}
export function normalPhone(v) {
  let d = String(v ?? '').replace(/[\s().-]/g, '');
  if (/^00\d+$/.test(d)) d = '+' + d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = '+92' + d.slice(1);
  else if (/^92\d{10}$/.test(d)) d = '+' + d;
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : '';
}

export async function startSession(db, user) {
  const token = newToken();
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 hour')`, [sha(token), user.id, HOURS[user.role]]);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${HOURS[user.role] * 3600}`;
}
export const endCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
const tokenOf = req => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
export async function endSession(db, req) {
  const t = tokenOf(req);
  if (t) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha(t)]);
}
export async function currentUser(db, req) {
  const t = tokenOf(req);
  if (!t) return null;
  const { rows } = await db.query(`SELECT u.id, u.role, u.name, u.login, u.phone, u.email, u.lang FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT u.disabled`, [sha(t)]);
  return rows[0] || null;
}

// Replaces any earlier unused link. The address is shown to the office once and only its hash is kept.
export async function makeLink(db, userId, origin) {
  const token = newToken();
  await db.query('DELETE FROM links WHERE user_id = $1 AND used_at IS NULL', [userId]);
  await db.query(`INSERT INTO links (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 hour')`, [sha(token), userId, LINK_HOURS]);
  return `${origin}/set-password/#${token}`; // after "#" the token never reaches server logs
}

// One home or office connection: the address itself, or the first half of an IPv6 address, which one person holds whole.
export function network(ip) {
  ip = String(ip ?? '');
  if (!ip.includes(':') || /^::ffff:\d+\./i.test(ip)) return ip;
  const [head, tail] = ip.split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const all = ip.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return all.slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':') + '::/64';
}

// Counts a try and refuses when there have been more than `max` in `minutes`.
export async function limit(db, key, max, minutes) {
  const { rows } = await db.query(`INSERT INTO rate_limits AS r (key, count, resets_at) VALUES ($1, 1, now() + $2 * interval '1 minute')
    ON CONFLICT (key) DO UPDATE SET count = CASE WHEN r.resets_at < now() THEN 1 ELSE r.count + 1 END,
      resets_at = CASE WHEN r.resets_at < now() THEN excluded.resets_at ELSE r.resets_at END
    RETURNING count`, [sha(key), minutes]);
  if (rows[0].count > max) fail(429, 'too_many');
}
export const clearLimit = (db, key) => db.query('DELETE FROM rate_limits WHERE key = $1', [sha(key)]);
