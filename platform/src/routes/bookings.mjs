import { randomInt } from 'node:crypto';
import { body, fail, json, oneOf, text, uuid } from '../http.mjs';
import { limit, makeLink, network, normalPhone } from '../auth.mjs';
import { log, tx } from '../access.mjs';
import { isOpen, overlaps, slots } from '../slots.mjs';
import { getSettings } from './settings.mjs';
import { addClient } from './clients.mjs';

const MATTERS = ['travel', 'passport', 'criminal', 'property', 'family', 'highcourt', 'other'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
const reference = () => 'HR-' + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const instant = v => (typeof v === 'string' && ISO.test(v) ? Date.parse(v) : NaN);

function zone(v) {
  v = text(v, 64, { required: true });
  if (!/^[A-Za-z]/.test(v)) fail(400, 'invalid');
  try { new Intl.DateTimeFormat('en', { timeZone: v }); } catch { fail(400, 'invalid'); }
  return v;
}

const taken = async (db, exceptId = null) => (await db.query(`SELECT starts_at, minutes FROM bookings
  WHERE status <> 'cancelled' AND starts_at > now() - interval '1 day' AND ($1::uuid IS NULL OR id <> $1)`, [exceptId])).rows;

// The unique index is the last word when two people ask for one time at the same moment.
const slotGuard = e => (e?.code === '23505' && e.constraint === 'one_booking_per_time' ? fail(409, 'slot_taken') : Promise.reject(e));

// Names for the conflict check: case, spacing and punctuation do not count.
const words = name => String(name ?? '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
export function sameName(a, b) {
  const x = words(a), y = words(b);
  if (!x.length || !y.length) return false;
  if (x.join(' ') === y.join(' ')) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 2 && short.every(w => long.includes(w));
}

function conflictsFor(booking, clients, leads, bookings) {
  const found = new Map();
  for (const c of clients) if (booking.email && c.email === booking.email && c.id !== booking.client_id) found.set(`email:${c.id}`, { kind: 'email', name: c.name });
  const add = (kind, name) => found.set(`${kind}:${words(name).join(' ')}`, { kind, name });
  for (const c of clients) if (sameName(c.name, booking.other_party)) add('client', c.name);
  for (const l of leads) if (sameName(l.name, booking.other_party)) add('lead', l.name);
  for (const o of bookings) {
    if (o.id !== booking.id && (sameName(o.name, booking.other_party) || sameName(o.other_party, booking.name))) add('booking', o.name);
  }
  return [...found.values()];
}

const OFFICE_SELECT = `SELECT b.*, p.amount AS fee, p.id AS payment_id, p.status AS payment_status
  FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id`;
const officeBooking = async (db, id) => (await db.query(`${OFFICE_SELECT} WHERE b.id = $1`, [id])).rows[0];

// The client who has this phone number. Never by email: whoever books can type anybody's address,
// and joining on it would hand one person's account to another. The office sees an email match as a hint.
const findClient = async (c, phone) => (await c.query(`SELECT id, name, login, phone, email, lang, disabled FROM users
  WHERE role = 'client' AND (phone = $1 OR login = $1) ORDER BY (login = $1) DESC, disabled, created_at LIMIT 1`, [phone])).rows[0];
const MAX_WAITING = 60; // requests the office has not answered yet, so that nobody can fill the calendar

export default {
  'GET /api/slots': async ({ db }) => {
    const settings = await getSettings(db), open = isOpen(settings);
    return { open, minutes: settings.slot_minutes, times: open ? slots(settings, await taken(db), Date.now()) : [] };
  },

  'POST /api/bookings': async ({ db, req, ip }) => {
    const b = await body(req);
    const phone = normalPhone(b.phone) || fail(400, 'invalid_login');
    const email = text(b.email, 200).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'invalid_login');
    const row = {
      mode: oneOf(b.mode, ['online', 'chambers']),
      name: text(b.name, 120, { required: true }),
      place: text(b.place, 200),
      timezone: zone(b.timezone),
      lang: oneOf(b.lang ?? 'en', ['en', 'ur']),
      matter: oneOf(b.matter, MATTERS),
      other_party: text(b.other_party, 200),
      summary: text(b.summary, 2000),
    };
    const wanted = instant(b.starts_at);
    await limit(db, `book-ip:${network(ip)}`, 5, 60);
    const ref = await tx(db, async c => {
      // One at a time for each phone, so parallel requests cannot pass the limit together.
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`book:${phone}`]);
      const { rows: [{ n }] } = await c.query(`SELECT count(*)::int AS n FROM bookings WHERE phone = $1 AND status = 'requested' AND starts_at > now()`, [phone]);
      if (n >= 3) fail(429, 'too_many');
      const { rows: [{ waiting }] } = await c.query(`SELECT count(*)::int AS waiting FROM bookings WHERE status = 'requested' AND starts_at > now()`);
      if (waiting >= MAX_WAITING) fail(429, 'too_many');
      const settings = await getSettings(c);
      const offered = isOpen(settings) ? slots(settings, await taken(c), Date.now()) : [];
      if (!offered.some(t => Date.parse(t) === wanted)) fail(409, 'slot_taken');
      const { rows: [made] } = await c.query(`INSERT INTO bookings (reference, starts_at, minutes, mode, name, phone, email, place, timezone, lang, matter, other_party, summary)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING reference`,
      [reference(), new Date(wanted), settings.slot_minutes, row.mode, row.name, phone, email, row.place, row.timezone, row.lang, row.matter, row.other_party, row.summary]);
      return made.reference;
    }).catch(slotGuard);
    return json({ reference: ref }, 201);
  },

  'GET /api/bookings': async ({ db, user }) => ({ bookings: (await db.query(`SELECT b.id, b.reference, b.starts_at, b.minutes, b.status, b.mode, b.matter, p.status AS payment_status
    FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id AND p.client_id = b.client_id
    WHERE b.client_id = $1 ORDER BY b.starts_at DESC`, [user.id])).rows }),

  'GET /api/office/bookings': async ({ db }) => {
    const [all, clients, leads] = await Promise.all([
      db.query(`${OFFICE_SELECT} ORDER BY b.starts_at DESC`),
      db.query(`SELECT id, name, email FROM users WHERE role = 'client'`),
      db.query('SELECT name FROM leads'),
    ]);
    return { bookings: all.rows.map(b => ({ ...b, conflicts: conflictsFor(b, clients.rows, leads.rows, all.rows) })) };
  },

  // Pressing this twice changes nothing the second time: the row is locked and only a "requested" booking is accepted.
  'POST /api/office/bookings/:id/accept': async ({ db, req, url, user, params }) => {
    const b = await body(req), id = uuid(params.id);
    const fee = Number.isInteger(b.fee) && b.fee >= 0 && b.fee <= 100_000_000 ? b.fee : fail(400, 'invalid');
    const note = text(b.office_note, 2000);
    return tx(db, async c => {
      const { rows: [booking] } = await c.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id]);
      if (!booking) fail(404, 'not_found');
      let client;
      if (booking.status === 'requested') {
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`client:${booking.phone}`]);
        const found = await findClient(c, booking.phone);
        if (found?.disabled) fail(409, 'client_disabled');
        // The email they typed is not saved to the account: reminders go there, and nobody has checked it. The office can add it.
        client = found || await addClient(c, { name: booking.name, phone: booking.phone, lang: booking.lang });
        await c.query('UPDATE bookings SET client_id = $2, status = $3, office_note = $4 WHERE id = $1', [id, client.id, fee ? 'accepted' : 'confirmed', note]);
        if (fee) {
          const description = client.lang === 'ur' ? `مشاورت کی فیس (${booking.reference})` : `Consultation fee (${booking.reference})`;
          await c.query(`INSERT INTO payments (client_id, booking_id, description, amount) VALUES ($1, $2, $3, $4) ON CONFLICT (booking_id) DO NOTHING`, [client.id, id, description, fee]);
        }
        await log(c, user, 'booking_accepted', id);
      } else if (!['accepted', 'confirmed'].includes(booking.status) || !booking.client_id) {
        fail(409, 'invalid');
      }
      const { rows: [u] } = await c.query(`SELECT id, name, login, phone, email, lang, disabled, password_hash IS NOT NULL AS active FROM users WHERE id = $1`, [client?.id ?? booking.client_id]);
      if (u.disabled) fail(409, 'client_disabled');
      // Only for the number that booked. If the office has since corrected the number, a link comes from the client's page.
      const link = !u.active && [u.phone, u.login].includes(booking.phone) ? await makeLink(c, u.id, url.origin) : null;
      const { disabled, active, ...shown } = u;
      return { booking: await officeBooking(c, id), client: shown, link };
    });
  },

  'PUT /api/office/bookings/:id': async ({ db, req, user, params }) => {
    const b = await body(req), id = uuid(params.id);
    const status = b.status == null ? null : oneOf(b.status, ['cancelled', 'done']);
    const note = b.office_note == null ? null : text(b.office_note, 2000);
    let moveTo = null;
    if (b.starts_at != null && b.starts_at !== '') {
      moveTo = instant(b.starts_at);
      if (!(moveTo > Date.now())) fail(400, 'invalid_date');
    }
    const booking = await tx(db, async c => {
      const { rows: [old] } = await c.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id]);
      if (!old) fail(404, 'not_found');
      if (status === 'done' && old.status === 'cancelled') fail(409, 'invalid');
      if (status === 'cancelled' && old.status === 'done') fail(409, 'invalid');
      if (moveTo !== null && moveTo !== old.starts_at.getTime()) {
        if (status || ['cancelled', 'done'].includes(old.status)) fail(409, 'invalid');
        if (overlaps(moveTo, old.minutes, await taken(c, id))) fail(409, 'slot_taken');
        await c.query('UPDATE bookings SET starts_at = $2 WHERE id = $1', [id, new Date(moveTo)]);
        await log(c, user, 'booking_moved', id);
      }
      await c.query('UPDATE bookings SET status = coalesce($2, status), office_note = coalesce($3, office_note) WHERE id = $1', [id, status, note]);
      if (status === 'cancelled') await c.query(`UPDATE payments SET status = 'cancelled' WHERE booking_id = $1 AND status IN ('due', 'submitted')`, [id]);
      if (status && status !== old.status) await log(c, user, `booking_${status}`, id);
      return officeBooking(c, id);
    }).catch(slotGuard);
    return { booking };
  },
};
