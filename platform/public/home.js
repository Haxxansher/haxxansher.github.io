import { el, page, t } from '/assets/app.js';

const s = t({
  en: {
    title: 'Client services', intro: 'Ask for a consultation, or sign in to follow your matter with the office.',
    book: 'Book a consultation', signin: 'Client sign-in', back: 'Back to the website',
  },
  ur: {
    title: 'مؤکلین کے لیے سہولت', intro: 'مشاورت کی درخواست دیں، یا سائن ان کر کے دفتر میں اپنے معاملے کی پیش رفت دیکھیں۔',
    book: 'مشاورت کا وقت لیں', signin: 'مؤکل سائن ان', back: 'ویب سائٹ پر واپس جائیں',
  },
});

page({ title: s('title') }).append(
  el('section', { class: 'hero' }, el('div', { class: 'wrap' }, el('h1', { text: s('title') }), el('p', { text: s('intro') }))),
  el('div', { class: 'wrap' }, el('nav', { class: 'choices', 'aria-label': s('title') },
    el('a', { class: 'btn', href: '/book/', text: s('book') }),
    el('a', { class: 'btn line', href: '/sign-in/', text: s('signin') }),
    el('a', { class: 'btn line', href: 'https://haxxansher.github.io/', text: s('back') }))),
);
