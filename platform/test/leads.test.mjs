import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, office, client } from './setup.mjs';
import { routes } from '../src/app.mjs';

let env, off;
before(async () => { env = await start({ port: 54100 + (process.pid % 800) }); off = await office(env.app); });
after(() => env.stop());

const STATUS = ['new', 'booked', 'done', 'active', 'won', 'lost', 'not'];
const PLATFORM = ['Facebook', 'TikTok', 'Snapchat', 'WhatsApp', 'Referral', 'Walk-in', 'Other'];
const ISSUE = ['Criminal / FIR', 'Property / Land', 'Civil Litigation', 'Family', 'Corporate', 'Other'];
const day = i => `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`;

// Invented data in the shape Register saves, including the gaps it can leave.
const backup = Array.from({ length: 60 }, (_, i) => ({
  id: i === 0 ? 'Lmf3k2a1x9q' : `L${i.toString(36)}_test-${i}`,
  name: i % 7 === 0 ? `آزمائشی شخص ${i}` : `Test Person ${i}`,
  phone: i % 5 === 0 ? '' : `0300 00000${String(i).padStart(2, '0')}`,
  platform: PLATFORM[i % 7],
  issue: ISSUE[i % 6],
  status: STATUS[i % 7],
  dateContacted: i % 11 === 0 ? '' : day(i),
  followup: i % 3 === 0 ? '' : day(i + 4),
  nextAction: i % 4 === 0 ? '' : i === 1 ? '  typed inline, not trimmed ' : `Call back about "file, ${i}"`,
  notes: Array.from({ length: i % 4 }, (_, n) => ({ ts: `0${n + 1} Sept, 14:2${n}`, text: n === 1 ? 'دوسرا نوٹ\nnext line' : `Note ${n} =2+2` })),
}));
const all = async () => (await off('GET', '/api/office/leads')).data.leads;

test('a Register backup imports completely and exports as it was', async () => {
  const r = await off('POST', '/api/office/leads/import', { leads: backup });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { added: 60, updated: 0, notes: backup.reduce((n, l) => n + l.notes.length, 0) });
  const got = await all();
  assert.deepEqual(got, backup);
  assert.equal(JSON.stringify(got, null, 2), JSON.stringify(backup, null, 2));
});
test('importing the same file again changes nothing', async () => {
  assert.deepEqual((await off('POST', '/api/office/leads/import', { leads: backup })).data, { added: 0, updated: 0, notes: 0 });
  assert.deepEqual(await all(), backup);
});
test('one bad row changes nothing at all', async () => {
  const bad = [
    { id: 'has space' }, { id: 'x'.repeat(41) }, { status: 'open' }, { followup: '2026-02-30' }, { dateContacted: '0000-01-01' },
    { notes: [{ ts: 'x', text: 'y'.repeat(5001) }] }, { notes: 'none' }, { name: 5 }, { name: 'nul\0' }, { id: backup[0].id },
  ];
  for (const change of bad) {
    const rows = [{ ...backup[0], name: 'Changed' }, { id: 'Lnew1', name: 'New' }, { id: 'Lnew2', name: 'Bad', ...change }];
    const r = await off('POST', '/api/office/leads/import', { leads: rows });
    assert.deepEqual([r.status, r.data], [400, { error: 'invalid_lead', row: 3 }], JSON.stringify(change));
  }
  assert.deepEqual(await all(), backup);
});
test('missing fields are accepted, identical notes merge and the result says so', async () => {
  const note = { ts: '01 Dec, 10:00', text: 'same' };
  const r = await off('POST', '/api/office/leads/import', { leads: [{ id: 'Lbare' }, { id: 'Ltwin', name: 'Twin', notes: [note, note] }] });
  assert.deepEqual(r.data, { added: 2, updated: 0, notes: 1, merged: 1 });
  const bare = (await all()).find(l => l.id === 'Lbare');
  assert.deepEqual(bare, { id: 'Lbare', name: '', phone: '', platform: '', issue: '', status: 'new', dateContacted: '', followup: '', nextAction: '', notes: [] });
});
test('a newer file updates fields and adds notes without removing any', async () => {
  const l = backup[3];
  const r = await off('POST', '/api/office/leads/import', { leads: [{ ...l, status: 'won', notes: [{ ts: '09 Dec, 09:00', text: 'later' }] }] });
  assert.deepEqual(r.data, { added: 0, updated: 1, notes: 1 });
  const got = (await all()).find(x => x.id === l.id);
  assert.equal(got.status, 'won');
  assert.equal(got.notes.length, l.notes.length + 1);
});
test('add, change, note and delete', async () => {
  assert.equal((await off('POST', '/api/office/leads', { name: ' ' })).status, 400);
  const { data: { lead } } = await off('POST', '/api/office/leads', { name: 'Fresh', platform: 'Referral' });
  assert.match(lead.id, /^[A-Za-z0-9_-]{1,40}$/);
  const changed = (await off('PUT', `/api/office/leads/${lead.id}`, { followup: '2027-01-05' })).data.lead;
  assert.deepEqual([changed.name, changed.platform, changed.followup], ['Fresh', 'Referral', '2027-01-05']);
  assert.equal((await off('PUT', `/api/office/leads/${lead.id}`, { followup: '' })).data.lead.followup, '');
  const noted = (await off('POST', `/api/office/leads/${lead.id}/notes`, { text: 'Called' })).data.lead;
  assert.match(noted.notes[0].ts, /^\d{2} \w{3,4}, \d{2}:\d{2}$/);
  assert.equal((await off('DELETE', `/api/office/leads/${lead.id}`)).status, 200);
  assert.equal((await off('DELETE', `/api/office/leads/${lead.id}`)).status, 404);
  assert.equal((await env.db.query('SELECT 1 FROM lead_notes WHERE lead_id = $1', [lead.id])).rowCount, 0);
});
test('a client gets 403 on every office route', async () => {
  const c = await client(env.app, off, 'Test Client', '03001112233');
  assert.equal((await c.call('GET', '/api/me')).data.user.role, 'client');
  const mine = routes.filter(r => r.path.startsWith('/api/office/'));
  assert.ok(mine.some(r => r.path === '/api/office/leads'));
  for (const r of mine) {
    const path = r.path.replace(/:\w+/g, '00000000-0000-4000-8000-000000000000');
    const res = await c.call(r.method, path, r.method === 'GET' ? undefined : {});
    assert.equal(res.status, 403, `${r.method} ${r.path}`);
  }
});
