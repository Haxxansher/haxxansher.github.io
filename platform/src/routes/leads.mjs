// Leads, taken over from the Register app. A lead goes in and comes out in Register's backup format.
import { randomBytes } from 'node:crypto';
import { HttpError, body, date, fail, json, oneOf, text } from '../http.mjs';
import { log, tx } from '../access.mjs';

const STATUSES = ['new', 'booked', 'done', 'active', 'won', 'lost', 'not'];
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const MAX = { name: 500, phone: 100, platform: 100, issue: 200, nextAction: 2000 };
const NOTE = 5000, TS = 100, ROWS = 5000;
const FIELDS = ['name', 'phone', 'platform', 'issue', 'status', 'dateContacted', 'followup', 'nextAction'];

// Text exactly as given (no trimming: an export must give back what was imported).
function exact(v, max) {
  if (v == null) return '';
  return typeof v === 'string' && v.length <= max && !v.includes('\0') ? v : fail(400, 'invalid');
}
function day(v) {
  const d = date(v);
  return d?.startsWith('0000') ? fail(400, 'invalid_date') : d;
}
function fields(l) {
  return {
    ...Object.fromEntries(Object.entries(MAX).map(([k, max]) => [k, exact(l[k], max)])),
    status: l.status == null || l.status === '' ? 'new' : oneOf(l.status, STATUSES),
    dateContacted: day(l.dateContacted),
    followup: day(l.followup),
  };
}
const values = f => [f.name, f.phone, f.platform, f.issue, f.status, f.dateContacted, f.followup, f.nextAction];

// One row of a backup file, checked. Throws on anything that cannot be kept in full.
function row(l) {
  if (!l || typeof l !== 'object' || Array.isArray(l) || typeof l.id !== 'string' || !ID.test(l.id)) fail(400, 'invalid');
  const list = l.notes ?? [];
  if (!Array.isArray(list)) fail(400, 'invalid');
  const notes = list.map(n => {
    if (!n || typeof n !== 'object') fail(400, 'invalid');
    return { ts: exact(n.ts, TS), text: exact(n.text, NOTE) };
  });
  return { id: l.id, ...fields(l), notes };
}

const SELECT = `SELECT l.id, l.name, l.phone, l.platform, l.issue, l.status,
    coalesce(to_char(l.date_contacted, 'YYYY-MM-DD'), '') AS "dateContacted",
    coalesce(to_char(l.followup, 'YYYY-MM-DD'), '') AS followup,
    l.next_action AS "nextAction",
    coalesce((SELECT json_agg(json_build_object('ts', n.ts, 'text', n.body) ORDER BY n.id) FROM lead_notes n WHERE n.lead_id = l.id), '[]') AS notes
  FROM leads l`;

const leadId = v => (ID.test(v) ? v : fail(404, 'not_found'));
const one = async (db, id) => (await db.query(`${SELECT} WHERE l.id = $1`, [id])).rows[0] || fail(404, 'not_found');

// The time as Register wrote it, e.g. "05 Sep, 14:20", in Lahore.
const stamp = () => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(new Date());

const COLUMNS = 'name, phone, platform, issue, status, date_contacted, followup, next_action';

export default {
  'GET /api/office/leads': async ({ db }) => ({ leads: (await db.query(`${SELECT} ORDER BY l.created_at, l.id`)).rows }),

  'POST /api/office/leads': async ({ db, req, user }) => {
    const b = await body(req), f = fields(b);
    f.name = text(b.name, MAX.name, { required: true });
    const id = 'L' + Date.now().toString(36) + randomBytes(3).toString('hex');
    await db.query(`INSERT INTO leads (id, ${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [id, ...values(f)]);
    await log(db, user, 'lead_added', id);
    return { lead: await one(db, id) };
  },

  // Only the fields sent are changed.
  'PUT /api/office/leads/:id': async ({ db, req, user, params }) => {
    const b = await body(req), id = leadId(params.id);
    const now = await one(db, id);
    for (const k of FIELDS) if (b[k] !== undefined) now[k] = b[k];
    const f = fields(now);
    if (b.name !== undefined) f.name = text(b.name, MAX.name, { required: true });
    await db.query(`UPDATE leads SET (${COLUMNS}) = ($2, $3, $4, $5, $6, $7, $8, $9) WHERE id = $1`, [id, ...values(f)]);
    await log(db, user, 'lead_changed', id);
    return { lead: await one(db, id) };
  },

  'DELETE /api/office/leads/:id': async ({ db, user, params }) => {
    const id = leadId(params.id);
    if (!(await db.query('DELETE FROM leads WHERE id = $1', [id])).rowCount) fail(404, 'not_found');
    await log(db, user, 'lead_deleted', id);
  },

  'POST /api/office/leads/:id/notes': async ({ db, req, user, params }) => {
    const id = leadId(params.id), note = text((await body(req)).text, NOTE, { required: true });
    if (note.includes('\0')) fail(400, 'invalid');
    await one(db, id);
    await db.query('INSERT INTO lead_notes (lead_id, ts, body) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, stamp(), note]);
    await log(db, user, 'lead_note', id);
    return { lead: await one(db, id) };
  },

  // All or nothing. The file wins for a lead's fields (as in Register); notes are only ever added.
  'POST /api/office/leads/import': async ({ db, req, user }) => {
    const list = (await body(req)).leads;
    if (!Array.isArray(list) || list.length > ROWS) fail(400, 'invalid');
    const seen = new Set();
    let merged = 0, bad = 0;
    const rows = [];
    for (let i = 0; i < list.length; i++) {
      try {
        const r = row(list[i]);
        if (seen.has(r.id)) fail(400, 'invalid');
        seen.add(r.id);
        const unique = new Map(r.notes.map(n => [JSON.stringify([n.ts, n.text]), n]));
        merged += r.notes.length - unique.size;
        r.notes = [...unique.values()];
        rows.push(r);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        bad = i + 1;
        break;
      }
    }
    if (bad) return json({ error: 'invalid_lead', row: bad }, 400);

    const out = await tx(db, async c => {
      await c.query('LOCK TABLE leads IN SHARE ROW EXCLUSIVE MODE');
      let added = 0, updated = 0, notes = 0;
      for (const [i, r] of rows.entries()) {
        // created_at keeps the order of the file.
        const fresh = (await c.query(`INSERT INTO leads (id, ${COLUMNS}, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + $10 * interval '1 microsecond')
          ON CONFLICT (id) DO NOTHING`, [r.id, ...values(r), i])).rowCount;
        let changed = 0;
        if (!fresh) changed = (await c.query(`UPDATE leads SET (${COLUMNS}) = ($2, $3, $4, $5, $6, $7, $8, $9)
          WHERE id = $1 AND (${COLUMNS}) IS DISTINCT FROM ($2, $3, $4, $5, $6, $7::date, $8::date, $9)`, [r.id, ...values(r)])).rowCount;
        let more = 0;
        for (const n of r.notes) more += (await c.query('INSERT INTO lead_notes (lead_id, ts, body) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [r.id, n.ts, n.text])).rowCount;
        added += fresh;
        notes += more;
        if (!fresh && (changed || more)) updated++;
      }
      if (added || updated) await log(c, user, 'leads_imported', `${added}+${updated}`);
      return { added, updated, notes };
    });
    return merged ? { ...out, merged } : out;
  },
};
