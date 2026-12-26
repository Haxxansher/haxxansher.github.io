import { fail } from '../http.mjs';
import { LATEST } from '../remind.mjs';
import { lahoreDate } from '../slots.mjs';

export default {
  'GET /api/reminders': async ({ db, user }) => ({ reminders: (await db.query(`SELECT r.id, r.kind, to_char(r.for_date, 'YYYY-MM-DD') AS for_date, r.title
    FROM (${LATEST}) r WHERE r.client_id = $1 AND r.for_date >= $2::date ORDER BY r.for_date, r.id`, [user.id, lahoreDate(Date.now())])).rows }),

  'GET /api/office/reminders': async ({ db }) => ({ reminders: (await db.query(`SELECT r.id, r.kind, to_char(r.for_date, 'YYYY-MM-DD') AS for_date, r.days_before,
      u.name AS client_name, u.phone, u.lang, r.title, r.emailed_at, r.whatsapp_at
    FROM (${LATEST}) r JOIN users u ON u.id = r.client_id WHERE r.for_date >= $1::date ORDER BY r.for_date, r.id`, [lahoreDate(Date.now())])).rows }),

  'POST /api/office/reminders/:id/whatsapp': async ({ db, params }) => {
    if (!/^\d{1,15}$/.test(params.id)) fail(404, 'not_found');
    const { rowCount } = await db.query('UPDATE reminders SET whatsapp_at = coalesce(whatsapp_at, now()) WHERE id = $1', [params.id]);
    if (!rowCount) fail(404, 'not_found');
    return { ok: true };
  },
};
