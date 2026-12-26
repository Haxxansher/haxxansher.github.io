// Private client files. A file arrives in parts, is checked, and only then becomes visible.
// Every route goes through `owned`, so another person's document is a 404.
import { body, fail, json, oneOf, text, uuid } from '../http.mjs';
import { clientFor, isOffice, log, owned, tx } from '../access.mjs';

export const PART_SIZE = 3 * 1024 * 1024;
export const MAX_SIZE = 15 * 1024 * 1024;
const MAX_READY = 200, MAX_UNFINISHED = 20;
// The first bytes each accepted type must have.
const SIGNATURES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
};

// What a list may show. `$1` must be the signed-in user's id.
export const DOC_COLUMNS = `d.id, d.name, d.type, d.size, d.kind, d.case_id, d.created_at, d.uploaded_by IS NOT DISTINCT FROM $1::uuid AS mine`;

const keys = d => Array.from({ length: d.parts }, (_, n) => `${d.client_id}/${d.id}/${n}`);
const removeParts = async (files, d) => { for (const k of keys(d)) await files.remove(k); };
const partLength = (d, n) => (n < d.parts - 1 ? PART_SIZE : d.size - PART_SIZE * (d.parts - 1));

// Drops control characters and the marks that can make a name read backwards. Urdu and its joiners stay.
const cleanName = v => text(typeof v === 'string' ? v.toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ') : v, 200, { required: true, code: 'invalid_name' });

// The name always ends as its checked type does, so "order.pdf.exe" cannot reach a computer under that name.
const ENDINGS = { 'application/pdf': /\.pdf$/i, 'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i };
const ADD = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
export const typedName = (name, type) => (ENDINGS[type].test(name) ? name : name + ADD[type]);

// RFC 6266 and 5987: a plain ASCII stand-in, then the real name percent-encoded.
export function disposition(name) {
  const safe = String(name).toWellFormed();
  const ascii = safe.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(safe).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// The request body, never holding more than `max` bytes.
async function rawBody(req, max) {
  const chunks = [];
  let total = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) { await reader.cancel(); fail(400, 'bad_part'); }
      chunks.push(value);
    }
  }
  return new Uint8Array(Buffer.concat(chunks));
}

// The document row, held until the transaction ends. Only whoever started an upload may add to it.
async function lockUpload(c, user, id, mode) {
  const { rows: [d] } = await c.query(`SELECT * FROM documents WHERE id = $1 AND ($2 OR client_id = $3) FOR ${mode}`, [id, isOffice(user), user.id]);
  if (!d || d.uploaded_by !== user.id) fail(404, 'not_found');
  return d;
}

const shown = async (db, user, id) => (await db.query(`SELECT ${DOC_COLUMNS} FROM documents d WHERE d.id = $2`, [user.id, id])).rows[0];

export default {
  'POST /api/documents': async ({ db, files, req, user }) => {
    const b = await body(req);
    const type = oneOf(b.type, Object.keys(SIGNATURES), 'file_type');
    const name = typedName(cleanName(b.name), type);
    const size = Number.isInteger(b.size) && b.size >= 1 && b.size <= MAX_SIZE ? b.size : fail(400, 'file_size');
    const kind = oneOf(b.kind ?? 'document', ['document', 'receipt']);
    const clientId = await clientFor(db, user, b.client_id);
    const caseId = b.case_id == null || b.case_id === '' ? null : uuid(b.case_id);
    if (caseId && !(await db.query('SELECT 1 FROM cases WHERE id = $1 AND client_id = $2', [caseId, clientId])).rowCount) fail(404, 'not_found');
    const parts = Math.ceil(size / PART_SIZE);
    const id = await tx(db, async c => {
      await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [clientId]); // counts cannot be raced
      // Uploads abandoned for a day are cleared, so they never use up the limit for good.
      const old = await c.query(`SELECT id, client_id, parts FROM documents WHERE client_id = $1 AND NOT ready AND created_at < now() - interval '1 day' FOR UPDATE`, [clientId]);
      for (const d of old.rows) { await removeParts(files, d); await c.query('DELETE FROM documents WHERE id = $1', [d.id]); }
      const { rows: [n] } = await c.query('SELECT count(*) FILTER (WHERE ready)::int AS ready, count(*) FILTER (WHERE NOT ready)::int AS unfinished FROM documents WHERE client_id = $1', [clientId]);
      if (n.ready >= MAX_READY || n.unfinished >= MAX_UNFINISHED) fail(409, 'too_many');
      return (await c.query(`INSERT INTO documents (client_id, case_id, kind, name, type, size, parts, uploaded_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [clientId, caseId, kind, name, type, size, parts, user.id])).rows[0].id;
    });
    return json({ id, parts, part_size: PART_SIZE }, 201);
  },

  'PUT /api/documents/:id/parts/:n': async ({ db, files, req, user, params }) => {
    const doc = await owned(db, user, 'documents', params.id);
    if (doc.uploaded_by !== user.id) fail(404, 'not_found');
    if (doc.ready) fail(409, 'already_uploaded');
    const n = /^\d{1,2}$/.test(params.n) ? Number(params.n) : -1;
    if (n < 0 || n >= doc.parts) fail(400, 'bad_part');
    if (!/^application\/octet-stream\b/.test(req.headers.get('content-type') || '')) fail(415, 'bad_part');
    const bytes = await rawBody(req, partLength(doc, n));
    if (bytes.length !== partLength(doc, n)) fail(400, 'bad_part');
    // The shared lock keeps "finish" waiting, so a part cannot change after the file has been checked.
    await tx(db, async c => {
      const d = await lockUpload(c, user, doc.id, 'SHARE');
      if (d.ready) fail(409, 'already_uploaded');
      await files.put(`${d.client_id}/${d.id}/${n}`, bytes);
    });
  },

  'POST /api/documents/:id/finish': async ({ db, files, user, params }) => {
    const doc = await owned(db, user, 'documents', params.id);
    const good = await tx(db, async c => {
      const d = await lockUpload(c, user, doc.id, 'UPDATE');
      if (d.ready) return true; // asked twice, for example after a lost answer
      let ok = true;
      for (const [n, key] of keys(d).entries()) {
        const bytes = await files.get(key);
        if (!bytes || bytes.length !== partLength(d, n) || (n === 0 && !SIGNATURES[d.type].every((x, i) => bytes[i] === x))) { ok = false; break; }
      }
      if (ok) {
        await c.query('UPDATE documents SET ready = true WHERE id = $1', [d.id]);
        await log(c, user, 'document_added', d.id);
      } else {
        await removeParts(files, d);
        await c.query('DELETE FROM documents WHERE id = $1', [d.id]);
        await log(c, user, 'document_refused', d.id);
      }
      return ok;
    });
    if (!good) fail(400, 'file_type');
    return { document: await shown(db, user, doc.id) };
  },

  'GET /api/documents': async ({ db, user }) => ({
    documents: (await db.query(`SELECT ${DOC_COLUMNS} FROM documents d WHERE d.client_id = $1 AND d.ready ORDER BY d.created_at DESC`, [user.id])).rows,
  }),

  'GET /api/office/documents': async ({ db, url, user }) => {
    const only = url.searchParams.get('client_id');
    return {
      documents: (await db.query(`SELECT ${DOC_COLUMNS}, u.name AS client_name FROM documents d JOIN users u ON u.id = d.client_id
        WHERE d.ready AND ($2::uuid IS NULL OR d.client_id = $2) ORDER BY d.created_at DESC`, [user.id, only ? uuid(only) : null])).rows,
    };
  },

  'GET /api/documents/:id/file': async ({ db, files, user, params }) => {
    const d = await owned(db, user, 'documents', params.id);
    if (!d.ready) fail(404, 'not_found');
    const list = keys(d);
    let first = await files.get(list[0]);
    if (!first) fail(404, 'not_found');
    await log(db, user, 'document_downloaded', d.id);
    let n = 0;
    const stream = new ReadableStream({
      async pull(out) {
        const bytes = n === 0 ? first : await files.get(list[n]);
        first = null;
        if (!bytes) return out.error(new Error('a file part is missing'));
        out.enqueue(bytes);
        if (++n === list.length) out.close();
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': d.type,
        'Content-Length': String(d.size),
        'Content-Disposition': disposition(d.name),
        'Content-Security-Policy': 'sandbox',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  },

  // The office may remove any file. A client may only clear away their own unfinished upload.
  'DELETE /api/documents/:id': async ({ db, files, user, params }) => {
    const doc = await owned(db, user, 'documents', params.id);
    await tx(db, async c => {
      const { rows: [d] } = await c.query('SELECT * FROM documents WHERE id = $1 FOR UPDATE', [doc.id]);
      if (!d) fail(404, 'not_found');
      if (!isOffice(user) && (d.ready || d.uploaded_by !== user.id)) fail(403, 'office_only');
      const { rows } = await c.query('SELECT status FROM payments WHERE receipt_id = $1 FOR UPDATE', [d.id]);
      if (rows.some(p => p.status === 'paid')) fail(409, 'in_use');
      await removeParts(files, d);
      await c.query('DELETE FROM documents WHERE id = $1', [d.id]);
      await log(c, user, 'document_removed', d.id);
    });
  },
};
