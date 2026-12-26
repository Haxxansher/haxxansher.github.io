import { el, lang, page } from '/assets/app.js';

// Kept left to right inside Urdu text.
const PHONE = '\u2066+92\u00a0300\u00a0688\u00a06226\u2069';

// Each section is a heading, then paragraphs (text) and lists (arrays).
const TEXT = {
  en: {
    title: 'Client terms',
    intro: 'Please read these terms before you send a request or use your account.',
    sections: [
      ['A request is not an appointment',
        'Sending a request does not book an appointment and does not make you a client. The office first checks for a conflict of interest. It may accept or decline a request.'],
      ['Acceptance, fee and scope',
        'Whether the office takes your matter, the fee, and what work is included are agreed with you directly. A consultation is confirmed only when the office confirms it.'],
      ['Payment',
        ['Payment is by bank or account transfer only.',
          'After paying, upload the receipt. The payment counts as received only after the office has checked it.',
          `Before you pay, confirm the account details with the office on ${PHONE}.`,
          'Never pay into details sent to you by anyone else, even if they use the office’s name.']],
      ['No promise of a result',
        'The office cannot promise any result in a case or application.'],
      ['Urgent matters',
        `Do not rely on this platform for anything urgent, such as an arrest, detention, travel within days or a hearing that is close. Call ${PHONE}.`],
      ['Your sign-in',
        'Your sign-in link and password are only for you. Do not forward or share them. If you think someone else has them, tell the office at once.'],
      ['Uploading documents',
        'Upload only documents that you have the right to share and that relate to your matter. Check that you have chosen the right file.'],
      ['Hearing dates',
        'Courts can change dates. Dates and reminders shown here may be out of date, and a reminder may not reach you. Confirm with the office before you rely on a date.'],
      ['General information',
        'Information on the website and this platform is general. It is not advice on your own case.'],
    ],
    other: 'Read the privacy notice',
  },
  ur: {
    title: 'شرائط',
    intro: 'درخواست بھیجنے یا اپنا اکاؤنٹ استعمال کرنے سے پہلے یہ شرائط پڑھ لیں۔',
    sections: [
      ['درخواست بھیجنا وقت طے ہونا نہیں',
        'درخواست بھیجنے سے نہ ملاقات کا وقت طے ہوتا ہے اور نہ آپ دفتر کے کلائنٹ بنتے ہیں۔ دفتر پہلے دیکھتا ہے کہ مفادات کا کوئی ٹکراؤ تو نہیں۔ دفتر درخواست قبول بھی کر سکتا ہے اور معذرت بھی۔'],
      ['قبولیت، فیس اور کام کی حد',
        'دفتر آپ کا معاملہ لے گا یا نہیں، فیس کتنی ہوگی اور کون سا کام شامل ہوگا، یہ آپ سے براہِ راست طے کیا جاتا ہے۔ مشاورت اسی وقت طے شدہ ہوتی ہے جب دفتر اس کی تصدیق کرے۔'],
      ['ادائیگی',
        ['ادائیگی صرف بینک یا اکاؤنٹ ٹرانسفر کے ذریعے ہوتی ہے۔',
          'ادائیگی کے بعد رسید اپ لوڈ کریں۔ دفتر کی جانچ کے بعد ہی ادائیگی وصول شدہ سمجھی جاتی ہے۔',
          `رقم بھیجنے سے پہلے دفتر کے نمبر ${PHONE} پر اکاؤنٹ کی تفصیل کی تصدیق کر لیں۔`,
          'کسی اور کی بھیجی ہوئی اکاؤنٹ تفصیل پر ہرگز رقم نہ بھیجیں، چاہے وہ دفتر کا نام ہی استعمال کرے۔']],
      ['نتیجے کی کوئی ضمانت نہیں',
        'دفتر کسی مقدمے یا درخواست کے نتیجے کا وعدہ نہیں کر سکتا۔'],
      ['فوری معاملات',
        `فوری معاملے، مثلاً گرفتاری، حراست، چند دنوں میں سفر یا قریب کی پیشی، کے لیے اس پلیٹ فارم پر انحصار نہ کریں۔ ${PHONE} پر کال کریں۔`],
      ['آپ کا سائن ان',
        'سائن ان کا لنک اور پاس ورڈ صرف آپ کے لیے ہیں۔ انہیں کسی کو نہ بھیجیں اور نہ بتائیں۔ اگر شک ہو کہ کسی اور کے پاس پہنچ گئے ہیں تو فوراً دفتر کو بتائیں۔'],
      ['دستاویزات اپ لوڈ کرنا',
        'صرف وہ دستاویزات اپ لوڈ کریں جنہیں دینے کا آپ کو حق ہو اور جن کا تعلق آپ کے معاملے سے ہو۔ دیکھ لیں کہ درست فائل چنی ہے۔'],
      ['پیشی کی تاریخیں',
        'عدالت تاریخ بدل سکتی ہے۔ یہاں دکھائی گئی تاریخ یا یاد دہانی پرانی ہو سکتی ہے، اور ممکن ہے یاد دہانی آپ تک نہ پہنچے۔ کسی تاریخ پر انحصار کرنے سے پہلے دفتر سے تصدیق کر لیں۔'],
      ['عمومی معلومات',
        'ویب سائٹ اور اس پلیٹ فارم پر دی گئی معلومات عمومی ہیں۔ یہ آپ کے اپنے مقدمے پر قانونی مشورہ نہیں۔'],
    ],
    other: 'رازداری کی پالیسی پڑھیں',
  },
};

const s = TEXT[lang];
const block = b => (Array.isArray(b) ? el('ul', {}, b.map(text => el('li', { text }))) : el('p', { text: b }));

page({ title: s.title }).append(el('div', { class: 'wrap narrow' },
  el('h1', { text: s.title }),
  el('p', { text: s.intro }),
  s.sections.map(([heading, ...blocks]) => el('section', {}, el('h2', { text: heading }), blocks.map(block))),
  el('p', {}, el('a', { href: '/privacy/', text: s.other }))));
