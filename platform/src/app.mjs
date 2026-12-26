// Builds the API from the route files. `db` is a pg Pool, `files` stores file parts, `env` reads a setting.
import { compile, match, json, HttpError, fail } from './http.mjs';
import { currentUser } from './auth.mjs';
import { isOffice } from './access.mjs';
import account from './routes/account.mjs';
import clients from './routes/clients.mjs';
import bookings from './routes/bookings.mjs';
import cases from './routes/cases.mjs';
import documents from './routes/documents.mjs';
import payments from './routes/payments.mjs';
import leads from './routes/leads.mjs';
import settings from './routes/settings.mjs';
import reminders from './routes/reminders.mjs';

export const routes = compile({ ...account, ...clients, ...bookings, ...cases, ...documents, ...payments, ...leads, ...settings, ...reminders });
// Everything else under /api/ needs a signed-in user, and /api/office/ needs the office role.
export const OPEN = new Set(['GET /api/slots', 'POST /api/bookings', 'GET /api/me', 'POST /api/sign-in', 'POST /api/sign-out', 'POST /api/set-password', 'POST /api/setup']);

export function createApp({ db, files, env }) {
  return async function handle(req, { ip = 'unknown' } = {}) {
    try {
      const url = new URL(req.url);
      const found = match(routes, req.method, url.pathname.replace(/\/$/, ''));
      if (!found.route) fail(found.seen ? 405 : 404, found.seen ? 'method' : 'not_found');
      // A browser always sends Origin on these, so another website cannot make a signed-in person's browser act here.
      if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) fail(403, 'origin');
      const user = await currentUser(db, req);
      if (!OPEN.has(`${found.route.method} ${found.route.path}`)) {
        if (!user) fail(401, 'sign_in');
        if (found.route.path.startsWith('/api/office/') && !isOffice(user)) fail(403, 'office_only');
      }
      const out = await found.route.handler({ db, files, env, req, url, ip, user, params: found.params });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      console.error('API failure:', e?.code ?? '', e?.message ?? e); // never the request's contents
      return json({ error: 'server' }, 500);
    }
  };
}
