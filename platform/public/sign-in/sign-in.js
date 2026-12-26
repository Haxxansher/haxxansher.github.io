import { api, el, form, page, t } from '/assets/app.js';

const s = t({
  en: {
    title: 'Sign in', login: 'Mobile number or email', password: 'Password', submit: 'Sign in',
    help: 'Forgotten your password? Message the office on WhatsApp for a new link.',
  },
  ur: {
    title: 'سائن ان', login: 'موبائل نمبر یا ای میل', password: 'پاس ورڈ', submit: 'سائن ان کریں',
    help: 'پاس ورڈ بھول گئے ہیں؟ نئے لنک کے لیے دفتر کو واٹس ایپ پر پیغام بھیجیں۔',
  },
});

// Only a path on this site is followed. Anything else goes to the person's own home.
function destination(user) {
  const next = new URLSearchParams(location.search).get('next');
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) {
    try {
      const url = new URL(next, location.origin);
      if (url.origin === location.origin) return url.href;
    } catch { /* not an address */ }
  }
  return user.role === 'office' ? '/office/' : '/portal/';
}

const signIn = form({
  fields: [
    { name: 'login', label: s('login'), required: true, autocomplete: 'username', maxlength: 200 },
    { name: 'password', label: s('password'), type: 'password', required: true, autocomplete: 'current-password', maxlength: 200 },
  ],
  submit: s('submit'),
  onsubmit: async ({ login, password }) => {
    const { user } = await api('POST', '/sign-in', { login, password });
    location.assign(destination(user));
  },
});
const login = signIn.elements.namedItem('login');
login.dir = 'ltr';
login.setAttribute('autocapitalize', 'none');
login.setAttribute('spellcheck', 'false');

page({ title: s('title') }).append(el('div', { class: 'wrap narrow' },
  el('h1', { text: s('title') }),
  el('div', { class: 'panel' }, signIn),
  el('p', {}, el('a', { href: 'https://wa.me/923006886226', text: s('help') }))));
