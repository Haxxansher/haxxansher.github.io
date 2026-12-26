// Shared helpers for every page of the client platform. No innerHTML anywhere: text is always text.

const KEY = 'lang';
const isLang = v => v === 'en' || v === 'ur';
const save = v => { try { localStorage.setItem(KEY, v); return true; } catch { return false; } };

export const lang = (() => {
  const asked = new URLSearchParams(location.search).get('lang');
  if (isLang(asked)) { save(asked); return asked; }
  try { const kept = localStorage.getItem(KEY); if (isLang(kept)) return kept; } catch { /* storage is off */ }
  return 'en';
})();

export function setLang(l) {
  if (!isLang(l)) return;
  const url = new URL(location.href);
  if (save(l)) url.searchParams.delete('lang'); else url.searchParams.set('lang', l);
  history.replaceState(history.state, '', url);
  location.reload();
}

export function t(dict) {
  return (key, vars) => String(dict[lang]?.[key] ?? dict.en?.[key] ?? key)
    .replace(/\{(\w+)\}/g, (all, name) => (vars && Object.hasOwn(vars, name) ? String(vars[name]) : all));
}

export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  const later = [];
  for (const [name, value] of Object.entries(props || {})) {
    if (value == null) continue;
    if (name === 'class') node.className = value;
    else if (name === 'text') node.textContent = value;
    else if (name === 'dataset') Object.assign(node.dataset, value);
    else if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === 'value') later.push(() => { node.value = value; });
    else if (value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  const add = child => {
    if (Array.isArray(child)) child.forEach(add);
    else if (child != null && child !== false) node.append(child);
  };
  children.forEach(add);
  later.forEach(set => set()); // a select needs its options before its value
  return node;
}

const failure = (code, status) => Object.assign(new Error(code), { code, status });

export async function api(method, path, data) {
  const options = { method, credentials: 'same-origin', headers: {} };
  if (data !== undefined) {
    const raw = data instanceof Uint8Array || data instanceof Blob;
    options.headers['Content-Type'] = raw ? 'application/octet-stream' : 'application/json';
    options.body = raw ? data : JSON.stringify(data);
  }
  let response, result;
  try { response = await fetch('/api' + path, options); } catch { throw failure('offline', 0); }
  try { result = await response.json(); } catch { if (response.ok) throw failure('server', response.status); }
  if (!response.ok) throw failure(result?.error || 'server', response.status);
  return result;
}

const ERRORS = t({
  en: {
    offline: 'We could not reach the office system. Check your internet connection and try again.',
    server: 'Something went wrong on our side. Please try again in a few minutes.',
    wrong: 'The mobile number, email or password is not correct.',
    too_many: 'Too many tries. Please wait a while and try again.',
    sign_in: 'Please sign in to continue.',
    office_only: 'Only the office can do this.',
    wrong_password: 'The current password is not correct.',
    password_short: 'Use a password of at least 12 characters.',
    link_expired: 'This link has expired or has already been used. Message the office for a new one.',
    invalid_login: 'Enter a valid mobile number or email address.',
    invalid: 'Please check what you entered and try again.',
    invalid_date: 'Please check the date.',
    not_found: 'We could not find that record.',
    setup_closed: 'First-time setup is not available. Check the setup code, or sign in if the office account already exists.',
    slot_taken: 'That time has just been taken. Please choose another.',
    file_type: 'This type of file cannot be uploaded.',
    file_size: 'This file is too large. The limit is 15 MB.',
    in_use: 'This is already in use, so it cannot be changed or removed.',
    other: 'That did not work. Please try again.',
  },
  ur: {
    offline: 'دفتر کے نظام سے رابطہ نہیں ہو سکا۔ اپنا انٹرنیٹ دیکھیں اور دوبارہ کوشش کریں۔',
    server: 'ہماری طرف سے کوئی خرابی ہوئی ہے۔ براہ کرم چند منٹ بعد دوبارہ کوشش کریں۔',
    wrong: 'موبائل نمبر، ای میل یا پاس ورڈ درست نہیں۔',
    too_many: 'بہت زیادہ کوششیں ہو چکی ہیں۔ کچھ دیر بعد دوبارہ کوشش کریں۔',
    sign_in: 'آگے بڑھنے کے لیے سائن ان کریں۔',
    office_only: 'یہ کام صرف دفتر کر سکتا ہے۔',
    wrong_password: 'موجودہ پاس ورڈ درست نہیں۔',
    password_short: 'پاس ورڈ کم از کم 12 حروف کا رکھیں۔',
    link_expired: 'اس لنک کی مدت ختم ہو چکی ہے یا یہ استعمال ہو چکا ہے۔ نئے لنک کے لیے دفتر کو پیغام بھیجیں۔',
    invalid_login: 'درست موبائل نمبر یا ای میل ایڈریس لکھیں۔',
    invalid: 'درج کی گئی معلومات دیکھ لیں اور دوبارہ کوشش کریں۔',
    invalid_date: 'تاریخ دوبارہ دیکھ لیں۔',
    not_found: 'یہ ریکارڈ نہیں ملا۔',
    setup_closed: 'ابتدائی سیٹ اپ دستیاب نہیں۔ سیٹ اپ کوڈ دیکھ لیں، یا دفتر کا اکاؤنٹ بن چکا ہو تو سائن ان کریں۔',
    slot_taken: 'یہ وقت ابھی کسی اور نے لے لیا ہے۔ کوئی دوسرا وقت چنیں۔',
    file_type: 'اس قسم کی فائل اپ لوڈ نہیں ہو سکتی۔',
    file_size: 'فائل بہت بڑی ہے۔ حد 15 ایم بی ہے۔',
    in_use: 'یہ پہلے سے استعمال میں ہے، اس لیے اسے تبدیل یا حذف نہیں کیا جا سکتا۔',
    other: 'یہ کام نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
  },
});

export function errorText(e) {
  const text = e?.code ? ERRORS(e.code) : '';
  return text && text !== e.code ? text : ERRORS('other');
}

const UI = t({
  en: {
    brand: 'Rai Hassan Raza Sher', role: 'Advocate High Court, Lahore', skip: 'Skip to content', menu: 'Main',
    out: 'Sign out', website: 'Website', privacy: 'Privacy', terms: 'Terms', footer: 'Footer',
    required: 'Please fill this in.', tick: 'Please tick this box.', check: 'Please check this.', choose: 'Choose',
    wait: 'Please wait…', cancel: 'Cancel',
  },
  ur: {
    brand: 'رائے حسن رضا شیر', role: 'ایڈووکیٹ ہائی کورٹ، لاہور', skip: 'اصل مواد پر جائیں', menu: 'مرکزی فہرست',
    out: 'سائن آؤٹ', website: 'ویب سائٹ', privacy: 'رازداری', terms: 'شرائط', footer: 'صفحے کے آخر کے لنکس',
    required: 'یہ خانہ پُر کریں۔', tick: 'اس خانے پر نشان لگائیں۔', check: 'اس خانے کو دوبارہ دیکھیں۔', choose: 'انتخاب کریں',
    wait: 'ذرا انتظار کریں…', cancel: 'منسوخ کریں',
  },
});

export function page({ title, nav, user } = {}) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  document.title = title ? `${title} | ${UI('brand')}` : UI('brand');
  const other = lang === 'ur' ? 'en' : 'ur';
  const main = el('main', { id: 'main', tabindex: '-1' });
  const signOut = async event => {
    event.target.disabled = true;
    try {
      await api('POST', '/sign-out');
      location.assign('/sign-in/');
    } catch (e) {
      event.target.disabled = false;
      main.prepend(el('div', { class: 'wrap' }, el('p', { class: 'notice error', role: 'alert', text: errorText(e) })));
    }
  };
  document.body.replaceChildren(
    el('a', { class: 'skip', href: '#main', text: UI('skip') }),
    el('header', { class: 'top' }, el('div', { class: 'wrap' },
      el('a', { class: 'brand', href: '/' }, UI('brand'), el('span', { text: UI('role') })),
      el('div', { class: 'tools' },
        el('button', { type: 'button', class: 'lang', lang: other, text: other === 'ur' ? 'اردو' : 'English', onclick: () => setLang(other) }),
        user && el('button', { type: 'button', class: 'btn line small', text: UI('out'), onclick: signOut })),
      nav?.length && el('nav', { class: 'links', 'aria-label': UI('menu') },
        nav.map(n => el('a', { href: n.href, text: n.label, 'aria-current': n.current ? 'page' : null }))))),
    main,
    el('footer', {}, el('div', { class: 'wrap' },
      el('nav', { 'aria-label': UI('footer') },
        el('a', { href: 'https://haxxansher.github.io/', text: UI('website') }),
        el('a', { href: '/privacy/', text: UI('privacy') }),
        el('a', { href: '/terms/', text: UI('terms') }),
        el('a', { href: 'tel:+923006886226', class: 'ltr', text: '+92 300 688 6226' })))),
  );
  // The back button can bring a signed-in page back from memory after sign-out: drop it and ask the server again.
  if (user) addEventListener('pageshow', e => { if (e.persisted) { document.body.replaceChildren(); location.reload(); } });
  return main;
}

const home = user => (user.role === 'office' ? '/office/' : '/portal/');

export async function requireUser(role) {
  const { user } = await api('GET', '/me');
  if (user && (!role || user.role === role)) return user;
  location.replace(user ? home(user) : '/sign-in/?next=' + encodeURIComponent(location.pathname + location.search));
  return new Promise(() => {});
}

let serial = 0;
const LTR = ['email', 'tel', 'password', 'number', 'date', 'datetime-local'];

export function form({ fields, submit, onsubmit, values = {} }) {
  const n = ++serial;
  const parts = fields.map(f => {
    const id = `f${n}-${f.name}`;
    const type = f.type || 'text';
    const start = values[f.name];
    const props = {
      id, name: f.name, required: f.required, maxlength: f.maxlength, autocomplete: f.autocomplete,
      min: f.min, max: f.max, dir: LTR.includes(type) ? 'ltr' : null,
    };
    let input;
    if (type === 'select') {
      const options = f.options || [];
      const blank = !options.some(([value]) => value === '') && el('option', { value: '', text: UI('choose') });
      input = el('select', { ...props, value: String(start ?? '') }, blank, options.map(([value, label]) => el('option', { value, text: label })));
    } else if (type === 'textarea') {
      input = el('textarea', { ...props, rows: f.rows || 4, value: start ?? '' });
    } else if (type === 'checkbox') {
      input = el('input', { ...props, type });
      input.checked = Boolean(start);
    } else {
      input = el('input', { ...props, type, value: start ?? '' });
    }
    const hint = f.hint && el('small', { id: `${id}-hint`, class: 'hint', text: f.hint });
    const error = el('small', { id: `${id}-error`, class: 'field-error', hidden: true });
    const describe = bad => {
      const ids = [hint && hint.id, bad && error.id].filter(Boolean).join(' ');
      if (ids) input.setAttribute('aria-describedby', ids); else input.removeAttribute('aria-describedby');
    };
    describe(false);
    const show = message => {
      error.textContent = message;
      error.hidden = !message;
      if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      describe(Boolean(message));
    };
    input.addEventListener('input', () => show(''));
    const label = el('label', { for: id, text: f.label });
    const node = type === 'checkbox'
      ? el('div', { class: 'field check' }, input, label, hint, error)
      : el('div', { class: 'field' }, label, input, hint, error);
    const problem = () => {
      const v = input.validity;
      const empty = f.required && (type === 'checkbox' ? !input.checked : !input.value.trim());
      if (empty) return type === 'checkbox' ? UI('tick') : UI('required');
      return v.valid ? '' : UI('check');
    };
    return { f, type, input, node, show, problem };
  });

  const alert = el('p', { class: 'notice error', role: 'alert', hidden: true });
  const button = el('button', { type: 'submit', class: 'btn', text: submit });
  let busy = false;
  return el('form', {
    novalidate: true,
    method: 'post', // if the script fails, nothing typed ends up in the address
    onsubmit: async event => {
      event.preventDefault();
      if (busy) return;
      alert.hidden = true;
      let first = null;
      for (const p of parts) {
        const message = p.problem();
        p.show(message);
        if (message) first ||= p.input;
      }
      if (first) return first.focus();
      const out = Object.fromEntries(parts.map(p => [p.f.name, p.type === 'checkbox' ? p.input.checked : p.input.value]));
      busy = true;
      button.disabled = true;
      button.textContent = UI('wait');
      try {
        await onsubmit(out);
      } catch (e) {
        if (!e?.code) console.error(e);
        alert.textContent = errorText(e);
        alert.hidden = false;
      } finally {
        busy = false;
        button.disabled = false;
        button.textContent = submit;
      }
    },
  }, parts.map(p => p.node), alert, button);
}

const PW = t({
  en: { title: 'Change password', now: 'Current password', next: 'New password (12 characters or more)', again: 'New password again', save: 'Change password', done: 'Password changed. Other devices have been signed out.', differ: 'The two new passwords do not match.' },
  ur: { title: 'پاس ورڈ تبدیل کریں', now: 'موجودہ پاس ورڈ', next: 'نیا پاس ورڈ (کم از کم 12 حروف)', again: 'نیا پاس ورڈ دوبارہ', save: 'پاس ورڈ تبدیل کریں', done: 'پاس ورڈ تبدیل ہو گیا۔ باقی آلات سے سائن آؤٹ کر دیا گیا ہے۔', differ: 'دونوں نئے پاس ورڈ ایک جیسے نہیں۔' },
});
// A closed section with the change-password form, for the portal and the office settings.
export function passwordPanel() {
  const note = el('p', { role: 'status', hidden: true });
  const say = (text, tone) => { note.textContent = text; note.className = `notice ${tone}`; note.hidden = false; };
  const box = el('details', { class: 'panel' }, el('summary', { text: PW('title') }));
  const field = (name, label, autocomplete) => ({ name, label, type: 'password', required: true, autocomplete, maxlength: 200 });
  const f = form({
    fields: [field('current', PW('now'), 'current-password'), field('password', PW('next'), 'new-password'), field('again', PW('again'), 'new-password')],
    submit: PW('save'),
    onsubmit: async v => {
      note.hidden = true;
      if (v.password !== v.again) return say(PW('differ'), 'error');
      await api('POST', '/password', { current: v.current, password: v.password });
      f.reset();
      say(PW('done'), 'success');
    },
  });
  box.append(f, note);
  return box;
}

export function confirmBox(message, yesLabel) {
  return new Promise(resolve => {
    const id = `confirm-${++serial}`;
    const close = answer => () => box.close(answer);
    const box = el('dialog', { 'aria-labelledby': id },
      el('p', { id, text: message }),
      el('div', { class: 'btns' },
        el('button', { type: 'button', class: 'btn', text: yesLabel, onclick: close('yes') }),
        el('button', { type: 'button', class: 'btn line', text: UI('cancel'), autofocus: true, onclick: close('no') })));
    box.addEventListener('close', () => { box.remove(); resolve(box.returnValue === 'yes'); });
    document.body.append(box);
    box.showModal();
  });
}

const LOCALE = lang === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB';
const format = (date, options) => (Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(LOCALE, options).format(date));

// A time of day. Urdu names the part of the day instead of AM and PM.
export function formatTime(iso, timeZone = 'Asia/Karachi') {
  const date = new Date(iso);
  if (lang !== 'ur') return format(date, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone });
  const clock = format(date, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  if (!clock) return '';
  const [h, m] = clock.split(':'), hour = Number(h);
  const part = hour < 4 || hour >= 19 ? 'رات' : hour < 12 ? 'صبح' : hour < 16 ? 'دوپہر' : 'شام';
  return `${part} ${hour % 12 || 12}:${m} بجے`;
}

export function formatDateTime(iso, timeZone = 'Asia/Karachi') {
  const day = iso && format(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', timeZone });
  return day ? `${day}${lang === 'ur' ? '،' : ','} ${formatTime(iso, timeZone)}` : '';
}

// A calendar date has no time zone: read it and print it in UTC so the day cannot move.
export function formatDate(day) {
  if (!day) return '';
  return format(new Date(`${String(day).slice(0, 10)}T00:00:00Z`), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function money(rupees) {
  if (rupees == null || rupees === '' || Number.isNaN(Number(rupees))) return '';
  const amount = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(Number(rupees));
  return lang === 'ur' ? `${amount} روپے` : `Rs ${amount}`;
}

export function whatsapp(phone, text) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (/^0\d{10}$/.test(digits)) digits = '92' + digits.slice(1);
  return `https://wa.me/${digits}${text ? '?text=' + encodeURIComponent(text) : ''}`;
}
