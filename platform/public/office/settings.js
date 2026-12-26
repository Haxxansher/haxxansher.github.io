// Office hours, booking rules and how to pay.
import { api, el, errorText, formatDate, passwordPanel, t } from '/assets/app.js';
import { button, heading, s } from './common.js';

const w = t({
  en: {
    title: 'Settings', hours: 'Weekly hours (Lahore time)', closed_day: 'Closed', add_hours: 'Add hours', from: 'From', to: 'To',
    copy_week: 'Copy Monday to Tuesday to Friday', slot: 'Length of a consultation (minutes, 15 to 120)', notice: 'Shortest notice (hours, 0 to 168)',
    ahead: 'How far ahead people can book (days, 1 to 90)', closed: 'Closed dates', date: 'Date', add_date: 'Close this date', no_closed: 'No closed dates.',
    payment: 'How to pay (shown to clients)', pay_en: 'Payment details in English', pay_ur: 'Payment details in Urdu', saved: 'Settings saved.',
    no_hours: 'With no hours set, nobody can book.', bad_hours: 'Each set of hours needs a start before its end, and hours on one day must not overlap.',
  },
  ur: {
    title: 'ترتیبات', hours: 'ہفتہ وار اوقات (لاہور کا وقت)', closed_day: 'بند', add_hours: 'اوقات شامل کریں', from: 'سے', to: 'تک',
    copy_week: 'پیر کے اوقات منگل سے جمعہ پر لگائیں', slot: 'مشاورت کا دورانیہ (منٹ، 15 سے 120)', notice: 'کم از کم پیشگی اطلاع (گھنٹے، 0 سے 168)',
    ahead: 'کتنے دن پہلے تک بکنگ ہو سکتی ہے (1 سے 90)', closed: 'چھٹی کی تاریخیں', date: 'تاریخ', add_date: 'اس تاریخ کو بند رکھیں', no_closed: 'کوئی تاریخ بند نہیں۔',
    payment: 'ادائیگی کا طریقہ (مؤکل کو دکھایا جاتا ہے)', pay_en: 'ادائیگی کی تفصیل انگریزی میں', pay_ur: 'ادائیگی کی تفصیل اردو میں', saved: 'ترتیبات محفوظ ہو گئیں۔',
    no_hours: 'اوقات مقرر کیے بغیر کوئی بکنگ نہیں کر سکتا۔', bad_hours: 'ہر وقت کا آغاز اختتام سے پہلے ہو، اور ایک دن کے اوقات آپس میں نہ ٹکرائیں۔',
  },
});
const DAYS = [1, 2, 3, 4, 5, 6, 7];
const dayName = d => new Intl.DateTimeFormat(document.documentElement.lang === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'long', timeZone: 'UTC' })
  .format(new Date(Date.UTC(2024, 0, d))); // 1 January 2024 was a Monday

export default async function settings() {
  const { settings: now } = await api('GET', '/office/settings');
  const closed = new Set(now.closed_dates || []);
  const weekly = {};

  const range = (day, [from, to]) => {
    const time = (value, label) => el('input', { class: 'input', type: 'time', step: 300, value, 'aria-label': `${dayName(day)} ${label}`, dir: 'ltr' });
    const a = time(from, w('from')), b = time(to, w('to'));
    const row = el('div', { class: 'range' }, a, el('span', { text: '–' }), b, button(s('remove'), () => { row.remove(); note(day); }));
    return row;
  };
  const note = day => { weekly[day].note.hidden = weekly[day].box.children.length > 0; };
  const hours = DAYS.map(day => {
    const box = el('div', { class: 'hours-box' });
    const shut = el('span', { class: 'muted', text: w('closed_day') });
    weekly[day] = { box, note: shut };
    box.append(...(now.weekly?.[day] || []).map(r => range(day, r)));
    note(day);
    return el('div', { class: 'hours' }, el('div', { class: 'meta' }, el('strong', { text: dayName(day) }), shut), box,
      el('div', {}, button(w('add_hours'), () => { box.append(range(day, ['16:00', '19:00'])); note(day); })));
  });
  const read = day => [...weekly[day].box.children].map(row => [...row.querySelectorAll('input')].map(i => i.value.slice(0, 5)));

  const number = (id, label, value, min, max) => {
    const input = el('input', { id, type: 'number', inputmode: 'numeric', min, max, value, dir: 'ltr' });
    return { input, node: el('div', { class: 'field' }, el('label', { for: id, text: label }), input) };
  };
  const slot = number('set-slot', w('slot'), now.slot_minutes, 15, 120);
  const notice = number('set-notice', w('notice'), now.notice_hours, 0, 168);
  const ahead = number('set-ahead', w('ahead'), now.days_ahead, 1, 90);

  const chips = el('div', { class: 'btns' });
  const drawClosed = () => chips.replaceChildren(...(closed.size
    ? [...closed].sort().map(d => button(`${formatDate(d)} ×`, () => { closed.delete(d); drawClosed(); }))
    : [el('span', { class: 'muted', text: w('no_closed') })]));
  drawClosed();
  const when = el('input', { id: 'set-date', type: 'date', dir: 'ltr' });
  const addDate = () => { if (when.value) { closed.add(when.value); when.value = ''; drawClosed(); } };

  const area = (id, label, value, l) => {
    const input = el('textarea', { id, rows: 4, maxlength: 1000, lang: l, dir: l === 'ur' ? 'rtl' : 'ltr', value: value || '' });
    return { input, node: el('div', { class: 'field' }, el('label', { for: id, text: label }), input) };
  };
  const payEn = area('set-pay-en', w('pay_en'), now.payment_en, 'en');
  const payUr = area('set-pay-ur', w('pay_ur'), now.payment_ur, 'ur');

  const result = el('p', { role: 'status', hidden: true });
  const say = (text, tone) => { result.textContent = text; result.className = `notice ${tone}`; result.hidden = false; };
  const save = el('button', { type: 'submit', class: 'btn', text: s('save') });

  return [
    heading(w('title')),
    el('form', {
      novalidate: true, method: 'post',
      onsubmit: async e => {
        e.preventDefault();
        result.hidden = true;
        const week = {};
        for (const day of DAYS) {
          const list = read(day).sort((a, b) => a[0].localeCompare(b[0]));
          if (list.some(([a, b], i) => !a || !b || a >= b || (i && a < list[i - 1][1]))) return say(`${dayName(day)}: ${w('bad_hours')}`, 'error');
          if (list.length) week[day] = list;
        }
        save.disabled = true;
        try {
          await api('PUT', '/office/settings', { settings: {
            weekly: week, slot_minutes: Number(slot.input.value), notice_hours: Number(notice.input.value), days_ahead: Number(ahead.input.value),
            closed_dates: [...closed].sort(), payment_en: payEn.input.value, payment_ur: payUr.input.value,
          } });
          say(w('saved'), 'success');
        } catch (err) { say(errorText(err), 'error'); }
        save.disabled = false;
      },
    },
    el('section', {}, el('h2', { text: w('hours') }), el('p', { class: 'muted', text: w('no_hours') }), hours,
      button(w('copy_week'), () => {
        for (const day of [2, 3, 4, 5]) { weekly[day].box.replaceChildren(...read(1).map(r => range(day, r))); note(day); }
      })),
    slot.node, notice.node, ahead.node,
    el('section', {}, el('h2', { text: w('closed') }), chips,
      el('div', { class: 'field' }, el('label', { for: 'set-date', text: w('date') }), when), el('p', {}), button(w('add_date'), addDate)),
    el('section', {}, el('h2', { text: w('payment') }), el('div', { class: 'settings' }, payEn.node, payUr.node)),
    result, save),
    passwordPanel(),
  ];
}
