// Router and request helpers. Handlers get one context object and return a value (sent as JSON) or a Response.
export class HttpError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
export const fail = (status, code) => { throw new HttpError(status, code); };
export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = v => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : fail(404, 'not_found'));
// Trimmed text no longer than max. A missing or empty value is '' unless required.
export function text(v, max, { required = false, code = 'invalid' } = {}) {
  if (v == null) v = '';
  if (typeof v !== 'string') fail(400, code);
  v = v.trim();
  if (v.length > max || (required && !v)) fail(400, code);
  return v;
}
export const oneOf = (v, list, code = 'invalid') => (list.includes(v) ? v : fail(400, code));
export function date(v, { required = false, code = 'invalid_date' } = {}) {
  if (v == null || v === '') return required ? fail(400, code) : null;
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  return ok ? v : fail(400, code);
}
export async function body(req) {
  if (!/^application\/json\b/.test(req.headers.get('content-type') || '')) fail(415, 'json_only');
  const b = await req.json().catch(() => null);
  return b && typeof b === 'object' && !Array.isArray(b) ? b : fail(400, 'invalid');
}

// "GET /api/cases/:id" to a matcher.
export function compile(table) {
  return Object.entries(table).map(([key, handler]) => {
    const [method, path] = key.split(' ');
    const names = [];
    const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
    return { method, re, names, handler, path };
  });
}
export function match(routes, method, path) {
  let seen = false;
  for (const r of routes) {
    const m = r.re.exec(path);
    if (!m) continue;
    seen = true;
    if (r.method === method) return { route: r, params: Object.fromEntries(r.names.map((n, i) => [n, m[i + 1]])) };
  }
  return { seen };
}
