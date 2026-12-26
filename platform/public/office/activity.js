// The last 200 things done, in plain words.
import { api, el, formatDateTime, t } from '/assets/app.js';
import { empty, heading, plain } from './common.js';

const EN = {
  title: 'Activity', someone: 'A visitor',
  sign_in: 'signed in', password_set: 'set a password', client_added: 'added a client', client_changed: 'changed a client',
  client_disabled: 'disabled a client', link_made: 'made a sign-in link', lead_added: 'added a lead', lead_changed: 'changed a lead',
  lead_deleted: 'deleted a lead', lead_note: 'added a note to a lead', leads_imported: 'imported leads',
  case_added: 'added a case', case_changed: 'changed a case', update_added: 'posted a case update', update_removed: 'removed a case update',
  booking_accepted: 'accepted a booking', booking_moved: 'moved a booking', booking_cancelled: 'cancelled a booking', booking_done: 'marked a consultation done',
  payment_added: 'added a fee', payment_paid: 'marked a fee paid', payment_due: 'returned a receipt', payment_cancelled: 'cancelled a fee', receipt_sent: 'sent a receipt',
  settings_changed: 'changed the settings',
  document_added: 'uploaded a file', document_refused: 'had a file refused', document_downloaded: 'downloaded a file', document_removed: 'deleted a file',
};
const UR = {
  title: 'سرگرمی', someone: 'ایک ملاقاتی',
  sign_in: 'نے سائن ان کیا', password_set: 'نے پاس ورڈ بنایا', client_added: 'نے مؤکل شامل کیا', client_changed: 'نے مؤکل کی تفصیل بدلی',
  client_disabled: 'نے مؤکل کا اکاؤنٹ بند کیا', link_made: 'نے سائن ان لنک بنایا', lead_added: 'نے لیڈ شامل کی', lead_changed: 'نے لیڈ میں ترمیم کی',
  lead_deleted: 'نے لیڈ حذف کی', lead_note: 'نے لیڈ پر نوٹ لکھا', leads_imported: 'نے لیڈز امپورٹ کیں',
  case_added: 'نے مقدمہ شامل کیا', case_changed: 'نے مقدمے میں ترمیم کی', update_added: 'نے مقدمے کی پیش رفت درج کی', update_removed: 'نے مقدمے کی پیش رفت حذف کی',
  booking_accepted: 'نے بکنگ منظور کی', booking_moved: 'نے بکنگ کا وقت بدلا', booking_cancelled: 'نے بکنگ منسوخ کی', booking_done: 'نے مشاورت مکمل درج کی',
  payment_added: 'نے فیس شامل کی', payment_paid: 'نے فیس ادا شدہ درج کی', payment_due: 'نے رسید واپس کی', payment_cancelled: 'نے فیس منسوخ کی', receipt_sent: 'نے رسید بھیجی',
  settings_changed: 'نے ترتیبات بدلیں',
  document_added: 'نے فائل اپ لوڈ کی', document_refused: 'کی فائل قبول نہیں ہوئی', document_downloaded: 'نے فائل ڈاؤن لوڈ کی', document_removed: 'نے فائل حذف کی',
};
const w = t({ en: EN, ur: UR });

export default async function activity() {
  const { activity: list } = await api('GET', '/office/activity');
  return [
    heading(w('title')),
    list.length ? el('ul', { class: 'list' }, list.map(a => el('li', { class: 'row' },
      el('span', {}, plain(a.name || w('someone'), 'strong'), ' ', EN[a.action] ? w(a.action) : a.action.replaceAll('_', ' ')),
      el('span', { class: 'muted', text: formatDateTime(a.at) })))) : empty(),
  ];
}
