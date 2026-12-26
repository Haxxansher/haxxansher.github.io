import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, person, client, PASSWORD } from './setup.mjs';

let env, off;
before(async () => { env = await start({ port: 55000 + (process.pid % 400) }); off = await office(env.app); });
after(() => env.stop());

const use = (link, ip) => person(env.app, ip)('POST', '/api/set-password', { token: link.split('#')[1], password: PASSWORD });

test('the same number cannot be added twice, in local or +92 form', async () => {
  const first = await off('POST', '/api/office/clients', { name: 'First', phone: '0300 1234567' });
  assert.equal(first.status, 200);
  assert.equal(first.data.client.login, '+923001234567');
  for (const phone of ['03001234567', '+92 300 1234567', '923001234567', '00923001234567']) {
    const again = await off('POST', '/api/office/clients', { name: 'Again', phone });
    assert.deepEqual([again.status, again.data.error], [409, 'in_use'], phone);
  }
  assert.equal((await off('GET', '/api/office/clients')).data.clients.length, 1);
});
test('a client can sign in with either form of the number', async () => {
  await client(env.app, off, 'Either', '+923007654321');
  for (const [i, login] of ['03007654321', '+92 300 7654321'].entries()) {
    assert.equal((await person(env.app, `10.3.0.${i + 1}`)('POST', '/api/sign-in', { login, password: PASSWORD })).status, 200);
  }
});
test('disabling a client ends their sessions at once', async () => {
  const c = await client(env.app, off, 'Gone', '03002223344');
  assert.equal((await c.call('GET', '/api/me')).data.user.name, 'Gone');
  await off('PUT', `/api/office/clients/${c.id}`, { name: 'Gone', phone: '03002223344', disabled: true });
  assert.equal((await c.call('GET', '/api/me')).data.user, null);
  assert.equal((await person(env.app, '10.3.0.9')('POST', '/api/sign-in', { login: '03002223344', password: PASSWORD })).status, 401);
  assert.equal((await off('POST', `/api/office/clients/${c.id}/link`, {})).status, 404);
});
test('a new link cancels the old one, and a link works once', async () => {
  const { data } = await off('POST', '/api/office/clients', { name: 'Linked', phone: '03004445566' });
  const { data: again } = await off('POST', `/api/office/clients/${data.client.id}/link`, {});
  assert.notEqual(again.link, data.link);
  assert.deepEqual((await use(data.link, '10.3.1.1')).data, { error: 'link_expired' });
  assert.equal((await use(again.link, '10.3.1.2')).status, 200);
  assert.deepEqual((await use(again.link, '10.3.1.3')).data, { error: 'link_expired' });
});

test('a new number becomes the sign-in, unless somebody else has it', async () => {
  const a = await client(env.app, off, 'Number Change', '+923331110001');
  const b = await client(env.app, off, 'Number Keep', '+923331110002');
  const put = phone => off('PUT', `/api/office/clients/${a.id}`, { name: 'Number Change', phone, email: '', lang: 'en', disabled: false });
  assert.equal((await put('+923331110002')).status, 409);
  assert.equal((await put('0333 1110003')).data.client.login, '+923331110003');
  const p = person(env.app, '10.7.0.1');
  assert.equal((await p('POST', '/api/sign-in', { login: '03331110003', password: PASSWORD })).status, 200);
  assert.equal((await p('POST', '/api/sign-in', { login: '03331110001', password: PASSWORD })).status, 401);
  assert.ok(b.id);
});
test('a link sent to a wrong number ends when the number is corrected', async () => {
  const { data } = await off('POST', '/api/office/clients', { name: 'Wrong Number', phone: '+923331110010' });
  await off('PUT', `/api/office/clients/${data.client.id}`, { name: 'Wrong Number', phone: '+923331110011', email: '', lang: 'en', disabled: false });
  assert.equal((await use(data.link, '10.7.0.2')).data.error, 'link_expired');
});
