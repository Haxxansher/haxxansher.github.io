// The daily reminder job. Safe to run any number of times, also twice at once.
import { lahoreDate } from './slots.mjs';

// A reminder counts only while its hearing or consultation still stands on that date.
export const CURRENT = `SELECT r.id, r.kind, r.item_id, r.for_date, r.days_before, r.emailed_at, r.whatsapp_at, c.client_id, c.title
    FROM reminders r JOIN cases c ON r.kind = 'hearing' AND c.id = r.item_id AND c.status = 'open' AND c.next_hearing = r.for_date
  UNION ALL
  SELECT r.id, r.kind, r.item_id, r.for_date, r.days_before, r.emailed_at, r.whatsapp_at, b.client_id, b.reference AS title
    FROM reminders r JOIN bookings b ON r.kind = 'booking' AND b.id = r.item_id AND b.status = 'confirmed'
      AND ((b.starts_at AT TIME ZONE 'UTC') + interval '5 hours')::date = r.for_date`;
// Of the rows for one date, the latest one (fewest days before).
export const LATEST = `SELECT DISTINCT ON (kind, item_id, for_date) * FROM (${CURRENT}) all_rows ORDER BY kind, item_id, for_date, days_before`;

const longDate = (day, lang) => new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

// Says the date and nothing about the matter: email can be read by others.
function message(lang, day, site) {
  const address = site ? `${site.replace(/\/$/, '')}/sign-in/` : '';
  if (lang === 'ur') {
    return {
      subject: `یاد دہانی: ${longDate(day, lang)}`,
      text: `السلام علیکم،\n\nیہ ${longDate(day, lang)} کی تاریخ کی یاد دہانی ہے۔ تفصیل دیکھنے کے لیے سائن ان کریں۔${address ? `\n${address}` : ''}\n\nدفتر رائے حسن رضا شیر، ایڈووکیٹ ہائی کورٹ`,
    };
  }
  return {
    subject: `Reminder: ${longDate(day, lang)}`,
    text: `Assalam-o-alaikum,\n\nThis is a reminder of a date on ${longDate(day, lang)}. Please sign in to see the details.${address ? `\n${address}` : ''}\n\nOffice of Rai Hassan Raza Sher, Advocate High Court`,
  };
}

export async function remind(db, env, now = Date.now(), send = fetch) {
  const today = lahoreDate(now);
  const hearings = await db.query(`INSERT INTO reminders (kind, item_id, for_date, days_before, client_id)
    SELECT 'hearing', id, next_hearing, next_hearing - $1::date, client_id FROM cases
    WHERE status = 'open' AND next_hearing - $1::date IN (7, 1, 0)
    ON CONFLICT DO NOTHING`, [today]);
  const bookings = await db.query(`INSERT INTO reminders (kind, item_id, for_date, days_before, client_id)
    SELECT 'booking', id, day, day - $1::date, client_id
    FROM (SELECT id, client_id, starts_at, ((starts_at AT TIME ZONE 'UTC') + interval '5 hours')::date AS day FROM bookings WHERE status = 'confirmed') b
    WHERE day - $1::date IN (1, 0) AND starts_at > $2
    ON CONFLICT DO NOTHING`, [today, new Date(now)]);
  const result = { made: hearings.rowCount + bookings.rowCount, emailed: 0, failed: 0 };

  const key = env('RESEND_API_KEY'), from = env('MAIL_FROM');
  if (!key || !from) return result;
  const { rows } = await db.query(`SELECT r.id, to_char(r.for_date, 'YYYY-MM-DD') AS day, u.email, u.lang
    FROM (${LATEST}) r JOIN users u ON u.id = r.client_id
    WHERE r.emailed_at IS NULL AND r.for_date >= $1::date AND u.email <> '' AND NOT u.disabled ORDER BY r.id`, [today]);
  for (const row of rows) {
    // Claimed first, so a second run cannot send the same one.
    const claim = await db.query('UPDATE reminders SET emailed_at = now() WHERE id = $1 AND emailed_at IS NULL', [row.id]);
    if (!claim.rowCount) continue;
    let ok = false;
    try {
      const res = await send('https://api.resend.com/emails', {
        method: 'POST',
        // The same key makes Resend drop a repeat if an earlier try got through without our hearing back.
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `reminder-${row.id}` },
        body: JSON.stringify({ from, to: [row.email], ...message(row.lang, row.day, env('URL')) }),
        signal: AbortSignal.timeout(10_000),
      });
      ok = res.ok;
      if (!ok) console.error('Reminder email refused:', res.status);
    } catch (e) {
      console.error('Reminder email failed:', e?.name ?? 'error'); // never the address or the message
    }
    if (ok) result.emailed++;
    else {
      result.failed++;
      await db.query('UPDATE reminders SET emailed_at = NULL WHERE id = $1', [row.id]);
    }
  }
  return result;
}
