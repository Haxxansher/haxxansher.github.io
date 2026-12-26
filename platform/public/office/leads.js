// Everything the Register app did, plus import, export and "Make client".
import { api, confirmBox, el, formatDate, t } from '/assets/app.js';
import { act, app, button, empty, formModal, heading, lahoreDate, ltr, modal, plain, s, showError, tag, waLink } from './common.js';
import { addClientForm } from './clients.js';

const STATUS = ['new', 'booked', 'done', 'active', 'won', 'lost', 'not'];
const PLATFORMS = ['Facebook', 'TikTok', 'Snapchat', 'WhatsApp', 'Referral', 'Walk-in', 'Other'];
const ISSUES = ['Criminal / FIR', 'Property / Land', 'Civil Litigation', 'Family', 'Corporate', 'Other'];
const CLOSED = ['won', 'lost', 'not'];
// Register's own words, used in the CSV file whatever the language of the page.
const CSV_STATUS = { new: 'New Inquiry', booked: 'Consultation Booked', done: 'Consultation Done', active: 'Active Client', won: 'Closed — Won', lost: 'Closed — Lost', not: 'Not Interested' };

const w = t({
  en: {
    title: 'Leads', add: 'New lead', edit: 'Edit lead', total: 'Total leads', open: 'Open / in progress', overdue_n: 'Follow-ups overdue', won: 'Closed, won',
    find: 'Search name, phone or notes', all_status: 'All statuses', all_platform: 'All platforms', sort: 'Sort: {by}',
    by_followup: 'follow-up', by_recent: 'recent', by_name: 'name',
    s_new: 'New inquiry', s_booked: 'Consultation booked', s_done: 'Consultation done', s_active: 'Active client', s_won: 'Closed, won', s_lost: 'Closed, lost', s_not: 'Not interested',
    'Criminal / FIR': 'Criminal / FIR', 'Property / Land': 'Property / Land', 'Civil Litigation': 'Civil litigation', Family: 'Family', Corporate: 'Corporate', Other: 'Other',
    Facebook: 'Facebook', TikTok: 'TikTok', Snapchat: 'Snapchat', WhatsApp: 'WhatsApp', Referral: 'Referral', 'Walk-in': 'Walk-in',
    overdue: 'Overdue {n} days: {date}', overdue_one: 'Overdue 1 day: {date}', due_today: 'Follow up today', upcoming: 'Follow up {date}', no_name: '(no name)',
    platform: 'Platform', issue: 'Issue', status: 'Status', contacted: 'Date contacted', followup: 'Next follow-up', action: 'Next action',
    first_note: 'Note', notes: 'Notes log', no_notes: 'No notes yet.', new_note: 'Add a note…', make: 'Make client',
    ask_delete: 'Delete {name} and all their notes permanently?', none: 'No leads match. Add a lead or import your Register backup.',
    files: 'Backup and export', import: 'Import a Register backup (.json)', json: 'Export JSON', csv: 'Export CSV',
    ask_import: 'Import {n} leads from this file? A lead that is already here takes the details in the file. No note is removed.',
    bad_file: 'Could not read this file. Choose a Register backup .json file.',
    bad_row: 'Nothing was imported. Entry number {row} in the file could not be read.',
    imported: 'Import finished.', added: 'Leads added: {n}', updated: 'Leads updated: {n}', added_notes: 'Notes added: {n}', merged: 'Identical notes merged: {n}',
  },
  ur: {
    title: 'لیڈز', add: 'نئی لیڈ', edit: 'لیڈ میں ترمیم', total: 'کل لیڈز', open: 'جاری', overdue_n: 'تاخیر شدہ رابطے', won: 'کامیاب',
    find: 'نام، فون یا نوٹ سے تلاش', all_status: 'تمام مراحل', all_platform: 'تمام ذرائع', sort: 'ترتیب: {by}',
    by_followup: 'رابطے کی تاریخ', by_recent: 'تازہ ترین', by_name: 'نام',
    s_new: 'نیا استفسار', s_booked: 'مشاورت طے', s_done: 'مشاورت ہو گئی', s_active: 'فعال مؤکل', s_won: 'بند، کامیاب', s_lost: 'بند، ناکام', s_not: 'دلچسپی نہیں',
    'Criminal / FIR': 'فوجداری / ایف آئی آر', 'Property / Land': 'جائیداد / زمین', 'Civil Litigation': 'دیوانی مقدمہ', Family: 'خاندانی', Corporate: 'کارپوریٹ', Other: 'دیگر',
    Facebook: 'فیس بک', TikTok: 'ٹک ٹاک', Snapchat: 'سنیپ چیٹ', WhatsApp: 'واٹس ایپ', Referral: 'حوالہ', 'Walk-in': 'دفتر آمد',
    overdue: '{n} دن تاخیر: {date}', overdue_one: '1 دن تاخیر: {date}', due_today: 'آج رابطہ کرنا ہے', upcoming: 'رابطہ {date}', no_name: '(بے نام)',
    platform: 'ذریعہ', issue: 'مسئلہ', status: 'مرحلہ', contacted: 'پہلے رابطے کی تاریخ', followup: 'اگلا رابطہ', action: 'اگلا قدم',
    first_note: 'نوٹ', notes: 'نوٹس', no_notes: 'ابھی کوئی نوٹ نہیں۔', new_note: 'نوٹ لکھیں…', make: 'مؤکل بنائیں',
    ask_delete: '{name} اور ان کے تمام نوٹ ہمیشہ کے لیے حذف کریں؟', none: 'کوئی لیڈ نہیں ملی۔ نئی لیڈ شامل کریں یا Register بیک اپ امپورٹ کریں۔',
    files: 'بیک اپ اور ایکسپورٹ', import: 'Register بیک اپ امپورٹ کریں (\u2066.json\u2069)', json: 'JSON ایکسپورٹ', csv: 'CSV ایکسپورٹ',
    ask_import: 'اس فائل سے {n} لیڈز امپورٹ کریں؟ جو لیڈ پہلے سے موجود ہے اس کی تفصیل فائل والی ہو جائے گی۔ کوئی نوٹ نہیں ہٹے گا۔',
    bad_file: 'فائل پڑھی نہیں جا سکی۔ Register کی \u2066.json\u2069 بیک اپ فائل چنیں۔',
    bad_row: 'کچھ بھی امپورٹ نہیں ہوا۔ فائل کا اندراج نمبر {row} پڑھا نہیں جا سکا۔',
    imported: 'امپورٹ مکمل ہو گیا۔', added: 'نئی لیڈز: {n}', updated: 'تبدیل شدہ لیڈز: {n}', added_notes: 'نئے نوٹ: {n}', merged: 'ایک جیسے نوٹ ضم ہوئے: {n}',
  },
});
const known = (list, v) => (list.includes(v) ? w(v) : v);
const choices = (list, v) => [...list.map(x => [x, w(x)]), ...(v && !list.includes(v) ? [[v, v]] : [])];
const statusChoices = () => STATUS.map(k => [k, w(`s_${k}`)]);

// Kept while the dashboard is open, so a reload of the list does not lose the place.
const view = { q: '', status: '', platform: '', sort: 'followup', open: null, asked: null };

const days = date => (date ? Math.round((Date.parse(date) - Date.parse(lahoreDate())) / 86400000) : null);
const followTag = l => {
  const d = days(l.followup);
  if (d == null) return null;
  if (d < 0) return tag(w(d === -1 ? 'overdue_one' : 'overdue', { n: -d, date: formatDate(l.followup) }), CLOSED.includes(l.status) ? '' : 'bad');
  return d === 0 ? tag(w('due_today'), 'warn') : tag(w('upcoming', { date: formatDate(l.followup) }), 'info');
};
const SORTS = {
  followup: (a, b) => (days(a.followup) ?? 9999) - (days(b.followup) ?? 9999),
  recent: (a, b) => (b.dateContacted || '').localeCompare(a.dateContacted || ''),
  name: (a, b) => a.name.localeCompare(b.name),
};
const put = (id, data) => api('PUT', `/office/leads/${id}`, data);

function leadForm(l) {
  const fields = [
    { name: 'name', label: s('name'), required: true, maxlength: 500 },
    { name: 'phone', label: s('phone'), type: 'tel', maxlength: 100 },
    { name: 'platform', label: w('platform'), type: 'select', options: choices(PLATFORMS, l?.platform) },
    { name: 'issue', label: w('issue'), type: 'select', options: choices(ISSUES, l?.issue) },
    { name: 'status', label: w('status'), type: 'select', required: true, options: statusChoices() },
    { name: 'dateContacted', label: w('contacted'), type: 'date' },
    { name: 'followup', label: w('followup'), type: 'date' },
    { name: 'nextAction', label: w('action'), maxlength: 2000 },
    { name: 'note', label: w('first_note'), type: 'textarea', maxlength: 5000, rows: 3 },
  ];
  const values = l || { platform: 'Facebook', issue: 'Criminal / FIR', status: 'new', dateContacted: lahoreDate() };
  let saved = l?.id;
  formModal(l ? w('edit') : w('add'), { fields, values, submit: s('save') }, async ({ note, ...data }) => {
    // If only the note fails, saving again must not add the lead twice.
    if (saved) await put(saved, data);
    else saved = (await api('POST', '/office/leads', data)).lead.id;
    if (note.trim()) await api('POST', `/office/leads/${saved}/notes`, { text: note });
    view.open = saved;
  });
}

function details(l) {
  const note = el('input', { class: 'input', type: 'text', maxlength: 5000, dir: 'auto', placeholder: w('new_note'), 'aria-label': w('new_note') });
  const addNote = act(async () => (note.value.trim() ? api('POST', `/office/leads/${l.id}/notes`, { text: note.value }) : (note.focus(), false)));
  note.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addNote(); } });
  const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
  const status = el('select', { value: l.status, onchange: act(() => put(l.id, { status: status.value })) }, statusChoices().map(([value, text]) => el('option', { value, text })));
  const follow = el('input', { type: 'date', dir: 'ltr', value: l.followup, onchange: act(() => put(l.id, { followup: follow.value })) });
  const next = el('input', { type: 'text', dir: 'auto', maxlength: 2000, value: l.nextAction, onchange: act(() => put(l.id, { nextAction: next.value })) });
  return el('div', { class: 'entry-body', id: `lead-${l.id}` },
    el('div', { class: 'two' }, field(w('status'), status), field(w('followup'), follow)),
    field(w('action'), next),
    el('div', {}, el('strong', { text: w('notes') }),
      l.notes.length ? l.notes.map(n => el('div', { class: 'note' }, ltr(n.ts, 'span'), plain(n.text, 'div', 'pre'))) : el('p', { class: 'muted', text: w('no_notes') }),
      el('div', { class: 'addline' }, note, button(s('add'), addNote))),
    l.dateContacted && el('p', { class: 'muted', text: `${w('contacted')}: ${formatDate(l.dateContacted)}` }),
    el('div', { class: 'btns' },
      l.phone && el('a', { class: 'btn line small', href: `tel:${l.phone.replace(/[^\d+]/g, '')}`, text: s('call') }),
      l.phone && waLink(l.phone, ''),
      button(w('make'), () => addClientForm({ name: l.name.slice(0, 120), phone: l.phone })),
      button(s('edit'), () => leadForm(l)),
      button(s('delete'), act(async () => (await confirmBox(w('ask_delete', { name: l.name || w('no_name') }), s('delete'))) ? api('DELETE', `/office/leads/${l.id}`) : false), 'line small danger')));
}

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// A leading apostrophe stops a spreadsheet from running a cell as a formula.
const cell = v => {
  let text = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
function toCSV(leads) {
  const head = ['Name', 'Phone', 'Platform', 'Issue', 'Status', 'Date Contacted', 'Follow-up Date', 'Next Action', 'Notes'];
  const rows = leads.map(l => [l.name, l.phone, l.platform, l.issue, CSV_STATUS[l.status], l.dateContacted, l.followup, l.nextAction,
    l.notes.map(n => `[${n.ts}] ${n.text}`).join(' | ')]);
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
}
async function exported(kind) {
  try {
    const { leads } = await api('GET', '/office/leads');
    const name = `register-backup-${lahoreDate()}.${kind}`;
    if (kind === 'json') download(name, 'application/json', JSON.stringify(leads, null, 2));
    else download(name, 'text/csv;charset=utf-8', `\ufeff${toCSV(leads)}`); // the mark lets Excel read Urdu
  } catch (e) { showError(e); }
}

async function importFile(file) {
  let list;
  try {
    list = JSON.parse((await file.text()).replace(/^\ufeff/, ''));
    if (!Array.isArray(list)) throw new Error('not a list');
  } catch { return modal(w('import'), el('p', { class: 'notice error', role: 'alert', text: w('bad_file') })); }
  if (!(await confirmBox(w('ask_import', { n: list.length }), s('yes')))) return;
  // fetch directly: a refused row comes back with its number.
  try {
    const res = await fetch('/api/office/leads/import', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ leads: list }) });
    const out = await res.json().catch(() => ({}));
    if (out.error === 'invalid_lead') return modal(w('import'), el('p', { class: 'notice error', role: 'alert', text: w('bad_row', { row: out.row }) }));
    if (!res.ok) throw Object.assign(new Error(out.error), { code: out.error || 'server' });
    await app.refresh();
    modal(w('imported'), el('ul', { class: 'check-list' },
      el('li', { text: w('added', { n: out.added }) }), el('li', { text: w('updated', { n: out.updated }) }),
      el('li', { text: w('added_notes', { n: out.notes }) }), out.merged && el('li', { text: w('merged', { n: out.merged }) })));
  } catch (e) { showError(e.code ? e : Object.assign(e, { code: 'offline' })); }
}

export default async function leads(id) {
  if (id && id !== view.asked) { view.open = id; view.q = view.status = view.platform = ''; }
  view.asked = id || null;
  const { leads: all } = await api('GET', '/office/leads');
  const docket = new Map(all.map((l, i) => [l.id, `#${String(i + 1).padStart(3, '0')}`]));
  const overdue = all.filter(l => l.followup && days(l.followup) < 0 && !CLOSED.includes(l.status)).length;
  const stat = (n, label, bad) => el('div', { class: bad ? 'stat bad' : 'stat' }, el('b', { text: String(n) }), el('span', { text: label }));
  const box = el('div', {});

  function draw() {
    const q = view.q.trim().toLowerCase();
    const list = all.filter(l => (!view.status || l.status === view.status) && (!view.platform || l.platform === view.platform)
      && (!q || `${l.name} ${l.phone} ${l.notes.map(n => n.text).join(' ')} ${l.nextAction}`.toLowerCase().includes(q))).sort(SORTS[view.sort]);
    box.replaceChildren(...(list.length ? list.map(entry) : [empty(w('none'))]));
  }
  function entry(l) {
    const node = el('div', { class: 'entry' });
    const fill = () => {
      const isOpen = view.open === l.id;
      node.replaceChildren(el('button', {
        type: 'button', 'aria-expanded': String(isOpen), onclick: () => {
          view.open = isOpen ? null : l.id;
          draw();
          box.querySelector(`[data-id="${CSS.escape(l.id)}"] button`)?.focus({ preventScroll: true });
        },
      },
      ltr(docket.get(l.id), 'span'),
      el('span', { class: 'grow' }, plain(l.name || w('no_name'), 'strong'),
        el('span', { class: 'muted' }, [known(PLATFORMS, l.platform), known(ISSUES, l.issue)].filter(Boolean).join(' · '), l.phone && ' · ', l.phone && ltr(l.phone)),
        el('span', { class: 'meta' }, tag(w(`s_${l.status}`), l.status === 'won' ? 'good' : l.status === 'new' ? 'info' : ''), followTag(l)))),
      isOpen ? details(l) : '');
    };
    node.dataset.id = l.id;
    fill();
    return node;
  }

  const select = (key, blank, list) => el('select', { class: 'input', 'aria-label': blank, value: view[key], onchange: e => { view[key] = e.target.value; draw(); } },
    el('option', { value: '', text: blank }), list.map(([value, text]) => el('option', { value, text })));
  const sort = button(w('sort', { by: w(`by_${view.sort}`) }), () => {
    view.sort = view.sort === 'followup' ? 'recent' : view.sort === 'recent' ? 'name' : 'followup';
    sort.textContent = w('sort', { by: w(`by_${view.sort}`) });
    draw();
  });
  const file = el('input', { id: 'lead-file', class: 'file-input', type: 'file', accept: '.json,application/json', onchange: e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) importFile(f);
  } });
  draw();
  if (view.open && id) setTimeout(() => box.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView(), 0);
  return [
    heading(w('title'), button(w('add'), () => leadForm(), 'small')),
    el('div', { class: 'stats' }, stat(all.length, w('total')), stat(all.filter(l => ['new', 'booked', 'done', 'active'].includes(l.status)).length, w('open')),
      stat(overdue, w('overdue_n'), overdue > 0), stat(all.filter(l => l.status === 'won').length, w('won'))),
    el('div', { class: 'filters' },
      el('input', { class: 'input', type: 'search', 'aria-label': w('find'), placeholder: w('find'), value: view.q, oninput: e => { view.q = e.target.value; draw(); } }),
      select('status', w('all_status'), statusChoices()),
      select('platform', w('all_platform'), choices(PLATFORMS)),
      sort),
    box,
    el('section', {}, el('h2', { text: w('files') }),
      el('div', { class: 'btns' }, file, el('label', { class: 'btn line small', for: 'lead-file', text: w('import') }),
        button(w('json'), () => exported('json')), button(w('csv'), () => exported('csv')))),
  ];
}
