import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, person, office, PASSWORD, ORIGIN } from './setup.mjs';
import { routes, OPEN } from '../src/app.mjs';

let env, off;
before(async () => { env = await start(); off = await office(env.app); });
after(() => env.stop());

test('setup works once only', async () => {
  assert.equal((await off('GET', '/api/me')).data.user.role, 'office');
  const r = await person(env.app)('POST', '/api/setup', { code: 'test-setup-code-0001', name: 'X', login: 'x@example.com', password: PASSWORD });
  assert.deepEqual([r.status, r.data.error], [403, 'setup_closed']);
});
test('a wrong or unset setup code is refused', async () => {
  const keep = env.vars.OFFICE_SETUP_CODE; env.vars.OFFICE_SETUP_CODE = undefined;
  assert.equal((await person(env.app, '10.2.0.1')('POST', '/api/setup', { code: 'undefined', name: 'X', login: 'x@example.com', password: PASSWORD })).status, 403);
  env.vars.OFFICE_SETUP_CODE = keep;
});
test('sign in, sign out, and the cookie is protected', async () => {
  const p = person(env.app, '10.2.0.2');
  const r = await p('POST', '/api/sign-in', { login: ' Office@Example.com ', password: PASSWORD });
  assert.equal(r.status, 200);
  assert.match(r.res.headers.get('set-cookie'), /^__Host-session=.+HttpOnly; Secure; SameSite=Lax/);
  assert.ok(!JSON.stringify(r.data).includes('hash'));
  await p('POST', '/api/sign-out', {});
  assert.equal((await p('GET', '/api/me')).data.user, null);
});
test('the database holds no usable password or session', async () => {
  const { rows } = await env.db.query('SELECT password_hash FROM users');
  assert.ok(!rows[0].password_hash.includes(PASSWORD));
  const p = person(env.app, '10.2.0.3');
  const r = await p('POST', '/api/sign-in', { login: 'office@example.com', password: PASSWORD });
  const token = r.res.headers.get('set-cookie').split(/[=;]/)[1];
  assert.equal((await env.db.query('SELECT 1 FROM sessions WHERE token_hash = $1', [token])).rowCount, 0);
});
test('guessing is cut off, and the answer is the same for an unknown account', async () => {
  const p = person(env.app, '10.2.0.4');
  for (let i = 0; i < 8; i++) assert.deepEqual((await p('POST', '/api/sign-in', { login: 'nobody@example.com', password: 'x' })).data, { error: 'wrong' });
  assert.equal((await p('POST', '/api/sign-in', { login: 'nobody@example.com', password: 'x' })).status, 429);
});
test('another website cannot send requests', async () => {
  assert.equal((await off('POST', '/api/sign-out', {}, { origin: 'https://evil.example' })).status, 403);
  const r = await env.app(new Request(ORIGIN + '/api/sign-out', { method: 'POST' }), {});
  assert.equal(r.status, 403);
});
test('every route outside the open list needs a signed-in user', async () => {
  const p = person(env.app, '10.2.0.5');
  for (const r of routes) {
    if (OPEN.has(`${r.method} ${r.path}`)) continue;
    const path = r.path.replace(/:\w+/g, '00000000-0000-4000-8000-000000000000');
    assert.equal((await p(r.method, path, r.method === 'GET' ? undefined : {})).status, 401, `${r.method} ${r.path}`);
  }
});
