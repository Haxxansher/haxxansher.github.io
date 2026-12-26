import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { start, person, office, client } from './setup.mjs';

const MB = 1024 * 1024, PART = 3 * MB;
let env, off, a, b;
before(async () => {
  env = await start({ port: 55000 + (process.pid % 1000) });
  off = await office(env.app);
  a = await client(env.app, off, 'Test Client A', '03001110001');
  b = await client(env.app, off, 'Test Client B', '03001110002');
});
after(() => env.stop());

const pdf = (size = 100) => { const x = randomBytes(size); x.set(Buffer.from('%PDF-').subarray(0, size)); return new Uint8Array(x); };
const begin = (who, bytes, more = {}) => who('POST', '/api/documents', { name: 'paper.pdf', type: 'application/pdf', size: bytes.length, kind: 'document', case_id: null, ...more });
const piece = (bytes, n) => bytes.slice(n * PART, (n + 1) * PART);
async function upload(who, bytes, more) {
  const r = await begin(who, bytes, more);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  for (let n = 0; n < r.data.parts; n++) assert.equal((await who('PUT', `/api/documents/${r.data.id}/parts/${n}`, piece(bytes, n))).status, 200);
  const done = await who('POST', `/api/documents/${r.data.id}/finish`, {});
  assert.equal(done.status, 200, JSON.stringify(done.data));
  return done.data.document;
}
const ids = async (who, path = '/api/documents') => (await who('GET', path)).data.documents.map(d => d.id);
const answer = r => [r.status, r.data.error];

test('a 9 MB file comes back byte for byte, as a download only', async () => {
  const bytes = pdf(9 * MB);
  const doc = await upload(a.call, bytes);
  assert.equal(doc.mine, true);
  for (const who of [a.call, off]) {
    const r = await who('GET', `/api/documents/${doc.id}/file`);
    assert.equal(r.status, 200);
    assert.ok(Buffer.from(bytes).equals(Buffer.from(r.data)));
    const h = k => r.res.headers.get(k);
    assert.match(h('content-disposition'), /^attachment; /);
    assert.deepEqual([h('content-type'), h('content-length'), h('x-content-type-options'), h('content-security-policy'), h('cache-control')],
      ['application/pdf', String(bytes.length), 'nosniff', 'sandbox', 'no-store']);
  }
  assert.ok((await env.db.query(`SELECT 1 FROM activity WHERE action = 'document_downloaded' AND item = $1 AND user_id = $2`, [doc.id, a.id])).rowCount);
});

test('another client gets 404 for every read, part, finish and delete, finished or not', async () => {
  const bytes = pdf();
  const done = await upload(b.call, bytes);
  const open = (await begin(b.call, bytes)).data.id;
  await b.call('PUT', `/api/documents/${open}/parts/0`, bytes);
  for (const id of [done.id, open]) {
    for (const [method, path, data] of [
      ['GET', `/api/documents/${id}/file`], ['PUT', `/api/documents/${id}/parts/0`, pdf()],
      ['POST', `/api/documents/${id}/finish`, {}], ['DELETE', `/api/documents/${id}`, {}],
    ]) assert.deepEqual(answer(await a.call(method, path, data)), [404, 'not_found'], `${method} ${path}`);
  }
  assert.ok(!(await ids(a.call)).includes(done.id));
  assert.ok((await ids(b.call)).includes(done.id));
  assert.equal((await b.call('POST', `/api/documents/${open}/finish`, {})).status, 200);
  assert.ok(Buffer.from(bytes).equals(Buffer.from((await b.call('GET', `/api/documents/${open}/file`)).data)));
});

test('a client cannot choose the client, or use another client\'s case', async () => {
  const doc = await upload(a.call, pdf(), { client_id: b.id });
  assert.ok((await ids(a.call)).includes(doc.id));
  assert.ok(!(await ids(b.call)).includes(doc.id));
  const theirs = (await off('POST', '/api/office/cases', { client_id: b.id, title: 'B matter' })).data.case.id;
  assert.equal((await begin(a.call, pdf(), { case_id: theirs })).status, 404);
  assert.equal((await begin(off, pdf(), { client_id: a.id, case_id: theirs })).status, 404);
  assert.equal((await begin(off, pdf())).status, 404); // the office must name a client
});

test('only the uploader adds parts, even for the office', async () => {
  const id = (await begin(a.call, pdf())).data.id;
  assert.equal((await off('PUT', `/api/documents/${id}/parts/0`, pdf())).status, 404);
  assert.equal((await off('POST', `/api/documents/${id}/finish`, {})).status, 404);
  const mine = await upload(off, pdf(), { client_id: a.id });
  assert.equal(mine.mine, true);
  assert.equal((await a.call('GET', '/api/documents')).data.documents.find(d => d.id === mine.id).mine, false);
  assert.equal((await a.call('PUT', `/api/documents/${mine.id}/parts/0`, pdf())).status, 404);
});

test('a file that is not what it says is refused and removed', async () => {
  const before = env.files.size();
  for (const [type, bytes] of [
    ['application/pdf', new TextEncoder().encode('<html><script>x</script></html>')],
    ['image/jpeg', pdf()], ['image/png', pdf()], ['application/pdf', pdf(3)],
  ]) {
    const id = (await begin(a.call, bytes, { type })).data.id;
    await a.call('PUT', `/api/documents/${id}/parts/0`, bytes);
    assert.deepEqual(answer(await a.call('POST', `/api/documents/${id}/finish`, {})), [400, 'file_type']);
    assert.equal((await env.db.query('SELECT 1 FROM documents WHERE id = $1', [id])).rowCount, 0);
    assert.equal(env.files.size(), before);
  }
  assert.deepEqual(answer(await begin(a.call, pdf(), { type: 'text/html' })), [400, 'file_type']);
});

test('real JPG and PNG beginnings are accepted', async () => {
  await upload(a.call, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), { type: 'image/jpeg', name: 'a.jpg' });
  await upload(a.call, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 1]), { type: 'image/png', name: 'a.png' });
});

test('wrong sizes, wrong part numbers and a missing part are refused', async () => {
  for (const size of [0, -1, 1.5, '100', 15 * MB + 1]) assert.deepEqual(answer(await a.call('POST', '/api/documents', { name: 'x.pdf', type: 'application/pdf', size })), [400, 'file_size'], String(size));
  const bytes = pdf(PART + 10);
  const { id, parts, part_size } = (await begin(a.call, bytes)).data;
  assert.deepEqual([parts, part_size], [2, PART]);
  const put = (n, data, headers) => a.call('PUT', `/api/documents/${id}/parts/${n}`, data, headers);
  for (const [n, data] of [[0, bytes.slice(0, PART - 1)], [0, bytes.slice(0, PART + 1)], [1, bytes.slice(PART, PART + 9)], [1, bytes], [1, new Uint8Array(0)], [2, bytes.slice(PART)], [-1, bytes.slice(PART)], ['x', bytes.slice(PART)]]) {
    assert.deepEqual(answer(await put(n, data)), [400, 'bad_part'], `${n}:${data.length}`);
  }
  assert.equal((await put(1, bytes.slice(PART), { 'content-type': 'text/plain' })).status, 415);
  await put(0, piece(bytes, 0));
  assert.deepEqual(answer(await a.call('POST', `/api/documents/${id}/finish`, {})), [400, 'file_type']); // part 1 never came
  assert.equal((await put(1, piece(bytes, 1))).status, 404);
});

test('nothing can be added or changed after finish', async () => {
  const bytes = pdf();
  const doc = await upload(a.call, bytes);
  assert.deepEqual(answer(await a.call('PUT', `/api/documents/${doc.id}/parts/0`, pdf())), [409, 'already_uploaded']);
  assert.equal((await a.call('POST', `/api/documents/${doc.id}/finish`, {})).data.document.id, doc.id); // harmless repeat
  assert.ok(Buffer.from(bytes).equals(Buffer.from((await a.call('GET', `/api/documents/${doc.id}/file`)).data)));
});

test('an unfinished file is not listed or downloadable, and its owner may clear it away', async () => {
  const id = (await begin(a.call, pdf())).data.id;
  await a.call('PUT', `/api/documents/${id}/parts/0`, pdf());
  assert.ok(!(await ids(a.call)).includes(id));
  assert.ok(!(await ids(off, '/api/office/documents')).includes(id));
  assert.equal((await a.call('GET', `/api/documents/${id}/file`)).status, 404);
  const before = env.files.size();
  assert.equal((await a.call('DELETE', `/api/documents/${id}`, {})).status, 200);
  assert.equal(env.files.size(), before - 1);
});

test('file names with quotes, newlines and Urdu are safe', async () => {
  const name = 'بیانِ حلفی "final"\r\nSet-Cookie: x=1;\\ (ا)*\'\u202Efdp.pdf';
  const doc = await upload(a.call, pdf(), { name });
  assert.ok(!/[\r\n\u202E]/.test(doc.name));
  assert.ok(doc.name.startsWith('بیانِ حلفی "final"'));
  const check = async () => {
    const r = await a.call('GET', `/api/documents/${doc.id}/file`);
    const h = r.res.headers.get('content-disposition');
    assert.match(h, /^attachment; filename="[^"\\\r\n]*"; filename\*=UTF-8''[A-Za-z0-9%._~!-]+$/);
    assert.equal(r.res.headers.get('set-cookie'), null);
    return decodeURIComponent(h.split("''")[1]);
  };
  assert.equal(await check(), doc.name);
  await env.db.query('UPDATE documents SET name = $2 WHERE id = $1', [doc.id, name]); // even a raw name in the database
  assert.equal(await check(), name);
  assert.equal((await begin(a.call, pdf(), { name: ' \n ' })).status, 400);
});

test('office list filters by client; only the office removes a finished file', async () => {
  const doc = await upload(a.call, pdf());
  const listed = (await off('GET', `/api/office/documents?client_id=${a.id}`)).data.documents;
  assert.ok(listed.some(d => d.id === doc.id) && listed.every(d => d.client_name === 'Test Client A'));
  assert.equal((await a.call('GET', '/api/office/documents')).status, 403);
  assert.equal((await a.call('DELETE', `/api/documents/${doc.id}`, {})).status, 403);
  const before = env.files.size();
  assert.equal((await off('DELETE', `/api/documents/${doc.id}`, {})).status, 200);
  assert.equal(env.files.size(), before - 1);
  assert.equal((await a.call('GET', `/api/documents/${doc.id}/file`)).status, 404);
});

test('the receipt of a paid fee cannot be removed', async () => {
  const doc = await upload(a.call, pdf(), { kind: 'receipt' });
  const { rows: [p] } = await env.db.query(`INSERT INTO payments (client_id, description, amount, status, receipt_id) VALUES ($1, 'Test fee', 100, 'paid', $2) RETURNING id`, [a.id, doc.id]);
  assert.deepEqual(answer(await off('DELETE', `/api/documents/${doc.id}`, {})), [409, 'in_use']);
  await env.db.query(`UPDATE payments SET status = 'submitted' WHERE id = $1`, [p.id]);
  assert.equal((await off('DELETE', `/api/documents/${doc.id}`, {})).status, 200);
});

test('a receipt that is another client\'s cannot be used', async () => {
  const fee = (await off('POST', '/api/office/payments', { client_id: b.id, case_id: null, description: 'Fee for B', amount: 5000 })).data.payment;
  assert.ok(fee, 'payments routes are needed for this test');
  const theirs = await upload(b.call, pdf(), { kind: 'receipt' }), mine = await upload(a.call, pdf(), { kind: 'receipt' });
  assert.equal((await a.call('POST', `/api/payments/${fee.id}/receipt`, { document_id: mine.id })).status, 404);
  assert.equal((await b.call('POST', `/api/payments/${fee.id}/receipt`, { document_id: mine.id })).status, 404);
  assert.equal((await b.call('POST', `/api/payments/${fee.id}/receipt`, { document_id: theirs.id })).status, 200);
});

test('too many unfinished uploads are refused, and old ones are cleared', async () => {
  const c = await client(env.app, off, 'Test Client C', '03001110003');
  for (let i = 0; i < 20; i++) assert.equal((await begin(c.call, pdf())).status, 201);
  assert.deepEqual(answer(await begin(c.call, pdf())), [409, 'too_many']);
  await env.db.query(`UPDATE documents SET created_at = now() - interval '2 days' WHERE client_id = $1`, [c.id]);
  assert.equal((await begin(c.call, pdf())).status, 201);
});

test('a signed-out visitor gets nothing', async () => {
  const doc = await upload(a.call, pdf());
  assert.equal((await person(env.app, '10.3.0.1')('GET', `/api/documents/${doc.id}/file`)).status, 401);
});
test('a file name always ends as its checked type', async () => {
  const { typedName } = await import('../src/routes/documents.mjs');
  assert.equal(typedName('court order.pdf.hta', 'application/pdf'), 'court order.pdf.hta.pdf');
  assert.equal(typedName('حکم.PDF', 'application/pdf'), 'حکم.PDF');
  assert.equal(typedName('photo.jpeg', 'image/jpeg'), 'photo.jpeg');
});
