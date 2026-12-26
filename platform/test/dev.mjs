// The platform on http://localhost:8890 with an empty throwaway database. Setup code: test-setup-code-0001
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { start, ORIGIN } from './setup.mjs';

const pub = new URL('../public', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
// The same headers as on Netlify, so a page that breaks the security policy breaks here too.
const HEADERS = Object.fromEntries([...readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8').matchAll(/^ {4}([\w-]+) = "(.*)"$/gm)].map(m => [m[1], m[2]]).filter(([k]) => k !== 'Strict-Transport-Security'));
const env = await start({ port: Number(process.env.PG_PORT) || 55432 });
const port = Number(process.env.PORT) || 8890;
const server = createServer(async (q, s) => {
  const path = new URL(q.url, ORIGIN).pathname;
  if (path.startsWith('/api/')) {
    const chunks = []; for await (const c of q) chunks.push(c);
    const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) headers.set(k, String(v));
    const r = await env.app(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), { ip: '127.0.0.1' });
    s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer())); return;
  }
  const file = join(pub, normalize(path.endsWith('/') ? path + 'index.html' : path));
  try { const b = await readFile(file); s.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); s.end(b); }
  catch { s.writeHead(extname(path) || path.endsWith('/') ? 404 : 302, extname(path) || path.endsWith('/') ? {} : { location: path + '/' }); s.end('Not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { server.close(); await env.stop(); process.exit(0); });
