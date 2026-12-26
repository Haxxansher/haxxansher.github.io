// Cases, hearing dates, updates to the client and the private office note.
import { api, confirmBox, el, formatDate, formatDateTime, t } from '/assets/app.js';
import { act, addFee, button, documentSection, empty, facts, feeRow, formModal, heading, lahoreDate, plain, s, statusTag, tag } from './common.js';

const w = t({
  en: {
    title: 'Cases', add: 'Add case', edit: 'Edit case', back: 'All cases', find: 'Search title, client, court or number',
    open: 'Open', closed: 'Closed', all: 'All', case_title: 'Title', court: 'Court', case_no: 'Case number', stage: 'Stage',
    next: 'Next hearing', hearing_note: 'Hearing note (the client sees this)', status: 'Status',
    office_note: 'Office note (only the office sees this)', private: 'Only the office sees this', no_note: 'No office note.',
    updates: 'Updates the client sees', new_update: 'New update (the client sees this)', post: 'Post update', no_updates: 'No updates yet.',
    ask_delete: 'Delete this update? The client will no longer see it.', fees: 'Fees', no_fees: 'No fees.', need_client: 'Add a client first.',
    passed: 'Date passed',
  },
  ur: {
    title: 'مقدمات', add: 'مقدمہ شامل کریں', edit: 'مقدمے کی ترمیم', back: 'تمام مقدمات', find: 'عنوان، مؤکل، عدالت یا نمبر سے تلاش',
    open: 'جاری', closed: 'بند', all: 'سب', case_title: 'عنوان', court: 'عدالت', case_no: 'مقدمہ نمبر', stage: 'مرحلہ',
    next: 'اگلی تاریخ', hearing_note: 'پیشی کا نوٹ (مؤکل دیکھتا ہے)', status: 'حالت',
    office_note: 'دفتر کا نوٹ (صرف دفتر دیکھتا ہے)', private: 'صرف دفتر دیکھتا ہے', no_note: 'دفتر کا کوئی نوٹ نہیں۔',
    updates: 'مؤکل کو دکھائی جانے والی پیش رفت', new_update: 'نئی پیش رفت (مؤکل دیکھے گا)', post: 'پیش رفت درج کریں', no_updates: 'ابھی کوئی پیش رفت درج نہیں۔',
    ask_delete: 'یہ پیش رفت حذف کریں؟ مؤکل کو دکھائی نہیں دے گی۔', fees: 'فیس', no_fees: 'کوئی فیس نہیں۔', need_client: 'پہلے مؤکل شامل کریں۔',
    passed: 'تاریخ گزر چکی',
  },
});

export function caseForm({ clients, clientId = '', existing }) {
  const fields = [
    !existing && { name: 'client_id', label: s('client'), type: 'select', required: true, options: clients.map(c => [c.id, `${c.name} (${c.phone || c.email})`]) },
    { name: 'title', label: w('case_title'), required: true, maxlength: 200 },
    { name: 'court', label: w('court'), maxlength: 200 },
    { name: 'case_no', label: w('case_no'), maxlength: 100 },
    { name: 'stage', label: w('stage'), maxlength: 200 },
    { name: 'next_hearing', label: w('next'), type: 'date' },
    { name: 'hearing_note', label: w('hearing_note'), type: 'textarea', maxlength: 1000, rows: 2 },
    { name: 'office_note', label: w('office_note'), type: 'textarea', maxlength: 5000 },
    existing && { name: 'status', label: w('status'), type: 'select', required: true, options: [['open', w('open')], ['closed', w('closed')]] },
  ].filter(Boolean);
  formModal(existing ? w('edit') : w('add'), { fields, values: existing || { client_id: clientId }, submit: existing ? s('save') : w('add') }, async v => {
    const data = { ...v, next_hearing: v.next_hearing || null };
    if (existing) return api('PUT', `/office/cases/${existing.id}`, data);
    const out = await api('POST', '/office/cases', data);
    location.hash = `#cases/${out.case.id}`;
    return false;
  });
}

const hearing = c => c.next_hearing && el('span', { class: 'meta' }, `${w('next')}: ${formatDate(c.next_hearing)}`,
  c.status === 'open' && c.next_hearing < lahoreDate() && tag(w('passed'), 'bad'));
export const caseRow = c => el('li', {}, el('a', { class: 'row', href: `#cases/${c.id}` },
  el('div', { class: 'grow' }, plain(c.title, 'strong'), plain([c.client_name, c.court, c.case_no].filter(Boolean).join(' · '), 'span', 'muted'), hearing(c)),
  statusTag(c.status)));

let query = '', filter = 'open';

async function one(id) {
  const [data, { clients }] = await Promise.all([api('GET', `/office/cases/${encodeURIComponent(id)}`), api('GET', '/office/clients')]);
  const c = data.case;
  const payments = data.payments.map(p => ({ ...p, client_id: c.client_id, client_name: c.client_name }));
  const draft = el('textarea', { class: 'input', rows: 3, maxlength: 5000, dir: 'auto', 'aria-label': w('new_update') });
  return [
    el('p', {}, el('a', { href: '#cases', text: w('back') })),
    heading(c.title, button(w('edit'), () => caseForm({ existing: c }), 'small')),
    el('p', { class: 'meta' }, statusTag(c.status)),
    facts([
      [s('client'), el('a', { href: `#clients/${c.client_id}` }, plain(c.client_name))],
      [w('court'), c.court && plain(c.court)], [w('case_no'), c.case_no && plain(c.case_no)], [w('stage'), c.stage && plain(c.stage)],
      [w('next'), c.next_hearing && formatDate(c.next_hearing)], [w('hearing_note'), c.hearing_note && plain(c.hearing_note, 'span', 'pre')],
    ]),
    el('div', { class: 'panel private' }, el('h3', { text: w('private') }),
      c.office_note ? plain(c.office_note, 'p', 'pre') : el('p', { class: 'muted', text: w('no_note') })),
    el('section', {}, el('h2', { text: w('updates') }),
      data.updates.length ? el('ul', { class: 'list' }, data.updates.map(u => el('li', { class: 'row' },
        el('div', { class: 'grow' }, plain(u.body, 'span', 'pre'), el('span', { class: 'muted', text: formatDateTime(u.created_at) })),
        button(s('delete'), act(async () => (await confirmBox(w('ask_delete'), s('delete'))) ? api('DELETE', `/office/cases/${c.id}/updates/${u.id}`) : false), 'line small danger'))))
        : el('p', { class: 'muted', text: w('no_updates') }),
      el('div', { class: 'field' }, el('label', { text: w('new_update') }), draft),
      el('p', {}),
      button(w('post'), act(async () => draft.value.trim() ? api('POST', `/office/cases/${c.id}/updates`, { body: draft.value }) : (draft.focus(), false)), 'small')),
    documentSection(data.documents, { client_id: c.client_id, case_id: c.id }),
    el('section', {}, el('h2', { text: w('fees') }),
      payments.length ? el('ul', { class: 'list' }, payments.map(p => feeRow(p, false))) : el('p', { class: 'muted', text: w('no_fees') }),
      button(s('add_fee'), () => addFee({ clients, cases: [c], clientId: c.client_id, caseId: c.id }))),
  ];
}

export default async function casesSection(id) {
  if (id) return one(id);
  const [{ cases }, { clients }] = await Promise.all([api('GET', '/office/cases'), api('GET', '/office/clients')]);
  const box = el('div', {});
  const tabs = el('div', { class: 'tabs' }, ['open', 'closed', 'all'].map(k => el('button', { type: 'button', dataset: { k }, text: w(k), onclick: () => { filter = k; draw(); } })));
  function draw() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === filter));
    const q = query.trim().toLowerCase();
    const list = cases.filter(c => (filter === 'all' || c.status === filter) && (!q || `${c.title} ${c.client_name} ${c.court} ${c.case_no}`.toLowerCase().includes(q)));
    box.replaceChildren(list.length ? el('ul', { class: 'list' }, list.map(caseRow)) : empty());
  }
  draw();
  return [
    heading(w('title'), button(w('add'), () => (clients.length ? caseForm({ clients }) : (location.hash = '#clients')), 'small')),
    !clients.length && el('p', { class: 'notice', text: w('need_client') }),
    el('div', { class: 'field' }, el('input', { class: 'input', type: 'search', 'aria-label': w('find'), placeholder: w('find'), value: query, oninput: e => { query = e.target.value; draw(); } })),
    el('p', {}),
    tabs, box,
  ];
}
