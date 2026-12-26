import { el, lang, page } from '/assets/app.js';

const TEXT = {
  en: { title: 'Page not found', body: 'This page does not exist, or it has moved.', home: 'Go to the start page' },
  ur: { title: 'صفحہ نہیں ملا', body: 'یہ صفحہ موجود نہیں، یا اس کا پتا بدل گیا ہے۔', home: 'ابتدائی صفحے پر جائیں' },
};
const order = lang === 'ur' ? ['ur', 'en'] : ['en', 'ur'];

page({ title: TEXT[lang].title }).append(el('div', { class: 'wrap narrow both' }, order.map((l, i) =>
  el('section', { lang: l, dir: l === 'ur' ? 'rtl' : 'ltr' },
    el(i ? 'h2' : 'h1', { text: TEXT[l].title }),
    el('p', { text: TEXT[l].body }),
    el('a', { class: i ? 'btn line' : 'btn', href: `/?lang=${l}`, text: TEXT[l].home })))));
