import { body, date, fail, text } from '../http.mjs';
import { log } from '../access.mjs';
import { minutesOf } from '../slots.mjs';

const KEY = 'booking';
// No weekly hours means booking stays closed until the office sets them.
export const DEFAULTS = { weekly: {}, slot_minutes: 30, notice_hours: 24, days_ahead: 30, closed_dates: [], payment_en: '', payment_ur: '' };

export async function getSettings(db) {
  const { rows } = await db.query('SELECT value FROM settings WHERE key = $1', [KEY]);
  return { ...DEFAULTS, ...rows[0]?.value };
}

const whole = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : fail(400, 'invalid'));
const TIME = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

function weeklyHours(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(400, 'invalid');
  const out = {};
  for (const [day, ranges] of Object.entries(v)) {
    if (!/^[1-7]$/.test(day) || !Array.isArray(ranges) || ranges.length > 12) fail(400, 'invalid');
    const clean = ranges.map(r => {
      const ok = Array.isArray(r) && r.length === 2 && r.every(x => typeof x === 'string' && TIME.test(x)) && minutesOf(r[0]) < minutesOf(r[1]);
      return ok ? [r[0], r[1]] : fail(400, 'invalid');
    }).sort();
    if (clean.some((r, i) => i && minutesOf(r[0]) < minutesOf(clean[i - 1][1]))) fail(400, 'invalid');
    if (clean.length) out[day] = clean;
  }
  return out;
}

function closedDates(v) {
  if (!Array.isArray(v) || v.length > 500) fail(400, 'invalid');
  return [...new Set(v.map(d => date(d, { required: true })))].sort();
}

export default {
  'GET /api/office/settings': async ({ db }) => ({ settings: await getSettings(db) }),

  // A field that is not sent keeps its present value.
  'PUT /api/office/settings': async ({ db, req, user }) => {
    const sent = (await body(req)).settings;
    if (!sent || typeof sent !== 'object' || Array.isArray(sent)) fail(400, 'invalid');
    const s = { ...(await getSettings(db)), ...sent };
    const settings = {
      weekly: weeklyHours(s.weekly),
      slot_minutes: whole(s.slot_minutes, 15, 120),
      notice_hours: whole(s.notice_hours, 0, 168),
      days_ahead: whole(s.days_ahead, 1, 90),
      closed_dates: closedDates(s.closed_dates),
      payment_en: text(s.payment_en, 1000),
      payment_ur: text(s.payment_ur, 1000),
    };
    await db.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [KEY, JSON.stringify(settings)]);
    await log(db, user, 'settings_changed');
    return { settings };
  },

  'GET /api/payment-details': async ({ db }) => {
    const { payment_en, payment_ur } = await getSettings(db);
    return { payment_en, payment_ur };
  },
};
