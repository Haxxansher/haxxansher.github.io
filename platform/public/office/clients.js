// Clients: add, change, disable, send a sign-in link, and see everything of theirs.
import { api, confirmBox, el, t } from '/assets/app.js';
import { act, addFee, app, button, contact, documentSection, empty, facts, feeRow, formModal, heading, inLanguage, linkBox, ltr, plain, s, tag } from './common.js';
import { caseForm, caseRow } from './cases.js';

const w = t({
  en: {
    title: 'Clients', add: 'Add client', edit: 'Edit client', back: 'All clients', find: 'Search name, phone or email',
    disabled: 'Disabled', waiting: 'Has not set a password', open_cases: '{n} open cases', login: 'Signs in with',
    new_link: 'New sign-in link', ask_link: 'Make a new link for {name}? Any earlier unused link will stop working.',
    disable: 'Disable', enable: 'Enable', ask_disable: 'Disable {name}? They will be signed out at once and cannot sign in.',
    cases: 'Cases', add_case: 'Add case', fees: 'Fees', no_cases: 'No cases.', no_fees: 'No fees.',
    in_use: 'A client with this number or email already exists.', need: 'Enter a mobile number or an email address. A local 03xx number is fine.',
    login_note: 'If you change the number or email they sign in with, they use the new one from then on.',
  },
  ur: {
    title: 'مؤکل', add: 'مؤکل شامل کریں', edit: 'مؤکل کی ترمیم', back: 'تمام مؤکل', find: 'نام، فون یا ای میل سے تلاش',
    disabled: 'بند', waiting: 'پاس ورڈ نہیں بنایا', open_cases: '{n} جاری مقدمات', login: 'سائن ان اس سے ہوتا ہے',
    new_link: 'نیا سائن ان لنک', ask_link: '{name} کے لیے نیا لنک بنائیں؟ پرانا غیر استعمال شدہ لنک کام نہیں کرے گا۔',
    disable: 'اکاؤنٹ بند کریں', enable: 'اکاؤنٹ فعال کریں', ask_disable: '{name} کا اکاؤنٹ بند کریں؟ وہ فوراً سائن آؤٹ ہو جائیں گے اور سائن ان نہیں کر سکیں گے۔',
    cases: 'مقدمات', add_case: 'مقدمہ شامل کریں', fees: 'فیس', no_cases: 'کوئی مقدمہ نہیں۔', no_fees: 'کوئی فیس نہیں۔',
    in_use: 'اس نمبر یا ای میل کا مؤکل پہلے سے موجود ہے۔', need: 'موبائل نمبر یا ای میل لکھیں۔ 03 سے شروع ہونے والا مقامی نمبر بھی درست ہے۔',
    login_note: 'جس نمبر یا ای میل سے یہ سائن ان کرتے ہیں، اسے بدلنے کے بعد نیا ہی استعمال ہو گا۔',
  },
});
const welcome = {
  en: link => `Your account with the office of Rai Hassan Raza Sher, Advocate, is ready. Open this link to choose a password. It works for 72 hours: ${link}`,
  ur: link => `رائے حسن رضا شیر، ایڈووکیٹ کے دفتر میں آپ کا اکاؤنٹ تیار ہے۔ پاس ورڈ بنانے کے لیے یہ لنک کھولیں۔ لنک 72 گھنٹے تک کام کرے گا: ${link}`,
};
const showLink = (client, link) => {
  const url = inLanguage(link, client.lang);
  linkBox(url, client.phone, welcome[client.lang === 'ur' ? 'ur' : 'en'](url));
};
const fields = () => [
  { name: 'name', label: s('name'), required: true, maxlength: 120 },
  { name: 'phone', label: s('phone'), type: 'tel', maxlength: 30 },
  { name: 'email', label: s('email'), type: 'email', maxlength: 200 },
  { name: 'lang', label: s('language'), type: 'select', required: true, options: [['en', s('en')], ['ur', s('ur')]] },
];
const messages = () => ({ in_use: w('in_use'), invalid_login: w('need') });

export function addClientForm(prefill = {}) {
  formModal(w('add'), { fields: fields(), values: { lang: 'en', ...prefill }, submit: w('add') }, async v => {
    const { client, link } = await api('POST', '/office/clients', v);
    if (location.hash === `#clients/${client.id}`) await app.refresh(); else location.hash = `#clients/${client.id}`;
    // After the hash change, which closes open dialogs.
    setTimeout(() => showLink(client, link), 50);
    return false;
  }, messages());
}

let query = '';
const marks = c => [c.disabled && tag(w('disabled'), 'bad'), !c.disabled && !c.active && tag(w('waiting'), 'warn')];

async function one(id) {
  const [{ clients }, { cases }, { payments }, { documents }] = await Promise.all([
    api('GET', '/office/clients'), api('GET', '/office/cases'), api('GET', '/office/payments'),
    api('GET', `/office/documents?client_id=${encodeURIComponent(id)}`),
  ]);
  const c = clients.find(x => x.id === id);
  if (!c) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  const theirs = cases.filter(x => x.client_id === id), fees = payments.filter(p => p.client_id === id);
  const save = extra => api('PUT', `/office/clients/${id}`, { name: c.name, phone: c.phone, email: c.email, lang: c.lang, disabled: c.disabled, ...extra });
  return [
    el('p', {}, el('a', { href: '#clients', text: w('back') })),
    heading(c.name),
    el('p', { class: 'meta' }, marks(c)),
    facts([[s('phone'), c.phone && ltr(c.phone)], [s('email'), c.email && ltr(c.email)], [s('language'), s(c.lang)], [w('login'), ltr(c.login)]]),
    contact(c.phone),
    el('div', { class: 'btns' },
      button(s('edit'), () => formModal(w('edit'), { fields: fields(), values: c, submit: s('save') }, v => save(v), messages())),
      !c.disabled && button(w('new_link'), act(async () => {
        if (!(await confirmBox(w('ask_link', { name: c.name }), w('new_link')))) return false;
        const { link } = await api('POST', `/office/clients/${id}/link`, {});
        showLink(c, link);
        return false;
      })),
      c.disabled
        ? button(w('enable'), act(() => save({ disabled: false })))
        : button(w('disable'), act(async () => (await confirmBox(w('ask_disable', { name: c.name }), w('disable'))) ? save({ disabled: true }) : false), 'line small danger')),
    el('p', { class: 'hint', text: w('login_note') }),
    el('section', {}, el('h2', { text: w('cases') }),
      theirs.length ? el('ul', { class: 'list' }, theirs.map(x => caseRow(x))) : el('p', { class: 'muted', text: w('no_cases') }),
      button(w('add_case'), () => caseForm({ clients, clientId: id }))),
    el('section', {}, el('h2', { text: w('fees') }),
      fees.length ? el('ul', { class: 'list' }, fees.map(p => feeRow(p, false))) : el('p', { class: 'muted', text: w('no_fees') }),
      button(s('add_fee'), () => addFee({ clients, cases, clientId: id }))),
    documentSection(documents, { client_id: id }),
  ];
}

export default async function clientsSection(id) {
  if (id) return one(id);
  const { clients } = await api('GET', '/office/clients');
  const box = el('div', {});
  const draw = () => {
    const q = query.trim().toLowerCase();
    const list = clients.filter(c => !q || `${c.name} ${c.phone} ${c.email} ${c.login} 0${c.phone.slice(3)}`.toLowerCase().includes(q));
    box.replaceChildren(list.length ? el('ul', { class: 'list' }, list.map(c => el('li', {}, el('a', { class: 'row', href: `#clients/${c.id}` },
      el('div', { class: 'grow' }, plain(c.name, 'strong'), ltr(c.phone || c.email)),
      el('span', { class: 'meta' }, c.open_cases > 0 && tag(w('open_cases', { n: c.open_cases }), 'info'), marks(c)))))) : empty());
  };
  draw();
  return [
    heading(w('title'), button(w('add'), () => addClientForm(), 'small')),
    el('div', { class: 'field' }, el('input', { class: 'input', type: 'search', 'aria-label': w('find'), placeholder: w('find'), value: query, oninput: e => { query = e.target.value; draw(); } })),
    box,
  ];
}
