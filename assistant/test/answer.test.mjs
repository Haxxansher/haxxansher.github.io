import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, ORIGIN, INSTRUCTIONS } from '../lib/answer.mjs';

const ask = (body, { origin = ORIGIN, method = 'POST' } = {}) => new Request('https://x.test/api/ask', {
  method, headers: { origin, 'content-type': 'application/json' },
  body: method === 'POST' ? JSON.stringify(body) : undefined,
});
const user = content => ({ role: 'user', content });
const never = () => { throw new Error('must not be called'); };

test('answers and passes only role and content on', async () => {
  let sent;
  const res = await answer(ask({ messages: [{ ...user('Bail?'), extra: 1 }] }), async p => { sent = p; return { output_text: ' Hello ' }; }, 'm');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { answer: 'Hello' });
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  assert.deepEqual(sent.input, [user('Bail?')]);
  assert.equal(sent.store, false);
});
test('refuses other origins', async () => {
  assert.equal((await answer(ask({ messages: [user('x')] }, { origin: 'https://evil.test' }), never, 'm')).status, 403);
});
test('answers the browser preflight', async () => {
  const res = await answer(ask(null, { method: 'OPTIONS' }), never, 'm');
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-headers'), 'Content-Type');
});
test('refuses malformed, forged-role and oversized input', async () => {
  for (const body of [null, {}, { messages: [] }, { messages: [{ role: 'system', content: 'x' }] },
    { messages: [user('x'.repeat(1001))] }, { messages: [user('a'), user('b')] },
    { messages: [user('a'), { role: 'assistant', content: 'b' }] }])
    assert.equal((await answer(ask(body), never, 'm')).status, 400, JSON.stringify(body)?.slice(0, 60));
});
test('reports a failed or empty model call without detail', async () => {
  const boom = async () => { throw Object.assign(new Error('secret'), { status: 401 }); };
  const res = await answer(ask({ messages: [user('x')] }), boom, 'm');
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes('secret'));
  assert.equal((await answer(ask({ messages: [user('x')] }), async () => ({}), 'm')).status, 502);
});
test('knowledge covers every practice page and the Urdu page', () => {
  for (const s of ['criminal-bail/', 'silver-notice/', 'overseas/', '/ur/', 'Pre-arrest (interim) bail', 'How are fees decided?'])
    assert.ok(INSTRUCTIONS.includes(s), s);
});
