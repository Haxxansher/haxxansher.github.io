// Booking requests and consultations. A name match is shown as something to check, never as a decision.
import { api, confirmBox, el, formatDateTime, money, t } from '/assets/app.js';
import { act, app, button, contact, empty, facts, formModal, heading, inLanguage, lahoreInput, linkBox, ltr, modal, plain, s, statusTag, tag, waLink } from './common.js';

const w = t({
  en: {
    title: 'Bookings', new: 'Requests', upcoming: 'Upcoming', past: 'Past and cancelled',
    check: 'Check for a conflict of interest', check_note: 'This is only a name match. It is not a decision. Please check before you accept.',
    c_email: 'Same email address as an existing client. Check who is really asking', c_client: 'Client', c_lead: 'Lead', c_booking: 'Booking', no_match: 'No name match found. This is not a full conflict check.',
    time: 'Time (Lahore)', their_time: 'Time for them', reference: 'Reference', how: 'How', matter: 'Matter', place: 'Place',
    other_party: 'Other side', summary: 'Summary', fee: 'Fee', office_note: 'Office note (only the office sees this)',
    accept: 'Accept', decline: 'Decline', move: 'Move', finish: 'Done', cancel: 'Cancel booking',
    fee_field: 'Fee in rupees (0 if free)', accept_send: 'Accept request',
    ask_decline: 'Decline the request from {name}?', ask_cancel: 'Cancel the booking of {name}? An unpaid fee will be cancelled too.',
    new_time: 'New date and time (Lahore)', move_it: 'Move booking', slot_taken: 'That time is already booked or has passed. Choose another.',
    disabled: 'This client’s account is disabled. Enable it under Clients first.',
    accepted: 'Request accepted', no_link: '{name} is already a client, so no new link was made. If they cannot sign in, make one from their page.', open_client: 'Open client', tell: 'Tell them on WhatsApp',
    tell_moved: 'Booking moved', tell_moved_text: 'Tell the client the new time.',
  },
  ur: {
    title: 'بکنگ', new: 'درخواستیں', upcoming: 'آنے والی', past: 'گزشتہ اور منسوخ',
    check: 'مفادات کے تصادم کی جانچ کریں', check_note: 'یہ صرف نام کی مماثلت ہے، کوئی فیصلہ نہیں۔ منظوری سے پہلے خود جانچ لیں۔',
    c_email: 'یہی ای میل ایک موجودہ مؤکل کی ہے۔ تسلی کر لیں کہ درخواست کس کی ہے', c_client: 'مؤکل', c_lead: 'لیڈ', c_booking: 'بکنگ', no_match: 'کوئی ملتا جلتا نام نہیں ملا۔ یہ مکمل جانچ نہیں ہے۔',
    time: 'وقت (لاہور)', their_time: 'ان کے ہاں وقت', reference: 'حوالہ نمبر', how: 'طریقہ', matter: 'معاملہ', place: 'مقام',
    other_party: 'فریقِ مخالف', summary: 'خلاصہ', fee: 'فیس', office_note: 'دفتر کا نوٹ (صرف دفتر دیکھتا ہے)',
    accept: 'منظور کریں', decline: 'معذرت کریں', move: 'وقت بدلیں', finish: 'مکمل', cancel: 'بکنگ منسوخ کریں',
    fee_field: 'فیس روپوں میں (مفت ہو تو 0)', accept_send: 'درخواست منظور کریں',
    ask_decline: '{name} کی درخواست سے معذرت کریں؟', ask_cancel: '{name} کی بکنگ منسوخ کریں؟ غیر ادا شدہ فیس بھی منسوخ ہو جائے گی۔',
    new_time: 'نئی تاریخ اور وقت (لاہور)', move_it: 'وقت تبدیل کریں', slot_taken: 'یہ وقت بک ہو چکا ہے یا گزر گیا ہے۔ دوسرا وقت چنیں۔',
    disabled: 'اس مؤکل کا اکاؤنٹ بند ہے۔ پہلے «مؤکل» میں اسے فعال کریں۔',
    accepted: 'درخواست منظور ہو گئی', no_link: '{name} پہلے سے مؤکل ہیں، اس لیے نیا لنک نہیں بنا۔ سائن ان نہ کر سکیں تو ان کے صفحے سے نیا لنک بنائیں۔', open_client: 'مؤکل کا صفحہ', tell: 'واٹس ایپ پر اطلاع دیں',
    tell_moved: 'وقت تبدیل ہو گیا', tell_moved_text: 'مؤکل کو نئے وقت کی اطلاع دیں۔',
  },
});
// Messages are written in the client's language.
const say = {
  en: {
    link: (link, paid) => `Your consultation request is accepted. Open this link to choose a password and see the details${paid ? ' and the fee' : ''}. It works for 72 hours: ${link}`,
    plain: () => `Your consultation request is accepted. Please sign in for details: ${inLanguage('/sign-in/', 'en')}`,
    moved: () => `The time of your consultation has changed. Please sign in for details: ${inLanguage('/sign-in/', 'en')}`,
  },
  ur: {
    link: (link, paid) => `آپ کی مشاورت کی درخواست منظور ہو گئی ہے۔ پاس ورڈ بنانے اور تفصیل${paid ? ' اور فیس' : ''} دیکھنے کے لیے یہ لنک کھولیں۔ لنک 72 گھنٹے تک کام کرے گا: ${link}`,
    plain: () => `آپ کی مشاورت کی درخواست منظور ہو گئی ہے۔ تفصیل کے لیے سائن ان کریں: ${inLanguage('/sign-in/', 'ur')}`,
    moved: () => `آپ کی مشاورت کا وقت تبدیل ہو گیا ہے۔ تفصیل کے لیے سائن ان کریں: ${inLanguage('/sign-in/', 'ur')}`,
  },
};
const words = b => say[b.lang === 'ur' ? 'ur' : 'en'];
const TABS = { new: ['requested'], upcoming: ['accepted', 'confirmed'], past: ['done', 'cancelled'] };
let tab = 'new';

const theirTime = b => {
  try { return formatDateTime(b.starts_at, b.timezone); } catch { return ''; }
};

function accept(b) {
  formModal(`${w('accept')}: ${b.name}`, {
    fields: [
      { name: 'fee', label: w('fee_field'), type: 'number', required: true, min: 0 },
      { name: 'office_note', label: w('office_note'), type: 'textarea', maxlength: 2000 },
    ],
    values: { office_note: b.office_note }, submit: w('accept_send'),
  }, async v => {
    const fee = Number(v.fee);
    if (!Number.isInteger(fee) || fee < 0) throw Object.assign(new Error('invalid'), { code: 'invalid' });
    const out = await api('POST', `/office/bookings/${b.id}/accept`, { fee, office_note: v.office_note });
    await app.refresh();
    const url = out.link && inLanguage(out.link, b.lang);
    if (url) linkBox(url, b.phone, words(b).link(url, fee > 0));
    else modal(w('accepted'), el('p', { text: w('no_link', { name: out.client.name }) }),
      el('div', { class: 'btns' }, waLink(b.phone, words(b).plain(), w('tell'), 'small'),
        el('a', { class: 'btn line small', href: `#clients/${out.client.id}`, text: w('open_client') })));
    return false;
  }, { client_disabled: w('disabled') });
}

function move(b) {
  formModal(`${w('move')}: ${b.name}`, {
    fields: [{ name: 'at', label: w('new_time'), type: 'datetime-local', required: true }],
    values: { at: lahoreInput(b.starts_at) }, submit: w('move_it'),
  }, async v => {
    await api('PUT', `/office/bookings/${b.id}`, { starts_at: `${v.at.slice(0, 16)}:00+05:00` });
    await app.refresh();
    if (b.status !== 'requested') modal(w('tell_moved'), el('p', { text: w('tell_moved_text') }), waLink(b.phone, words(b).moved(), w('tell'), 'small'));
    return false;
  }, { slot_taken: w('slot_taken') });
}

const cancel = (b, key, label) => act(async () => (await confirmBox(w(key, { name: b.name }), label))
  ? api('PUT', `/office/bookings/${b.id}`, { status: 'cancelled' }) : false);

function card(b) {
  const open = ['requested', 'accepted', 'confirmed'].includes(b.status);
  const lahore = formatDateTime(b.starts_at), theirs = theirTime(b);
  return el('article', { class: 'card' },
    el('h3', {}, plain(b.name)),
    el('p', { class: 'meta' }, statusTag(b.status), b.payment_status && b.payment_status !== 'paid' && tag(s(`st_${b.payment_status}`), 'warn'), b.payment_status === 'paid' && tag(s('st_paid'), 'good')),
    b.status === 'requested' && (b.conflicts?.length
      ? el('div', { class: 'notice conflict' }, el('strong', { text: w('check') }),
        el('ul', {}, b.conflicts.map(c => el('li', {}, `${w(`c_${c.kind}`)}: `, plain(c.name)))),
        el('span', { text: w('check_note') }))
      : el('p', { class: 'muted', text: w('no_match') })),
    facts([
      [w('time'), lahore],
      [w('their_time'), theirs && theirs !== lahore ? el('span', {}, theirs, ' ', ltr(`(${b.timezone})`)) : ''],
      [w('how'), s(`mode_${b.mode}`)],
      [w('matter'), s(`m_${b.matter}`)],
      [s('phone'), ltr(b.phone)],
      [s('email'), b.email && ltr(b.email)],
      [s('language'), s(b.lang === 'ur' ? 'ur' : 'en')],
      [w('place'), b.place && plain(b.place)],
      [w('other_party'), b.other_party && plain(b.other_party)],
      [w('summary'), b.summary && plain(b.summary, 'span', 'pre')],
      [w('fee'), b.fee != null && money(b.fee)],
      [w('office_note'), b.office_note && plain(b.office_note, 'span', 'pre')],
      [w('reference'), ltr(b.reference)],
    ]),
    contact(b.phone),
    open && el('div', { class: 'btns' },
      b.status === 'requested' && button(w('accept'), () => accept(b), 'small'),
      b.status !== 'requested' && button(w('finish'), act(() => api('PUT', `/office/bookings/${b.id}`, { status: 'done' })), 'small'),
      button(w('move'), () => move(b)),
      b.status === 'requested'
        ? button(w('decline'), cancel(b, 'ask_decline', w('decline')), 'line small danger')
        : button(w('cancel'), cancel(b, 'ask_cancel', w('cancel')), 'line small danger')));
}

export default async function bookings() {
  const all = (await api('GET', '/office/bookings')).bookings;
  const of = key => all.filter(b => TABS[key].includes(b.status))
    .sort((a, b) => (key === 'past' ? -1 : 1) * (new Date(a.starts_at) - new Date(b.starts_at)));
  const box = el('div', {});
  const tabs = el('div', { class: 'tabs' }, Object.keys(TABS).map(k => el('button', { type: 'button', dataset: { k }, onclick: () => { tab = k; draw(); } }, `${w(k)} (${of(k).length})`)));
  function draw() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === tab));
    const list = of(tab);
    box.replaceChildren(...(list.length ? list.map(card) : [empty()]));
  }
  draw();
  return [heading(w('title')), tabs, box];
}
