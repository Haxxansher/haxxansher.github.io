import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { start, person, office, client, PASSWORD } from './setup.mjs';
import { slots, isOpen, lahoreDate } from '../src/slots.mjs';
import { sameName } from '../src/routes/bookings.mjs';

const base = { weekly: {}, slot_minutes: 30, notice_hours: 0, days_ahead: 1, closed_dates: [] };
const NOW = Date.parse('2027-01-04T06:00:00+05:00'); // a Monday in Lahore
const at = (t, zone) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));

test('slots: Lahore hours, and what New York and London see', () => {
  const [first, second, ...rest] = slots({ ...base, weekly: { 1: [['09:00', '10:00']] } }, [], NOW);
  assert.deepEqual([first, second, rest.length], ['2027-01-04T09:00:00+05:00', '2027-01-04T09:30:00+05:00', 0]);
  assert.equal(at(first, 'America/New_York'), 'Sun 23:00'); // the day before
  assert.equal(at(first, 'Europe/London'), 'Mon 04:00');
  const summer = slots({ ...base, weekly: { 1: [['16:00', '16:30']] } }, [], Date.parse('2027-07-05T00:00:00Z'))[0];
  assert.equal(at(summer, 'Europe/London'), 'Mon 12:00');
  assert.equal(at(summer, 'America/New_York'), 'Mon 07:00');
});
test('slots: the day is the Lahore day, not the UTC day', () => {
  const now = Date.parse('2027-01-03T20:00:00Z'); // already Monday 01:00 in Lahore
  assert.equal(lahoreDate(now), '2027-01-04');
  const times = slots({ ...base, days_ahead: 1, weekly: { 7: [['09:00', '09:30']], 1: [['00:00', '00:30'], ['23:30', '24:00']] } }, [], now);
  assert.deepEqual(times, ['2027-01-04T23:30:00+05:00']); // Sunday is over, 00:00 has passed
});
test('slots: notice period, closed dates, last day, whole slots only', () => {
  const weekly = Object.fromEntries([1, 2, 3].map(d => [d, [['09:00', '10:15']]]));
  assert.equal(slots({ ...base, weekly, days_ahead: 2 }, [], NOW).length, 6); // 10:00 to 10:30 would not fit
  assert.equal(slots({ ...base, weekly, days_ahead: 2, notice_hours: 24 }, [], NOW)[0], '2027-01-05T09:00:00+05:00');
  assert.equal(slots({ ...base, weekly, days_ahead: 2, notice_hours: 3 }, [], NOW)[0], '2027-01-04T09:00:00+05:00'); // exactly on the notice
  assert.equal(slots({ ...base, weekly, days_ahead: 2, notice_hours: 4 }, [], NOW)[0], '2027-01-05T09:00:00+05:00');
  assert.ok(slots({ ...base, weekly, days_ahead: 2, closed_dates: ['2027-01-05'] }, [], NOW).every(t => !t.startsWith('2027-01-05')));
  assert.equal(slots({ ...base, weekly, days_ahead: 1 }, [], NOW).at(-1), '2027-01-05T09:30:00+05:00');
  assert.equal(isOpen(base), false);
});
test('slots: a taken time and anything overlapping it is left out', () => {
  const s = { ...base, weekly: { 1: [['09:00', '11:00']] } };
  const times = slots(s, [{ starts_at: new Date('2027-01-04T09:15:00+05:00'), minutes: 30 }], NOW);
  assert.deepEqual(times.map(t => t.slice(11, 16)), ['10:00', '10:30']);
});
test('names are matched without regard to case or spacing', () => {
  assert.ok(sameName('  Ali   RAZA ', 'ali raza'));
  assert.ok(sameName('Ali Raza', 'Muhammad Ali Raza'));
  assert.ok(!sameName('Ali', 'Ali Raza'));
  assert.ok(!sameName('', ''));
});

let env, off, ip = 0, num = 0;
const WEEK = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(d => [d, [['09:00', '18:00']]]));
const visitor = () => person(env.app, `10.3.${++ip >> 8}.${ip & 255}`);
const phone = () => '0300' + String(++num).padStart(7, '0');
const free = async () => (await visitor()('GET', '/api/slots')).data.times;
const request = async (extra = {}) => ({
  starts_at: (await free())[0], mode: 'online', name: 'Sana Malik', phone: phone(), email: '', place: 'Leeds, UK',
  timezone: 'Europe/London', lang: 'en', matter: 'property', other_party: 'Bilal Ahmed', summary: 'A plot.', ...extra,
});
async function booked(extra) {
  const data = await request(extra);
  const r = await visitor()('POST', '/api/bookings', data);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const all = (await off('GET', '/api/office/bookings')).data.bookings;
  return all.find(b => b.reference === r.data.reference);
}
const accept = (id, fee = 5000) => off('POST', `/api/office/bookings/${id}/accept`, { fee, office_note: 'private note' });

before(async () => { env = await start({ port: 54000 + (process.pid % 1000) }); off = await office(env.app); });
after(() => env.stop());
beforeEach(async () => { await env.db.query('DELETE FROM rate_limits'); });

test('booking is closed until hours are set', async () => {
  const r = await visitor()('GET', '/api/slots');
  assert.deepEqual([r.data.open, r.data.times], [false, []]);
  const sent = await visitor()('POST', '/api/bookings', await request({ starts_at: '2099-01-01T10:00:00+05:00' }));
  assert.deepEqual([sent.status, sent.data.error], [409, 'slot_taken']);
});
test('settings: defaults, validation, and who may change them', async () => {
  const d = (await off('GET', '/api/office/settings')).data.settings;
  assert.deepEqual(d, { weekly: {}, slot_minutes: 30, notice_hours: 24, days_ahead: 30, closed_dates: [], payment_en: '', payment_ur: '' });
  for (const bad of [
    { weekly: { 1: [['10:00', '12:00'], ['11:00', '13:00']] } }, { weekly: { 8: [] } }, { weekly: { 1: [['12:00', '10:00']] } },
    { slot_minutes: 10 }, { slot_minutes: 121 }, { notice_hours: 169 }, { days_ahead: 0 }, { closed_dates: ['2027-02-30'] }, { payment_en: 'x'.repeat(1001) },
  ]) assert.equal((await off('PUT', '/api/office/settings', { settings: bad })).status, 400, JSON.stringify(bad));
  const ok = await off('PUT', '/api/office/settings', { settings: { weekly: WEEK, payment_en: 'Pay by bank transfer.' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.settings.slot_minutes, 30);
  const c = await client(env.app, off, 'Settings Client', '03219999991');
  assert.equal((await c.call('GET', '/api/office/settings')).status, 403);
  assert.equal((await c.call('PUT', '/api/office/settings', { settings: {} })).status, 403);
  assert.equal((await c.call('GET', '/api/payment-details')).data.payment_en, 'Pay by bank transfer.');
  assert.equal((await visitor()('GET', '/api/payment-details')).status, 401);
});
test('a request is saved and its time is no longer offered', async () => {
  const b = await booked();
  assert.match(b.reference, /^HR-[A-Z2-9]{6}$/);
  assert.equal(b.status, 'requested');
  assert.match(b.phone, /^\+92/);
  assert.ok(!(await free()).some(t => Date.parse(t) === Date.parse(b.starts_at)));
});
test('bad details are refused', async () => {
  for (const bad of [{ mode: 'x' }, { matter: 'x' }, { timezone: 'Mars/Base' }, { timezone: '+05:00' }, { name: ' ' }, { phone: '123' }, { email: 'no' }, { lang: 'fr' }]) {
    await env.db.query('DELETE FROM rate_limits');
    assert.equal((await visitor()('POST', '/api/bookings', await request(bad))).status, 400, JSON.stringify(bad));
  }
  const offGrid = (await free())[0].replace(/T(\d\d):\d\d/, 'T$1:07');
  assert.equal((await visitor()('POST', '/api/bookings', await request({ starts_at: offGrid }))).status, 409);
});
test('two requests at the same moment for one time: only one gets it', async () => {
  const starts_at = (await free())[0];
  const a = await request({ starts_at }), b = await request({ starts_at });
  const out = await Promise.all([visitor()('POST', '/api/bookings', a), visitor()('POST', '/api/bookings', b)]);
  assert.deepEqual(out.map(r => r.status).sort(), [201, 409]);
  assert.equal(out.find(r => r.status === 409).data.error, 'slot_taken');
  assert.equal((await env.db.query('SELECT 1 FROM bookings WHERE starts_at = $1', [starts_at])).rowCount, 1);
});
test('limits: three open requests for a phone, five tries an hour for an address', async () => {
  const same = phone(), p = visitor();
  for (let i = 0; i < 3; i++) await booked({ phone: same });
  const fourth = await p('POST', '/api/bookings', await request({ phone: same }));
  assert.deepEqual([fourth.status, fourth.data.error], [429, 'too_many']);
  const q = visitor();
  for (let i = 0; i < 5; i++) assert.equal((await q('POST', '/api/bookings', await request())).status, 201);
  assert.equal((await q('POST', '/api/bookings', await request())).status, 429);
});
test('parallel requests from one phone cannot pass the limit', async () => {
  const same = phone(), times = await free();
  const all = await Promise.all(times.slice(0, 5).map(async starts_at => visitor()('POST', '/api/bookings', await request({ phone: same, starts_at }))));
  assert.equal(all.filter(r => r.status === 201).length, 3);
});
test('conflict hints from clients, leads and other bookings', async () => {
  await client(env.app, off, 'Kamran  Akhtar', '03219999992');
  await env.db.query(`INSERT INTO leads (id, name) VALUES ('L1', 'kamran akhtar')`);
  await booked({ name: 'Nadia Iqbal', other_party: 'Zafar Ali' });
  const b = await booked({ name: 'Zafar Ali', other_party: 'KAMRAN AKHTAR' });
  assert.deepEqual(b.conflicts.map(c => c.kind).sort(), ['booking', 'client', 'lead']);
});
test('accepting adds the client once, even when pressed twice at once', async () => {
  const b = await booked({ name: 'Twice Person' });
  const [one, two] = await Promise.all([accept(b.id), accept(b.id)]);
  assert.deepEqual([one.status, two.status], [200, 200]);
  assert.equal(one.data.client.id, two.data.client.id);
  assert.equal((await env.db.query('SELECT 1 FROM users WHERE phone = $1', [b.phone])).rowCount, 1);
  assert.equal((await env.db.query('SELECT 1 FROM payments WHERE booking_id = $1', [b.id])).rowCount, 1);
  assert.equal((await env.db.query('SELECT 1 FROM links WHERE user_id = $1 AND used_at IS NULL', [one.data.client.id])).rowCount, 1);
  const again = await accept(b.id, 9999);
  assert.equal(again.data.booking.fee, 5000);
  assert.equal(again.data.booking.status, 'accepted');
  assert.ok(again.data.link);
});
test('fee 0 confirms at once; a client with a password gets no link; a disabled client is refused', async () => {
  const c = await client(env.app, off, 'Known Client', '03219999993');
  const r = await accept((await booked({ phone: '03219999993' })).id, 0);
  assert.deepEqual([r.data.booking.status, r.data.booking.payment_id, r.data.link, r.data.client.id], ['confirmed', null, null, c.id]);
  await off('PUT', `/api/office/clients/${c.id}`, { name: 'Known Client', phone: '03219999993', disabled: true });
  const next = await booked({ phone: '03219999993' });
  const refused = await accept(next.id);
  assert.deepEqual([refused.status, refused.data.error], [409, 'client_disabled']);
  assert.equal((await env.db.query('SELECT status FROM bookings WHERE id = $1', [next.id])).rows[0].status, 'requested');
});
test('somebody else\'s email never joins their account: the office is told instead', async () => {
  const made = await off('POST', '/api/office/clients', { name: 'Mail Person', email: 'mail@example.com' });
  const b = await booked({ email: 'mail@example.com' });
  const seen = (await off('GET', '/api/office/bookings')).data.bookings.find(x => x.id === b.id);
  assert.deepEqual(seen.conflicts, [{ kind: 'email', name: 'Mail Person' }]);
  const r = await accept(b.id);
  assert.notEqual(r.data.client.id, made.data.client.id);
  assert.equal(r.data.client.email, ''); // not saved: reminders would go to an unchecked address
});
test('one connection cannot fill the calendar, and waiting requests are capped', async () => {
  const { network } = await import('../src/auth.mjs');
  assert.equal(network('2001:db8:1:2:3:4:5:6'), network('2001:db8:1:2::9'));
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'));
  assert.equal(network('203.0.113.7'), '203.0.113.7');
  await env.db.query(`INSERT INTO bookings (reference, starts_at, minutes, mode, name, phone, timezone, matter)
    SELECT 'CAP' || n, now() + interval '300 days' + n * interval '1 hour', 30, 'online', 'Cap', '+923000000000', 'Asia/Karachi', 'other' FROM generate_series(1, 60) n`);
  const r = await person(env.app, '2001:db8:9::1')('POST', '/api/bookings', await request());
  assert.deepEqual([r.status, r.data.error], [429, 'too_many']);
  await env.db.query(`DELETE FROM bookings WHERE name = 'Cap'`);
});
test('a client sees only their own bookings, never the office note', async () => {
  const a = await client(env.app, off, 'Client A', '03219999995'), b = await client(env.app, off, 'Client B', '03219999996');
  const booking = await booked({ phone: '03219999995' });
  await accept(booking.id);
  const mine = (await a.call('GET', '/api/bookings')).data.bookings;
  assert.deepEqual(mine.map(x => x.id), [booking.id]);
  assert.equal(mine[0].payment_status, 'due');
  assert.ok(!JSON.stringify(mine).includes('private note'));
  assert.ok(!('office_note' in mine[0]) && !('conflicts' in mine[0]) && !('other_party' in mine[0]));
  assert.deepEqual((await b.call('GET', '/api/bookings')).data.bookings, []);
  assert.equal((await b.call('GET', '/api/office/bookings')).status, 403);
  assert.equal((await b.call('PUT', `/api/office/bookings/${booking.id}`, { status: 'cancelled' })).status, 403);
  assert.equal((await b.call('POST', `/api/office/bookings/${booking.id}/accept`, { fee: 0 })).status, 403);
});
test('moving and cancelling', async () => {
  const one = await booked(), two = await booked();
  const clash = await off('PUT', `/api/office/bookings/${two.id}`, { starts_at: one.starts_at });
  assert.deepEqual([clash.status, clash.data.error], [409, 'slot_taken']);
  assert.equal((await off('PUT', `/api/office/bookings/${two.id}`, { starts_at: '2020-01-01T10:00:00+05:00' })).status, 400);
  const moved = await off('PUT', `/api/office/bookings/${two.id}`, { starts_at: '2099-01-01T03:15:00+05:00' });
  assert.equal(moved.status, 200);
  assert.equal(Date.parse(moved.data.booking.starts_at), Date.parse('2099-01-01T03:15:00+05:00'));
  await accept(one.id);
  const gone = await off('PUT', `/api/office/bookings/${one.id}`, { status: 'cancelled', office_note: 'x' });
  assert.deepEqual([gone.data.booking.status, gone.data.booking.payment_status], ['cancelled', 'cancelled']);
  assert.ok((await free()).some(t => Date.parse(t) === Date.parse(one.starts_at)));
  assert.equal((await accept(one.id)).status, 409);
  assert.equal((await off('PUT', `/api/office/bookings/${one.id}`, { status: 'done' })).status, 409);
  assert.equal((await off('PUT', '/api/office/bookings/nonsense', {})).status, 404);
});
