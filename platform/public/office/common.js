// What every section of the office dashboard shares.
import { api, confirmBox, el, errorText, formatDate, form, money, t, whatsapp } from '/assets/app.js';
import { filePicker } from '/assets/upload.js';

export const s = t({
  en: {
    loading: 'Loading…', retry: 'Try again', close: 'Close', save: 'Save', add: 'Add', edit: 'Edit', remove: 'Remove',
    delete: 'Delete', search: 'Search', none: 'Nothing here yet.', yes: 'Yes, continue', whatsapp: 'WhatsApp', call: 'Call',
    copy: 'Copy link', copied: 'Copied', copy_failed: 'Could not copy. Press and hold the link to copy it.',
    send_wa: 'Send on WhatsApp', once: 'This link is shown only once. Send it now. It works once, for 72 hours.',
    link_title: 'One-time sign-in link', no_phone: 'No phone number',
    client: 'Client', phone: 'Phone', email: 'Email', language: 'Language', name: 'Name', en: 'English', ur: 'Urdu',
    st_requested: 'New request', st_accepted: 'Accepted, fee due', st_confirmed: 'Confirmed', st_done: 'Done', st_cancelled: 'Cancelled',
    st_due: 'Due', st_submitted: 'Receipt to check', st_paid: 'Paid', st_open: 'Open', st_closed: 'Closed',
    mode_online: 'Online', mode_chambers: 'In chambers',
    m_travel: 'Travel', m_passport: 'Passport', m_criminal: 'Criminal', m_property: 'Property', m_family: 'Family', m_highcourt: 'High Court', m_other: 'Other',
    open_receipt: 'Open receipt', mark_paid: 'Mark paid', ask_paid: 'Mark {amount} from {name} as paid?',
    return: 'Return with a note', return_note: 'What is wrong with the receipt? The client sees this.', send_back: 'Return receipt',
    cancel_fee: 'Cancel fee', ask_cancel_fee: 'Cancel the fee of {amount} for {name}?', note: 'Note',
    add_fee: 'Add a fee', description: 'What the fee is for', amount: 'Amount in rupees (whole number)', case: 'Case', no_case: 'No case',
    bad_amount: 'Enter the amount as a whole number of rupees, more than 0.',
    documents: 'Documents', download: 'Download', upload: 'Upload a document', no_documents: 'No documents.',
    ask_delete_doc: 'Delete “{name}”? This cannot be undone.', receipt_kind: 'Receipt', paid_on: 'Paid {date}',
  },
  ur: {
    loading: 'لوڈ ہو رہا ہے…', retry: 'دوبارہ کوشش کریں', close: 'بند کریں', save: 'محفوظ کریں', add: 'شامل کریں', edit: 'ترمیم', remove: 'ہٹائیں',
    delete: 'حذف کریں', search: 'تلاش', none: 'ابھی یہاں کچھ نہیں۔', yes: 'ہاں، آگے بڑھیں', whatsapp: 'واٹس ایپ', call: 'کال کریں',
    copy: 'لنک کاپی کریں', copied: 'کاپی ہو گیا', copy_failed: 'کاپی نہیں ہو سکا۔ لنک کو دبا کر رکھیں اور کاپی کریں۔',
    send_wa: 'واٹس ایپ پر بھیجیں', once: 'یہ لنک صرف ایک بار دکھایا جاتا ہے۔ ابھی بھیج دیں۔ یہ ایک بار، 72 گھنٹے تک کام کرتا ہے۔',
    link_title: 'ایک بار استعمال ہونے والا سائن ان لنک', no_phone: 'فون نمبر موجود نہیں',
    client: 'مؤکل', phone: 'فون', email: 'ای میل', language: 'زبان', name: 'نام', en: 'انگریزی', ur: 'اردو',
    st_requested: 'نئی درخواست', st_accepted: 'منظور، فیس واجب الادا', st_confirmed: 'تصدیق شدہ', st_done: 'مکمل', st_cancelled: 'منسوخ',
    st_due: 'واجب الادا', st_submitted: 'رسید جانچنا باقی', st_paid: 'ادا شدہ', st_open: 'جاری', st_closed: 'بند',
    mode_online: 'آن لائن', mode_chambers: 'چیمبر میں',
    m_travel: 'سفر', m_passport: 'پاسپورٹ', m_criminal: 'فوجداری', m_property: 'جائیداد', m_family: 'خاندانی', m_highcourt: 'ہائی کورٹ', m_other: 'دیگر',
    open_receipt: 'رسید کھولیں', mark_paid: 'ادا شدہ درج کریں', ask_paid: '{name} کی {amount} کی ادائیگی درج کریں؟',
    return: 'نوٹ کے ساتھ واپس کریں', return_note: 'رسید میں کیا مسئلہ ہے؟ یہ مؤکل کو دکھائی دے گا۔', send_back: 'رسید واپس کریں',
    cancel_fee: 'فیس منسوخ کریں', ask_cancel_fee: '{name} کی {amount} فیس منسوخ کریں؟', note: 'نوٹ',
    add_fee: 'فیس شامل کریں', description: 'فیس کس کام کی ہے', amount: 'رقم روپوں میں (پورا عدد)', case: 'مقدمہ', no_case: 'کوئی مقدمہ نہیں',
    bad_amount: 'رقم پورے روپوں میں لکھیں جو 0 سے زیادہ ہو۔',
    documents: 'دستاویزات', download: 'ڈاؤن لوڈ', upload: 'دستاویز اپ لوڈ کریں', no_documents: 'کوئی دستاویز نہیں۔',
    ask_delete_doc: '“{name}” حذف کریں؟ یہ واپس نہیں ہو سکتا۔', receipt_kind: 'رسید', paid_on: 'ادائیگی {date}',
  },
});

// Set by the router: reload the current section without losing the place on the page.
export const app = { refresh: async () => {} };

const PK = 5 * 3600000; // Lahore has no summer time
export const lahoreDate = (when = Date.now()) => new Date(new Date(when).getTime() + PK).toISOString().slice(0, 10);
export const lahoreInput = when => new Date(new Date(when).getTime() + PK).toISOString().slice(0, 16);

// A date written for the person who will read it, in their language.
export const dateFor = (l, day) => new Intl.DateTimeFormat(l === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export const ltr = (text, tag = 'span') => el(tag, { class: 'ltr', text });
export const plain = (text, tag = 'span', cls = '') => el(tag, { class: `plain ${cls}`.trim(), dir: 'auto', text });
export const empty = text => el('div', { class: 'empty' }, el('p', { text: text || s('none') }));
const TONE = { requested: 'warn', accepted: 'info', confirmed: 'good', done: '', cancelled: 'bad', due: 'warn', submitted: 'info', paid: 'good', open: 'info', closed: '' };
export const tag = (text, tone = '') => el('span', { class: `tag ${tone}`.trim(), text });
export const statusTag = status => tag(s(`st_${status}`), TONE[status]);
export const button = (label, onclick, cls = 'line small') => el('button', { type: 'button', class: `btn ${cls}`, text: label, onclick });
export const heading = (text, ...actions) => el('div', { class: 'head' }, el('h1', { text }), actions.some(Boolean) && el('div', { class: 'btns' }, actions));
export const facts = pairs => el('dl', {}, pairs.filter(([, v]) => v != null && v !== '' && v !== false).map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', {}, v))));
export const waLink = (phone, text, label = s('whatsapp'), cls = 'line small', onclick) =>
  el('a', { class: `btn ${cls}`, href: whatsapp(phone, text), target: '_blank', rel: 'noopener', text: label, onclick });
export const contact = phone => phone ? el('span', { class: 'btns' },
  el('a', { class: 'btn line small', href: `tel:${phone.replace(/[^\d+]/g, '')}`, text: s('call') }), waLink(phone, '')) : null;
export const options = (list, prefix) => list.map(v => [v, s(prefix + v)]);

export function showError(e) {
  if (!e?.code) console.error(e);
  return modal(s('close'), el('p', { class: 'notice error', role: 'alert', text: errorText(e) }));
}
// Runs one action from a button: no double taps, errors shown, then the section reloads.
export const act = fn => async event => {
  const b = event?.currentTarget;
  if (b) b.disabled = true;
  try { if (await fn() !== false) await app.refresh(); } catch (e) { showError(e); }
  if (b) b.disabled = false;
};

export function modal(title, ...content) {
  const box = el('dialog', {});
  const close = () => { if (box.open) box.close(); box.remove(); };
  box.append(el('h2', { text: title }), ...content.filter(Boolean), button(s('close'), close, 'line close'));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  return { close, box };
}
// A form in a dialog. `save` may return false to keep the section as it is.
export function formModal(title, spec, save, messages = {}) {
  const special = el('p', { class: 'notice error', role: 'alert', hidden: true });
  let m;
  const f = form({
    ...spec,
    onsubmit: async values => {
      special.hidden = true;
      try {
        const reload = await save(values);
        m.close();
        if (reload !== false) await app.refresh();
      } catch (e) {
        if (!messages[e?.code]) throw e;
        special.textContent = messages[e.code];
        special.hidden = false;
      }
    },
  });
  m = modal(title, special, f);
  return f;
}

// The address a client is sent, so that the page opens in their language.
export function inLanguage(address, l) {
  const url = new URL(address, location.origin);
  url.searchParams.set('lang', l === 'ur' ? 'ur' : 'en');
  return url.href;
}

export function linkBox(link, phone, message) {
  const status = el('p', { role: 'status' });
  const copy = button(s('copy'), async () => {
    try { await navigator.clipboard.writeText(link); status.textContent = s('copied'); } catch { status.textContent = s('copy_failed'); }
  });
  const m = modal(s('link_title'),
    el('p', { class: 'notice', text: s('once') }),
    el('code', { class: 'url ltr', text: link }),
    el('div', { class: 'btns' }, copy, waLink(phone, message, s('send_wa'), 'small')),
    status);
  m.box.addEventListener('cancel', e => e.preventDefault()); // Esc must not lose a link shown only once
  return m;
}

// ---- fees ----
export function feeActions(p, name = p.client_name) {
  if (p.status === 'paid' || p.status === 'cancelled') return null;
  const put = (status, note) => api('PUT', `/office/payments/${p.id}`, { status, note: note ?? '' });
  const ask = async (key, yes, status) => (await confirmBox(s(key, { amount: money(p.amount), name: name || s('client') }), yes)) ? put(status) : false;
  return el('div', { class: 'btns' },
    p.status === 'submitted' && p.receipt_id && el('a', { class: 'btn line small', href: `/api/documents/${p.receipt_id}/file`, text: s('open_receipt') }),
    button(s('mark_paid'), act(() => ask('ask_paid', s('mark_paid'), 'paid')), 'small'),
    p.status === 'submitted' && button(s('return'), () => formModal(s('return'), {
      fields: [{ name: 'note', label: s('return_note'), type: 'textarea', required: true, maxlength: 500 }], submit: s('send_back'),
    }, ({ note }) => put('due', note))),
    p.status === 'due' && button(s('cancel_fee'), act(() => ask('ask_cancel_fee', s('cancel_fee'), 'cancelled')), 'line small danger'));
}
export const feeRow = (p, withName = true) => el('li', { class: 'row' },
  el('div', { class: 'grow' },
    withName && el('a', { href: `#clients/${p.client_id}` }, plain(p.client_name, 'strong')),
    plain(p.description, 'span'),
    el('span', { class: 'meta' }, el('b', { text: money(p.amount) }), statusTag(p.status),
      p.paid_at && el('span', { class: 'muted', text: s('paid_on', { date: formatDate(lahoreDate(p.paid_at)) }) })),
    p.note && plain(`${s('note')}: ${p.note}`, 'span', 'muted')),
  feeActions(p));

export function addFee({ clients, cases, clientId = '', caseId = '' }) {
  const casesOf = id => cases.filter(c => c.client_id === id).map(c => [c.id, c.title]);
  const f = formModal(s('add_fee'), {
    fields: [
      { name: 'client_id', label: s('client'), type: 'select', required: true, options: clients.map(c => [c.id, `${c.name} (${c.phone || c.email})`]) },
      { name: 'case_id', label: s('case'), type: 'select', options: [['', s('no_case')], ...casesOf(clientId)] },
      { name: 'description', label: s('description'), required: true, maxlength: 200 },
      { name: 'amount', label: s('amount'), type: 'number', required: true, min: 1 },
    ],
    values: { client_id: clientId, case_id: caseId }, submit: s('add_fee'),
  }, v => {
    const amount = Number(v.amount);
    if (!Number.isInteger(amount) || amount <= 0) throw Object.assign(new Error('bad_amount'), { code: 'bad_amount' });
    return api('POST', '/office/payments', { client_id: v.client_id, case_id: v.case_id || null, description: v.description, amount });
  }, { bad_amount: s('bad_amount') });
  const pick = f.elements.namedItem('client_id'), list = f.elements.namedItem('case_id');
  pick.addEventListener('change', () => list.replaceChildren(el('option', { value: '', text: s('no_case') }), ...casesOf(pick.value).map(([value, text]) => el('option', { value, text }))));
}

// ---- documents ----
const size = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export function documentSection(documents, target) {
  return el('section', {},
    el('h2', { text: s('documents') }),
    documents.length ? el('ul', { class: 'list' }, documents.map(d => el('li', { class: 'row' },
      el('div', { class: 'grow' }, plain(d.name, 'strong'),
        el('span', { class: 'muted' }, ltr(size(d.size)), ' · ', formatDate(lahoreDate(d.created_at)), d.kind === 'receipt' && ` · ${s('receipt_kind')}`)),
      el('div', { class: 'btns' },
        el('a', { class: 'btn line small', href: `/api/documents/${d.id}/file`, text: s('download') }),
        button(s('delete'), act(async () => (await confirmBox(s('ask_delete_doc', { name: d.name }), s('delete'))) ? api('DELETE', `/documents/${d.id}`) : false), 'line small danger')))))
      : el('p', { class: 'muted', text: s('no_documents') }),
    filePicker({ label: s('upload'), kind: 'document', ...target, ondone: () => app.refresh() }));
}
