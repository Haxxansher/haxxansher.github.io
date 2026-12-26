import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, client } from './setup.mjs';

const SECRET = 'OFFICE-ONLY-SECRET-NOTE';
let env, off, a, b, mine, theirs;
before(async () => {
  env = await start({ port: 56000 + (process.pid % 1000) });
  off = await office(env.app);
  a = await client(env.app, off, 'Test Client A', '03002220001');
  b = await client(env.app, off, 'Test Client B', '03002220002');
  const add = async (who, title) => (await off('POST', '/api/office/cases', { client_id: who.id, title, court: 'Test Court', case_no: '1/2026', stage: 'Arguments', next_hearing: '2027-03-15', hearing_note: 'Bring ID card', office_note: SECRET })).data.case;
  mine = await add(a, 'Matter of A');
  theirs = await add(b, 'Matter of B');
  await off('POST', `/api/office/cases/${mine.id}/updates`, { body: 'Written statement filed.' });
});
after(() => env.stop());

test('a client sees only their own cases, with plain dates and no office note', async () => {
  const list = await a.call('GET', '/api/cases');
  assert.deepEqual(list.data.cases.map(c => c.id), [mine.id]);
  assert.equal(list.data.cases[0].next_hearing, '2027-03-15');
  const one = await a.call('GET', `/api/cases/${mine.id}`);
  assert.equal(one.data.updates[0].body, 'Written statement filed.');
  for (const r of [list, one, await a.call('GET', '/api/documents'), await a.call('GET', '/api/payments')]) {
    const raw = JSON.stringify(r.data);
    assert.ok(!raw.includes(SECRET) && !raw.includes('office_note'), raw);
  }
});

test('another client\'s case is 404, like one that does not exist', async () => {
  for (const id of [theirs.id, '00000000-0000-4000-8000-000000000000', 'nonsense']) {
    const r = await a.call('GET', `/api/cases/${id}`);
    assert.deepEqual([r.status, r.data.error], [404, 'not_found']);
  }
});

test('a client cannot use any office case route', async () => {
  for (const [method, path, data] of [
    ['GET', '/api/office/cases'], ['GET', `/api/office/cases/${mine.id}`], ['POST', '/api/office/cases', { client_id: a.id, title: 'x' }],
    ['PUT', `/api/office/cases/${mine.id}`, { title: 'x' }], ['POST', `/api/office/cases/${mine.id}/updates`, { body: 'x' }], ['DELETE', `/api/office/cases/${mine.id}/updates/1`, {}],
  ]) assert.equal((await a.call(method, path, data)).status, 403, `${method} ${path}`);
});

test('the office sees notes, and changes a case without moving it to someone else', async () => {
  const one = (await off('GET', `/api/office/cases/${mine.id}`)).data;
  assert.deepEqual([one.case.office_note, one.case.client_name, one.payments], [SECRET, 'Test Client A', []]);
  assert.equal((await off('GET', '/api/office/cases')).data.cases.length, 2);
  const changed = (await off('PUT', `/api/office/cases/${mine.id}`, { ...one.case, client_id: b.id, stage: 'Judgment', status: 'closed' })).data.case;
  assert.deepEqual([changed.client_id, changed.stage, changed.status, changed.next_hearing], [a.id, 'Judgment', 'closed', '2027-03-15']);
  assert.equal((await off('PUT', `/api/office/cases/${mine.id}`, { title: 'Matter of A' })).data.case.status, 'closed');
});

test('bad input is refused', async () => {
  assert.equal((await off('POST', '/api/office/cases', { client_id: a.id, title: ' ' })).status, 400);
  assert.equal((await off('POST', '/api/office/cases', { client_id: a.id, title: 'x', next_hearing: '2027-02-30' })).status, 400);
  assert.equal((await off('PUT', `/api/office/cases/${mine.id}`, { title: 'x', status: 'gone' })).status, 400);
  const officeId = (await off('GET', '/api/me')).data.user.id;
  assert.equal((await off('POST', '/api/office/cases', { client_id: officeId, title: 'x' })).status, 404);
});

test('an update is removed only through its own case', async () => {
  const u = (await off('POST', `/api/office/cases/${theirs.id}/updates`, { body: 'For B only' })).data.update;
  assert.equal((await off('DELETE', `/api/office/cases/${mine.id}/updates/${u.id}`, {})).status, 404);
  assert.equal((await off('DELETE', `/api/office/cases/${theirs.id}/updates/x`, {})).status, 404);
  assert.equal((await off('DELETE', `/api/office/cases/${theirs.id}/updates/${u.id}`, {})).status, 200);
  assert.deepEqual((await b.call('GET', `/api/cases/${theirs.id}`)).data.updates, []);
});
