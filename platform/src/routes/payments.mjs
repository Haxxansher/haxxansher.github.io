import { body, fail, oneOf, text, uuid } from '../http.mjs';
import { clientFor, log, owned, tx } from '../access.mjs';

const OWN = 'id, description, amount, status, note, created_at, paid_at, receipt_id';
const OFFICE_SELECT = `SELECT p.id, p.description, p.amount, p.status, p.note, p.created_at, p.paid_at, p.receipt_id,
  p.client_id, p.booking_id, p.case_id, u.name AS client_name FROM payments p JOIN users u ON u.id = p.client_id`;
const officePayment = async (db, id) => (await db.query(`${OFFICE_SELECT} WHERE p.id = $1`, [id])).rows[0];

export default {
  'GET /api/payments': async ({ db, user }) => ({ payments: (await db.query(`SELECT ${OWN} FROM payments WHERE client_id = $1 ORDER BY created_at DESC`, [user.id])).rows }),

  'POST /api/payments/:id/receipt': async ({ db, req, user, params }) => {
    const b = await body(req);
    const payment = await tx(db, async c => {
      const mine = await owned(c, user, 'payments', params.id);
      const doc = await owned(c, user, 'documents', b.document_id);
      // Their own only, even for the office: this route is the client saying "I have paid".
      if (mine.client_id !== user.id || doc.client_id !== user.id) fail(404, 'not_found');
      const { rows: [p] } = await c.query('SELECT * FROM payments WHERE id = $1 AND client_id = $2 FOR UPDATE', [mine.id, user.id]);
      if (p.status === 'paid') fail(409, 'already_paid');
      if (p.status === 'cancelled') fail(409, 'invalid');
      const { rows: [d] } = await c.query('SELECT * FROM documents WHERE id = $1 AND client_id = $2 FOR UPDATE', [doc.id, user.id]);
      if (!d || !d.ready || d.kind !== 'receipt') fail(400, 'invalid');
      if ((await c.query('SELECT 1 FROM payments WHERE receipt_id = $1 AND id <> $2', [d.id, p.id])).rowCount) fail(409, 'in_use');
      const { rows: [done] } = await c.query(`UPDATE payments SET receipt_id = $3, status = 'submitted', note = '' WHERE id = $1 AND client_id = $2 RETURNING ${OWN}`, [p.id, user.id, d.id]);
      await log(c, user, 'receipt_sent', p.id);
      return done;
    });
    return { payment };
  },

  'GET /api/office/payments': async ({ db }) => ({ payments: (await db.query(`${OFFICE_SELECT} ORDER BY p.created_at DESC`)).rows }),

  'POST /api/office/payments': async ({ db, req, user }) => {
    const b = await body(req);
    const clientId = await clientFor(db, user, b.client_id);
    let caseId = null;
    if (b.case_id != null && b.case_id !== '') {
      const found = await owned(db, user, 'cases', b.case_id);
      if (found.client_id !== clientId) fail(404, 'not_found');
      caseId = found.id;
    }
    const description = text(b.description, 300, { required: true });
    const amount = Number.isInteger(b.amount) && b.amount > 0 && b.amount <= 100_000_000 ? b.amount : fail(400, 'invalid');
    const { rows: [made] } = await db.query('INSERT INTO payments (client_id, case_id, description, amount) VALUES ($1, $2, $3, $4) RETURNING id', [clientId, caseId, description, amount]);
    await log(db, user, 'payment_added', made.id);
    return { payment: await officePayment(db, made.id) };
  },

  'PUT /api/office/payments/:id': async ({ db, req, user, params }) => {
    const b = await body(req), id = uuid(params.id);
    const status = oneOf(b.status, ['paid', 'due', 'cancelled']), note = text(b.note, 500);
    const payment = await tx(db, async c => {
      const { rows: [link] } = await c.query('SELECT booking_id FROM payments WHERE id = $1', [id]);
      if (!link) fail(404, 'not_found');
      // Booking first, then payment: the same order as cancelling a booking, so the two cannot lock each other.
      const booking = link.booking_id ? (await c.query('SELECT status FROM bookings WHERE id = $1 FOR UPDATE', [link.booking_id])).rows[0] : null;
      const { rows: [p] } = await c.query('SELECT status FROM payments WHERE id = $1 FOR UPDATE', [id]);
      if (p.status === 'paid') fail(409, 'already_paid');
      if (booking?.status === 'cancelled' && status !== 'cancelled') fail(409, 'invalid');
      await c.query(`UPDATE payments SET status = $2, note = $3, paid_at = CASE WHEN $2 = 'paid' THEN now() END WHERE id = $1`, [id, status, note]);
      if (status === 'paid' && link.booking_id) await c.query(`UPDATE bookings SET status = 'confirmed' WHERE id = $1 AND status = 'accepted'`, [link.booking_id]);
      await log(c, user, `payment_${status}`, id);
      return officePayment(c, id);
    });
    return { payment };
  },
};
