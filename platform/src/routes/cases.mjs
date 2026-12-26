// Cases, hearing dates and updates. Client routes filter by the signed-in user's id and list
// their columns, so office_note cannot reach a client.
import { body, date, fail, oneOf, text, uuid } from '../http.mjs';
import { clientFor, log, owned } from '../access.mjs';
import { DOC_COLUMNS } from './documents.mjs';

const COLUMNS = `c.id, c.title, c.court, c.case_no, c.stage, c.status, to_char(c.next_hearing, 'YYYY-MM-DD') AS next_hearing, c.hearing_note`;
const OFFICE_COLUMNS = `${COLUMNS}, c.client_id, u.name AS client_name, c.office_note`;
const ORDER = `ORDER BY c.status = 'closed', c.next_hearing NULLS LAST, c.created_at DESC`;

const fields = b => [
  text(b.title, 200, { required: true }), text(b.court, 200), text(b.case_no, 100), text(b.stage, 200),
  date(b.next_hearing), text(b.hearing_note, 1000), text(b.office_note, 5000),
];
const officeCase = async (db, id) => (await db.query(`SELECT ${OFFICE_COLUMNS} FROM cases c JOIN users u ON u.id = c.client_id WHERE c.id = $1`, [uuid(id)])).rows[0] || fail(404, 'not_found');
const updates = async (db, id) => (await db.query('SELECT id, body, created_at FROM case_updates WHERE case_id = $1 ORDER BY created_at DESC, id DESC', [id])).rows;
const documents = async (db, user, row, clientId) => (await db.query(`SELECT ${DOC_COLUMNS} FROM documents d WHERE d.case_id = $2 AND d.client_id = $3 AND d.ready ORDER BY d.created_at DESC`, [user.id, row.id, clientId])).rows;

export default {
  'GET /api/cases': async ({ db, user }) => ({ cases: (await db.query(`SELECT ${COLUMNS} FROM cases c WHERE c.client_id = $1 ${ORDER}`, [user.id])).rows }),

  'GET /api/cases/:id': async ({ db, user, params }) => {
    const { rows: [row] } = await db.query(`SELECT ${COLUMNS} FROM cases c WHERE c.id = $1 AND c.client_id = $2`, [uuid(params.id), user.id]);
    if (!row) fail(404, 'not_found');
    return { case: row, updates: await updates(db, row.id), documents: await documents(db, user, row, user.id) };
  },

  'GET /api/office/cases': async ({ db }) => ({ cases: (await db.query(`SELECT ${OFFICE_COLUMNS} FROM cases c JOIN users u ON u.id = c.client_id ${ORDER}`)).rows }),

  'GET /api/office/cases/:id': async ({ db, user, params }) => {
    const row = await officeCase(db, params.id);
    return {
      case: row,
      updates: await updates(db, row.id),
      documents: await documents(db, user, row, row.client_id),
      payments: (await db.query('SELECT id, description, amount, status, note, created_at, paid_at, receipt_id FROM payments WHERE case_id = $1 ORDER BY created_at DESC', [row.id])).rows,
    };
  },

  'POST /api/office/cases': async ({ db, req, user }) => {
    const b = await body(req);
    const clientId = await clientFor(db, user, b.client_id);
    const { rows: [{ id }] } = await db.query(`INSERT INTO cases (client_id, title, court, case_no, stage, next_hearing, hearing_note, office_note)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`, [clientId, ...fields(b)]);
    await log(db, user, 'case_added', id);
    return { case: await officeCase(db, id) };
  },

  'PUT /api/office/cases/:id': async ({ db, req, user, params }) => {
    const b = await body(req);
    const { id } = await owned(db, user, 'cases', params.id);
    const status = b.status == null ? null : oneOf(b.status, ['open', 'closed']);
    await db.query(`UPDATE cases SET title = $2, court = $3, case_no = $4, stage = $5, next_hearing = $6, hearing_note = $7, office_note = $8,
      status = COALESCE($9, status) WHERE id = $1`, [id, ...fields(b), status]);
    await log(db, user, 'case_changed', id);
    return { case: await officeCase(db, id) };
  },

  'POST /api/office/cases/:id/updates': async ({ db, req, user, params }) => {
    const b = await body(req);
    const { id } = await owned(db, user, 'cases', params.id);
    const { rows: [update] } = await db.query('INSERT INTO case_updates (case_id, body) VALUES ($1, $2) RETURNING id, body, created_at', [id, text(b.body, 5000, { required: true })]);
    await log(db, user, 'update_added', id);
    return { update };
  },

  'DELETE /api/office/cases/:id/updates/:update': async ({ db, user, params }) => {
    const { id } = await owned(db, user, 'cases', params.id);
    const n = /^\d{1,15}$/.test(params.update) ? params.update : fail(404, 'not_found');
    if (!(await db.query('DELETE FROM case_updates WHERE id = $1 AND case_id = $2', [n, id])).rowCount) fail(404, 'not_found');
    await log(db, user, 'update_removed', id);
  },
};
