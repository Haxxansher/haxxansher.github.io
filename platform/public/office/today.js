// What needs doing now.
import { api, el, formatDate, formatDateTime, t } from '/assets/app.js';
import { app, dateFor, heading, inLanguage, lahoreDate, plain, s, showError, statusTag, tag, waLink, feeRow } from './common.js';

const w = t({
  en: {
    title: 'Today', start: 'First steps', step_hours: 'Set your office hours. Booking stays closed until you do.',
    step_pay: 'Add your payment details, so clients know how to pay.', step_leads: 'Import your Register backup.', done: 'Done',
    hearings: 'Hearings', consults: 'Consultations', followups: 'Lead follow-ups', requests: 'New booking requests', receipts: 'Receipts to check',
    reminders: 'Reminders to send', no_hearings: 'No hearings due.', no_consults: 'No consultations due.', no_followups: 'No follow-ups due.',
    no_requests: 'No new requests.', no_receipts: 'No receipts waiting.', no_reminders: 'No reminders to send.',
    overdue: 'Overdue', today: 'Today', passed: 'Date passed: enter the next date', send: 'Send reminder',
    hearing: 'Court hearing', booking: 'Consultation', emailed: 'Email sent', see_all: 'See all',
  },
  ur: {
    title: 'آج', start: 'ابتدائی کام', step_hours: 'دفتر کے اوقات مقرر کریں۔ اس کے بغیر بکنگ بند رہے گی۔',
    step_pay: 'ادائیگی کی تفصیل شامل کریں تاکہ مؤکل کو معلوم ہو کہ فیس کیسے دینی ہے۔', step_leads: 'اپنا Register بیک اپ امپورٹ کریں۔', done: 'مکمل',
    hearings: 'پیشیاں', consults: 'مشاورت', followups: 'لیڈز سے رابطہ', requests: 'بکنگ کی نئی درخواستیں', receipts: 'جانچ طلب رسیدیں',
    reminders: 'بھیجنے والی یاد دہانیاں', no_hearings: 'آج کوئی پیشی باقی نہیں۔', no_consults: 'آج کوئی مشاورت باقی نہیں۔', no_followups: 'کوئی رابطہ باقی نہیں۔',
    no_requests: 'کوئی نئی درخواست نہیں۔', no_receipts: 'کوئی رسید باقی نہیں۔', no_reminders: 'بھیجنے کو کوئی یاد دہانی نہیں۔',
    overdue: 'تاخیر', today: 'آج', passed: 'تاریخ گزر چکی: اگلی تاریخ درج کریں', send: 'یاد دہانی بھیجیں',
    hearing: 'عدالتی پیشی', booking: 'مشاورت', emailed: 'ای میل بھیج دی گئی', see_all: 'سب دیکھیں',
  },
});
// The message a client receives: the date and where to look, nothing about the case.
const message = {
  en: (kind, date) => `Reminder from the office of Rai Hassan Raza Sher, Advocate: you have a ${kind === 'hearing' ? 'court hearing' : 'consultation'} on ${date}. Please sign in for details: ${inLanguage('/sign-in/', 'en')}`,
  ur: (kind, date) => `رائے حسن رضا شیر، ایڈووکیٹ کے دفتر سے یاد دہانی: آپ کی ${kind === 'hearing' ? 'عدالتی پیشی' : 'مشاورت'} ${date} کو ہے۔ تفصیل کے لیے سائن ان کریں: ${inLanguage('/sign-in/', 'ur')}`,
};

const list = (items, none) => (items.length ? el('ul', { class: 'list' }, items) : el('p', { class: 'muted', text: none }));
const due = (date, now) => (date < now ? tag(w('overdue'), 'bad') : tag(w('today'), 'warn'));

export default async function today() {
  const [settings, cases, bookings, payments, reminders, leads] = await Promise.all([
    api('GET', '/office/settings'), api('GET', '/office/cases'), api('GET', '/office/bookings'),
    api('GET', '/office/payments'), api('GET', '/office/reminders'), api('GET', '/office/leads'),
  ]);
  const now = lahoreDate();
  const hours = Object.values(settings.settings.weekly || {}).some(d => d.length);
  const paying = Boolean(settings.settings.payment_en || settings.settings.payment_ur);
  const step = (done, text, href) => el('li', {}, el('a', { href, text }), done && el('span', {}, ' ', tag(w('done'), 'good')));

  const hearings = cases.cases.filter(c => c.status === 'open' && c.next_hearing && c.next_hearing <= now)
    .sort((a, b) => a.next_hearing.localeCompare(b.next_hearing));
  const consults = bookings.bookings.filter(b => ['accepted', 'confirmed'].includes(b.status) && lahoreDate(b.starts_at) <= now)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const followups = leads.leads.filter(l => l.followup && l.followup <= now && !['won', 'lost', 'not'].includes(l.status))
    .sort((a, b) => a.followup.localeCompare(b.followup));
  const requests = bookings.bookings.filter(b => b.status === 'requested');
  const receipts = payments.payments.filter(p => p.status === 'submitted');

  // The server gives one row for each date: the latest one.
  const waiting = reminders.reminders.filter(r => !r.whatsapp_at);

  const section = (title, ...content) => el('section', {}, el('h2', { text: title }), ...content);
  return [
    heading(w('title')),
    el('p', { class: 'muted', text: dateFor(document.documentElement.lang, now) }),
    !(hours && paying) && el('div', { class: 'panel' }, el('h2', { text: w('start') }), el('ol', { class: 'check-list' },
      step(false, w('step_hours'), '#settings'), step(paying, w('step_pay'), '#settings'), step(leads.leads.length > 0, w('step_leads'), '#leads'))),
    section(w('hearings'), list(hearings.map(c => el('li', { class: 'row' },
      el('a', { class: 'grow', href: `#cases/${c.id}` }, plain(c.title, 'strong'), plain([c.client_name, c.court, c.case_no].filter(Boolean).join(' · '), 'span', 'muted'),
        el('span', { class: 'meta' }, due(c.next_hearing, now), formatDate(c.next_hearing))),
      c.next_hearing < now && el('span', { class: 'muted', text: w('passed') }))), w('no_hearings'))),
    section(w('consults'), list(consults.map(b => el('li', { class: 'row' },
      el('a', { class: 'grow', href: '#bookings' }, plain(b.name, 'strong'), el('span', { class: 'meta' }, due(lahoreDate(b.starts_at), now), formatDateTime(b.starts_at), statusTag(b.status))))), w('no_consults'))),
    section(w('requests'), list(requests.map(b => el('li', { class: 'row' },
      el('a', { class: 'grow', href: '#bookings' }, plain(b.name, 'strong'), el('span', {}, formatDateTime(b.starts_at), ' · ', s(`m_${b.matter}`)),
        b.conflicts?.length ? el('span', {}, tag(conflictWord(), 'warn')) : null))), w('no_requests'))),
    section(w('receipts'), receipts.length ? el('ul', { class: 'list' }, receipts.map(p => feeRow(p))) : el('p', { class: 'muted', text: w('no_receipts') })),
    section(w('reminders'), list(waiting.map(r => el('li', { class: 'row' },
      el('div', { class: 'grow' }, plain(r.client_name, 'strong'), r.title && plain(r.title, 'span', 'muted'),
        el('span', { class: 'meta' }, tag(w(r.kind), 'info'), formatDate(r.for_date), r.emailed_at && tag(w('emailed'), 'good'))),
      r.phone ? el('div', { class: 'btns' }, waLink(r.phone, message[r.lang === 'ur' ? 'ur' : 'en'](r.kind, dateFor(r.lang, r.for_date)), w('send'), 'small', async () => {
        await api('POST', `/office/reminders/${r.id}/whatsapp`, {}).catch(showError);
        app.refresh();
      })) : tag(s('no_phone'), 'warn'))), w('no_reminders'))),
    section(w('followups'), list(followups.map(l => el('li', { class: 'row' },
      el('a', { class: 'grow', href: `#leads/${l.id}` }, plain(l.name || (l.phone || l.id), 'strong'), l.nextAction && plain(l.nextAction, 'span'),
        el('span', { class: 'meta' }, due(l.followup, now), formatDate(l.followup))),
      l.phone && el('div', { class: 'btns' }, waLink(l.phone, '')))), w('no_followups'))),
  ];
}
const conflictWord = t({ en: { x: 'Name match: check for a conflict' }, ur: { x: 'نام ملتا ہے: مفادات کا تصادم جانچیں' } }).bind(null, 'x');
