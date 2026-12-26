// The office dashboard. The section is kept in the address: #today, #cases/<id> and so on.
import { el, errorText, page, requireUser, t } from '/assets/app.js';
import { app, button, s } from './common.js';
import today from './today.js';
import bookings from './bookings.js';
import clients from './clients.js';
import cases from './cases.js';
import fees from './fees.js';
import leads from './leads.js';
import settings from './settings.js';
import activity from './activity.js';

const names = t({
  en: { office: 'Office', today: 'Today', bookings: 'Bookings', clients: 'Clients', cases: 'Cases', fees: 'Fees', leads: 'Leads', settings: 'Settings', activity: 'Activity' },
  ur: { office: 'دفتر', today: 'آج', bookings: 'بکنگ', clients: 'مؤکل', cases: 'مقدمات', fees: 'فیس', leads: 'لیڈز', settings: 'ترتیبات', activity: 'سرگرمی' },
});
const SECTIONS = { today, bookings, clients, cases, fees, leads, settings, activity };

const user = await requireUser('office');
const main = page({ title: names('office'), user, nav: Object.keys(SECTIONS).map(k => ({ href: `#${k}`, label: names(k) })) });
const body = el('div', { class: 'wrap' });
main.append(body);

let turn = 0;
async function show(keep = false) {
  const [asked, id] = location.hash.slice(1).split('/');
  const key = Object.hasOwn(SECTIONS, asked) ? asked : 'today';
  const mine = ++turn;
  for (const a of document.querySelectorAll('nav.links a')) {
    if (a.getAttribute('href') === `#${key}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = `${names(key)} | ${names('office')}`;
  if (!keep) body.replaceChildren(el('p', { class: 'muted', role: 'status', text: s('loading') }));
  let content;
  try {
    content = await SECTIONS[key](id);
  } catch (e) {
    if (e?.code === 'sign_in') return location.replace('/sign-in/?next=/office/');
    if (!e?.code) console.error(e);
    content = el('div', {}, el('p', { class: 'notice error', role: 'alert', text: errorText(e) }), button(s('retry'), () => show()));
  }
  if (mine !== turn) return;
  const y = window.scrollY;
  body.replaceChildren(el('div', {}, content));
  window.scrollTo(0, keep ? y : 0);
}
app.refresh = () => show(true);
window.addEventListener('hashchange', () => {
  for (const d of document.querySelectorAll('dialog')) d.remove();
  show();
});
show();
