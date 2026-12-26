import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, client } from './setup.mjs';
import { remind } from '../src/remind.mjs';
import { lahoreDate } from '../src/slots.mjs';

let env, off, a, b;
const DAY = 86_400_000;
const NOW = Date.now();
const day = n => lahoreDate(NOW + n * DAY);
const MAIL = { RESEND_API_KEY: 'test-key', MAIL_FROM: 'office@example.com', URL: 'https://clients.example' };
const vars = k => MAIL[k];
const outbox = (ok = true) => {
  const sent = [];
  const send = async (url, init) => { sent.push({ url, ...init, body: JSON.parse(init.body) }); if (ok === 'throw') throw new Error('network'); return { ok, status: ok ? 200 : 500 }; };
  return { sent, send };
};
const hearing = async (clientId, n, extra = {}) => (await env.db.query(
  `INSERT INTO cases (client_id, title, court, office_note, next_hearing, status) VALUES ($1, $2, 'Secret Court', 'secret', $3, $4) RETURNING id`,
  [clientId, extra.title || 'Secret matter', day(n), extra.status || 'open'])).rows[0].id;
let refs = 0;
const booking = async (clientId, startsAt, status = 'confirmed') => (await env.db.query(
  `INSERT INTO bookings (reference, starts_at, minutes, status, mode, name, phone, timezone, matter, client_id)
   VALUES ($1, $2, 30, $3, 'online', 'X', '+923001111111', 'Asia/Karachi', 'other', $4) RETURNING id`, [`HR-R${++refs}`, new Date(startsAt), status, clientId])).rows[0].id;
const count = async () => (await env.db.query('SELECT count(*)::int n FROM reminders')).rows[0].n;

before(async () => {
  env = await start({ port: 56000 + (process.pid % 1000) });
  off = await office(env.app);
  a = await client(env.app, off, 'Client A', '03001111111');
  b = await client(env.app, off, 'Client B', '03002222222');
  await env.db.query(`UPDATE users SET email = 'a@example.com' WHERE id = $1`, [a.id]);
});
after(() => env.stop());
beforeEach(async () => { await env.db.query('DELETE FROM reminders; DELETE FROM cases; DELETE FROM bookings'); });

test('rows for 7, 1 and 0 days for hearings, 1 and 0 for confirmed bookings', async () => {
  for (const n of [-1, 0, 1, 2, 7, 8]) await hearing(a.id, n);
  await hearing(a.id, 1, { status: 'closed' });
  await booking(a.id, Date.parse(`${day(1)}T10:00:00+05:00`));
  await booking(a.id, Date.parse(`${day(7)}T10:00:00+05:00`));
  await booking(a.id, Date.parse(`${day(1)}T11:00:00+05:00`), 'accepted');
  const r = await remind(env.db, () => undefined, NOW, () => assert.fail('no mail without settings'));
  assert.equal(r.made, 4);
});
test('the Lahore date decides which day it is', async () => {
  await booking(a.id, Date.parse('2031-03-10T00:30:00+05:00')); // 9 March in UTC
  await remind(env.db, () => undefined, Date.parse('2031-03-08T20:00:00Z')); // 9 March in Lahore
  assert.deepEqual((await env.db.query('SELECT days_before FROM reminders')).rows, [{ days_before: 1 }]);
});
test('never twice: repeated and simultaneous runs, one email, no case facts', async () => {
  await hearing(a.id, 1);
  await hearing(b.id, 1); // no email address
  const box = outbox();
  await Promise.all([remind(env.db, vars, NOW, box.send), remind(env.db, vars, NOW, box.send), remind(env.db, vars, NOW, box.send)]);
  await remind(env.db, vars, NOW, box.send);
  assert.equal(await count(), 2);
  assert.equal(box.sent.length, 1);
  const [mail] = box.sent;
  assert.deepEqual([mail.url, mail.method, mail.headers.Authorization, mail.body.to], ['https://api.resend.com/emails', 'POST', 'Bearer test-key', ['a@example.com']]);
  assert.match(mail.body.text, /sign in/i);
  assert.match(mail.body.text, /https:\/\/clients\.example\/sign-in\//);
  assert.ok(!/secret|hearing/i.test(mail.body.subject + mail.body.text));
});
test('a failed send is released and sent by the next run, once', async () => {
  await hearing(a.id, 1);
  for (const how of [false, 'throw']) assert.equal((await remind(env.db, vars, NOW, outbox(how).send)).failed, 1);
  assert.equal((await env.db.query('SELECT emailed_at FROM reminders')).rows[0].emailed_at, null);
  const box = outbox();
  await remind(env.db, vars, NOW, box.send);
  await remind(env.db, vars, NOW, box.send);
  assert.equal(box.sent.length, 1);
});
test('Urdu client gets Urdu', async () => {
  await env.db.query(`UPDATE users SET lang = 'ur' WHERE id = $1`, [a.id]);
  await hearing(a.id, 0);
  const box = outbox();
  await remind(env.db, vars, NOW, box.send);
  assert.match(box.sent[0].body.subject, /یاد دہانی/);
  await env.db.query(`UPDATE users SET lang = 'en' WHERE id = $1`, [a.id]);
});
test('portal and office lists: own only, and only while the date still stands', async () => {
  const mine = await hearing(a.id, 1, { title: 'A title' });
  await hearing(b.id, 1, { title: 'B title' });
  await remind(env.db, () => undefined, NOW);
  const list = (await a.call('GET', '/api/reminders')).data.reminders;
  assert.deepEqual(list.map(r => [r.title, r.for_date, r.kind]), [['A title', day(1), 'hearing']]);
  assert.deepEqual(Object.keys(list[0]).sort(), ['for_date', 'id', 'kind', 'title']);
  assert.equal((await a.call('GET', '/api/office/reminders')).status, 403);
  assert.equal((await a.call('POST', `/api/office/reminders/${list[0].id}/whatsapp`, {})).status, 403);
  const all = (await off('GET', '/api/office/reminders')).data.reminders;
  assert.equal(all.length, 2);
  const row = all.find(r => r.client_name === 'Client A');
  assert.deepEqual([row.days_before, row.phone, row.lang, row.whatsapp_at], [1, '+923001111111', 'en', null]);
  assert.equal((await off('POST', `/api/office/reminders/${row.id}/whatsapp`, {})).status, 200);
  assert.ok((await off('GET', '/api/office/reminders')).data.reminders.find(r => r.id === row.id).whatsapp_at);
  assert.equal((await off('POST', '/api/office/reminders/999999/whatsapp', {})).status, 404);
  await env.db.query('UPDATE cases SET next_hearing = $2 WHERE id = $1', [mine, day(20)]);
  assert.deepEqual((await a.call('GET', '/api/reminders')).data.reminders, []);
});
