import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, client } from './setup.mjs';

let env, off, a, b;
before(async () => {
  env = await start({ port: 55000 + (process.pid % 1000) });
  off = await office(env.app);
  a = await client(env.app, off, 'Client A', '03001111111');
  b = await client(env.app, off, 'Client B', '03002222222');
});
after(() => env.stop());

// Rows go straight in: the upload route has its own tests.
const doc = async (clientId, { kind = 'receipt', ready = true } = {}) => (await env.db.query(
  `INSERT INTO documents (client_id, kind, name, type, size, parts, ready) VALUES ($1, $2, 'r.pdf', 'application/pdf', 10, 1, $3) RETURNING id`, [clientId, kind, ready])).rows[0].id;
const add = async (clientId, extra = {}) => (await off('POST', '/api/office/payments', { client_id: clientId, case_id: null, description: 'Fee', amount: 2500, ...extra })).data.payment;
const send = (who, payment, document_id) => who.call('POST', `/api/payments/${payment}/receipt`, { document_id });

test('the office adds a fee; bad values are refused', async () => {
  const p = await add(a.id);
  assert.deepEqual([p.status, p.amount, p.client_name, p.client_id, p.booking_id, p.case_id], ['due', 2500, 'Client A', a.id, null, null]);
  for (const bad of [{ amount: 0 }, { amount: -1 }, { amount: 2.5 }, { amount: '10' }, { description: ' ' }]) {
    assert.equal((await off('POST', '/api/office/payments', { client_id: a.id, description: 'Fee', amount: 1, ...bad })).status, 400);
  }
  const theirs = (await env.db.query(`INSERT INTO cases (client_id, title) VALUES ($1, 'B case') RETURNING id`, [b.id])).rows[0].id;
  assert.equal((await off('POST', '/api/office/payments', { client_id: a.id, case_id: theirs, description: 'Fee', amount: 1 })).status, 404);
  assert.equal((await add(b.id, { case_id: theirs })).case_id, theirs);
});
test('a client sees and changes only their own fees', async () => {
  const mine = await add(a.id), myDoc = await doc(a.id), theirDoc = await doc(b.id);
  const listB = (await b.call('GET', '/api/payments')).data.payments;
  assert.ok(!listB.some(p => p.id === mine.id));
  assert.ok(listB.every(p => !('client_id' in p)));
  assert.equal((await send(b, mine.id, theirDoc)).status, 404);
  assert.equal((await send(b, mine.id, myDoc)).status, 404);
  assert.equal((await send(a, mine.id, theirDoc)).status, 404);
  assert.equal((await off('POST', `/api/payments/${mine.id}/receipt`, { document_id: myDoc })).status, 404);
  for (const [method, path] of [['GET', '/api/office/payments'], ['POST', '/api/office/payments'], ['PUT', `/api/office/payments/${mine.id}`]]) {
    assert.equal((await a.call(method, path, method === 'GET' ? undefined : { status: 'paid' })).status, 403);
  }
});
test('the receipt must be ready, of the receipt kind, and used once', async () => {
  const one = await add(a.id), two = await add(a.id);
  assert.equal((await send(a, one.id, await doc(a.id, { kind: 'document' }))).status, 400);
  assert.equal((await send(a, one.id, await doc(a.id, { ready: false }))).status, 400);
  const d = await doc(a.id);
  const ok = await send(a, one.id, d);
  assert.deepEqual([ok.data.payment.status, ok.data.payment.receipt_id], ['submitted', d]);
  assert.equal((await send(a, one.id, await doc(a.id))).status, 200); // may replace it while waiting
  assert.equal((await send(a, two.id, d)).status, 200); // no longer used by the first
  assert.equal((await send(a, one.id, d)).data.error, 'in_use');
});
test('returning a receipt, then paid: confirms the booking and cannot change again', async () => {
  const booking = (await env.db.query(`INSERT INTO bookings (reference, starts_at, minutes, status, mode, name, phone, timezone, matter, client_id)
    VALUES ('HR-TEST01', now() + interval '3 days', 30, 'accepted', 'online', 'Client A', '+923001111111', 'Asia/Karachi', 'other', $1) RETURNING id`, [a.id])).rows[0].id;
  const id = (await env.db.query(`INSERT INTO payments (client_id, booking_id, description, amount) VALUES ($1, $2, 'Consultation', 100) RETURNING id`, [a.id, booking])).rows[0].id;
  await send(a, id, await doc(a.id));
  const back = await off('PUT', `/api/office/payments/${id}`, { status: 'due', note: 'The amount is cut off.' });
  assert.deepEqual([back.data.payment.status, back.data.payment.paid_at], ['due', null]);
  assert.equal((await a.call('GET', '/api/payments')).data.payments.find(p => p.id === id).note, 'The amount is cut off.');
  const [one, two] = await Promise.all([1, 2].map(() => off('PUT', `/api/office/payments/${id}`, { status: 'paid' })));
  assert.deepEqual([one.status, two.status].sort(), [200, 409]);
  assert.equal([one, two].find(r => r.status === 409).data.error, 'already_paid');
  assert.ok([one, two].find(r => r.status === 200).data.payment.paid_at);
  assert.equal((await env.db.query('SELECT status FROM bookings WHERE id = $1', [booking])).rows[0].status, 'confirmed');
  assert.equal((await off('PUT', `/api/office/payments/${id}`, { status: 'due' })).status, 409);
  assert.equal((await send(a, id, await doc(a.id))).data.error, 'already_paid');
  // Cancelling the consultation leaves a paid fee as it is.
  await off('PUT', `/api/office/bookings/${booking}`, { status: 'cancelled' });
  assert.equal((await env.db.query('SELECT status FROM payments WHERE id = $1', [id])).rows[0].status, 'paid');
});
test('a cancelled fee takes no receipt', async () => {
  const p = await add(a.id);
  await off('PUT', `/api/office/payments/${p.id}`, { status: 'cancelled' });
  assert.equal((await send(a, p.id, await doc(a.id))).status, 409);
});
