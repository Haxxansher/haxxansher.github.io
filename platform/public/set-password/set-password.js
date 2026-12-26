import { api, el, form, lang, page, t } from '/assets/app.js';

const s = t({
  en: {
    title: 'Choose your password', intro: 'Use at least 12 characters. A short sentence that only you know works well.',
    password: 'New password', again: 'Type the password again', submit: 'Save password', mismatch: 'The two passwords do not match.',
    setup: 'First-time office setup', setupIntro: 'This creates the first office account. If you were sent a link, open the full link from that message instead.',
    code: 'Setup code', name: 'Your name', login: 'Mobile number or email', create: 'Create office account', signin: 'Go to sign in',
  },
  ur: {
    title: 'اپنا پاس ورڈ بنائیں', intro: 'کم از کم 12 حروف رکھیں۔ کوئی مختصر جملہ جو صرف آپ جانتے ہوں، اچھا رہتا ہے۔',
    password: 'نیا پاس ورڈ', again: 'پاس ورڈ دوبارہ لکھیں', submit: 'پاس ورڈ محفوظ کریں', mismatch: 'دونوں پاس ورڈ ایک جیسے نہیں ہیں۔',
    setup: 'دفتر کا ابتدائی سیٹ اپ', setupIntro: 'اس سے دفتر کا پہلا اکاؤنٹ بنتا ہے۔ اگر آپ کو لنک بھیجا گیا تھا تو اسی پیغام سے پورا لنک کھولیں۔',
    code: 'سیٹ اپ کوڈ', name: 'آپ کا نام', login: 'موبائل نمبر یا ای میل', create: 'دفتر کا اکاؤنٹ بنائیں', signin: 'سائن ان پر جائیں',
  },
});

// The token leaves the address bar at once. It is kept with this history entry so that
// changing the language or reloading does not lose it.
const token = location.hash.slice(1) || history.state?.token || '';
if (location.hash) history.replaceState({ token }, '', location.pathname + location.search);
addEventListener('hashchange', () => location.reload());

const newPassword = [
  { name: 'password', label: s('password'), type: 'password', required: true, autocomplete: 'new-password', maxlength: 200 },
  { name: 'again', label: s('again'), type: 'password', required: true, autocomplete: 'new-password', maxlength: 200 },
];

const main = page({ title: token ? s('title') : s('setup') });
const mismatch = el('p', { class: 'notice error', role: 'alert', hidden: true, text: s('mismatch') });

// Checked here so that a mistake costs no try on the server.
function checkPasswords({ password, again }) {
  if (password.length < 12) throw Object.assign(new Error('password_short'), { code: 'password_short' });
  mismatch.hidden = password === again;
  return password === again;
}

async function finish(path, data) {
  const { user } = await api('POST', path, data);
  history.replaceState(null, '', location.href);
  location.assign(user.role === 'office' ? '/office/' : '/portal/');
}

const setForm = token
  ? form({
    fields: newPassword,
    submit: s('submit'),
    onsubmit: async v => { if (checkPasswords(v)) await finish('/set-password', { token, password: v.password }); },
  })
  : form({
    fields: [
      { name: 'code', label: s('code'), required: true, autocomplete: 'off', maxlength: 200 },
      { name: 'name', label: s('name'), required: true, autocomplete: 'name', maxlength: 120 },
      { name: 'login', label: s('login'), required: true, autocomplete: 'username', maxlength: 200 },
      ...newPassword,
    ],
    submit: s('create'),
    onsubmit: async v => {
      if (checkPasswords(v)) await finish('/setup', { code: v.code.trim(), name: v.name, login: v.login, password: v.password, lang });
    },
  });

for (const name of ['code', 'login']) {
  const input = setForm.elements.namedItem(name);
  if (!input) continue;
  input.dir = 'ltr';
  input.setAttribute('autocapitalize', 'none');
  input.setAttribute('spellcheck', 'false');
}
setForm.elements.namedItem('again').closest('.field').after(mismatch);
setForm.addEventListener('input', () => { mismatch.hidden = true; });

main.append(el('div', { class: 'wrap narrow' },
  el('h1', { text: token ? s('title') : s('setup') }),
  el('p', { text: token ? s('intro') : `${s('setupIntro')} ${s('intro')}` }),
  el('div', { class: 'panel' }, setForm),
  el('p', {}, el('a', { href: '/sign-in/', text: s('signin') }))));
