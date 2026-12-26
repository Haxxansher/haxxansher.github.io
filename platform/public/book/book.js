import { api, el, form, formatTime, lang, page, t, whatsapp } from '/assets/app.js';

const PHONE = '+923006886226';
const LAHORE = 'Asia/Karachi';

const s = t({
  en: {
    title: 'Book a consultation',
    intro: 'Choose a time and tell us briefly about your matter. The office checks every request before confirming it.',
    urgentHead: 'Is it urgent?',
    urgent: 'If someone has been arrested or detained, you are due to travel within days, or a hearing is soon, do not use this form. Call or WhatsApp +92 300 688 6226 now.',
    call: 'Call now', wa: 'WhatsApp', urgentText: 'Assalam-o-alaikum. I have an urgent matter.',
    loading: 'Loading the free times…',
    closed: 'Online booking is not open yet. Please message the office on WhatsApp to arrange a consultation.',
    closedText: 'Assalam-o-alaikum. I would like to arrange a consultation.',
    none: 'There are no free times to choose at the moment. Please message the office on WhatsApp.',
    retry: 'Try again', failed: 'We could not load the free times. Please try again, or message the office on WhatsApp.',
    matter: 'What is your matter about?',
    travel: 'Travel restriction or offloading', passport: 'Passport or visa', criminal: 'Criminal case or bail', property: 'Property or land',
    family: 'Family or guardianship', highcourt: 'High Court', other: 'Something else',
    mode: 'How would you like to meet?', online: 'Online', chambers: 'In chambers, in Lahore',
    pick: 'Choose a day and time', day: 'Day', time: 'Time', needTime: 'Please choose a time.',
    taken: 'That time has just been taken. What you typed is still here. Please choose another time.',
    sameZone: 'Times are shown in Lahore time. Your own time is the same.',
    twoZones: 'The first time is yours ({zone}). The time under it is in Lahore.',
    daysYours: 'Days are shown by your own calendar.',
    yours: 'your time', lahore: 'Lahore',
    name: 'Your name', phone: 'WhatsApp number', phoneHint: 'Outside Pakistan, start with + and your country code.',
    email: 'Email (optional)', place: 'City and country',
    otherParty: 'Name of the other side (person or organisation)',
    otherHint: 'The office needs this to check for a conflict of interest before accepting. Leave it empty if there is no other side.',
    summary: 'Your matter in a few lines',
    summaryHint: 'Please leave out identity card and passport numbers. Do not send documents yet.',
    consent: 'I agree to the {privacy} and the {terms}.', privacy: 'privacy notice', terms: 'terms',
    send: 'Send request',
    sent: 'Your request has been sent', ref: 'Your reference', asked: 'Time you asked for',
    next: 'What happens next',
    next1: 'The office checks your request and replies to you on WhatsApp.',
    next2: 'The consultation is not confirmed until the office confirms it.',
    follow: 'Message the office about this request', followText: 'Assalam-o-alaikum. My booking reference is {ref}.',
    home: 'Back to the start',
  },
  ur: {
    title: 'مشاورت کا وقت لیں',
    intro: 'وقت چنیں اور اپنے معاملے کے بارے میں مختصر بتائیں۔ دفتر ہر درخواست کو دیکھنے کے بعد ہی اس کی تصدیق کرتا ہے۔',
    urgentHead: 'کیا معاملہ فوری نوعیت کا ہے؟',
    urgent: 'اگر کسی کو گرفتار یا حراست میں لیا گیا ہو، چند دنوں میں سفر کرنا ہو، یا پیشی قریب ہو تو یہ فارم استعمال نہ کریں۔ ابھی \u2066+92\u00a0300\u00a0688\u00a06226\u2069 پر کال یا واٹس ایپ کریں۔',
    call: 'ابھی کال کریں', wa: 'واٹس ایپ', urgentText: 'السلام علیکم۔ مجھے ایک فوری معاملہ درپیش ہے۔',
    loading: 'خالی اوقات دیکھے جا رہے ہیں…',
    closed: 'آن لائن بکنگ ابھی شروع نہیں ہوئی۔ مشاورت کا وقت لینے کے لیے دفتر کو واٹس ایپ پر پیغام بھیجیں۔',
    closedText: 'السلام علیکم۔ میں مشاورت کا وقت لینا چاہتا ہوں۔',
    none: 'اس وقت کوئی خالی وقت دستیاب نہیں۔ دفتر کو واٹس ایپ پر پیغام بھیجیں۔',
    retry: 'دوبارہ کوشش کریں', failed: 'خالی اوقات لوڈ نہیں ہو سکے۔ دوبارہ کوشش کریں، یا دفتر کو واٹس ایپ پر پیغام بھیجیں۔',
    matter: 'آپ کا معاملہ کس بارے میں ہے؟',
    travel: 'سفری پابندی یا آف لوڈنگ', passport: 'پاسپورٹ یا ویزا', criminal: 'فوجداری مقدمہ یا ضمانت', property: 'جائیداد یا زمین',
    family: 'خاندانی معاملہ یا سرپرستی', highcourt: 'ہائی کورٹ', other: 'کوئی اور معاملہ',
    mode: 'ملاقات کیسے کرنا چاہیں گے؟', online: 'آن لائن', chambers: 'لاہور میں دفتر آ کر',
    pick: 'دن اور وقت چنیں', day: 'دن', time: 'وقت', needTime: 'براہ کرم وقت چنیں۔',
    taken: 'یہ وقت ابھی کسی اور نے لے لیا ہے۔ آپ کی لکھی ہوئی معلومات محفوظ ہیں۔ کوئی دوسرا وقت چنیں۔',
    sameZone: 'اوقات لاہور کے وقت کے مطابق ہیں۔ آپ کا وقت بھی یہی ہے۔',
    twoZones: 'پہلا وقت آپ کا ہے ({zone})۔ اس کے نیچے لاہور کا وقت ہے۔',
    daysYours: 'دن آپ کے اپنے کیلنڈر کے مطابق دکھائے گئے ہیں۔',
    yours: 'آپ کا وقت', lahore: 'لاہور',
    name: 'آپ کا نام', phone: 'واٹس ایپ نمبر', phoneHint: 'پاکستان سے باہر ہوں تو + اور ملک کا کوڈ پہلے لکھیں۔',
    email: 'ای میل (اختیاری)', place: 'شہر اور ملک',
    otherParty: 'فریقِ مخالف کا نام (شخص یا ادارہ)',
    otherHint: 'درخواست قبول کرنے سے پہلے دفتر کو دیکھنا ہوتا ہے کہ مفادات کا کوئی ٹکراؤ تو نہیں۔ کوئی فریقِ مخالف نہ ہو تو یہ خانہ خالی چھوڑ دیں۔',
    summary: 'اپنا معاملہ چند سطروں میں لکھیں',
    summaryHint: 'شناختی کارڈ یا پاسپورٹ نمبر نہ لکھیں۔ ابھی کوئی دستاویز نہ بھیجیں۔',
    consent: 'میں {privacy} اور {terms} سے اتفاق کرتا / کرتی ہوں۔', privacy: 'رازداری کی پالیسی', terms: 'شرائط',
    send: 'درخواست بھیجیں',
    sent: 'آپ کی درخواست بھیج دی گئی ہے', ref: 'آپ کا حوالہ نمبر', asked: 'آپ کا مانگا ہوا وقت',
    next: 'اب آگے کیا ہوگا',
    next1: 'دفتر آپ کی درخواست دیکھ کر واٹس ایپ پر جواب دے گا۔',
    next2: 'جب تک دفتر تصدیق نہ کرے، مشاورت طے شدہ نہ سمجھیں۔',
    follow: 'اس درخواست کے بارے میں دفتر کو پیغام بھیجیں', followText: 'السلام علیکم۔ میرا بکنگ حوالہ نمبر {ref} ہے۔',
    home: 'پہلے صفحے پر واپس جائیں',
  },
});

const zone = (() => {
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return z && z !== 'Etc/Unknown' && /^[A-Za-z]/.test(z) ? z : LAHORE;
})();
const LOCALE = lang === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB';
const formatter = (options, timeZone) => new Intl.DateTimeFormat(LOCALE, { ...options, timeZone });
// Kept left to right inside Urdu text, so it never reads as "AM 6:00".
const clock = (iso, tz) => formatTime(iso, tz);
const dayName = (iso, tz) => formatter({ weekday: 'long', day: 'numeric', month: 'long' }, tz).format(new Date(iso));
const stamp = (iso, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
const dayKey = iso => new Intl.DateTimeFormat('en-CA', { timeZone: zone, dateStyle: 'short' }).format(new Date(iso));
const differs = iso => stamp(iso, zone) !== stamp(iso, LAHORE);
const comma = lang === 'ur' ? '،' : ',';
const full = (iso, tz) => `${dayName(iso, tz)}${comma} ${clock(iso, tz)}`;
const zoneName = zone.split('/').pop().replace(/_/g, ' ');

const waButton = (label, message, cls = 'btn') => el('a', { class: cls, href: whatsapp(PHONE, message), rel: 'noopener', target: '_blank', text: label });

const main = page({ title: s('title') });
const area = el('div', {}, el('p', { class: 'muted', role: 'status', text: s('loading') }));
main.append(el('div', { class: 'wrap narrow' },
  el('div', { class: 'notice urgent' },
    el('p', {}, el('strong', { text: s('urgentHead') }), ' ', s('urgent')),
    el('div', { class: 'btns' },
      el('a', { class: 'btn small', href: `tel:${PHONE}`, text: s('call') }),
      waButton(s('wa'), s('urgentText'), 'btn line small'))),
  el('h1', { text: s('title') }),
  area));

// The day and time chooser. Times are grouped by the visitor's own calendar day.
function picker() {
  let times = [], chosen = null;
  const note = el('p', { class: 'hint' });
  const problem = el('p', { class: 'field-error', role: 'alert', hidden: true });
  const day = el('select', { id: 'day', onchange: () => { chosen = null; drawTimes(); } });
  const list = el('div', { class: 'times', role: 'group', 'aria-label': s('time') });
  const node = el('fieldset', { class: 'picker', tabindex: '-1' },
    el('legend', { text: s('pick') }), note,
    el('div', { class: 'field' }, el('label', { for: 'day', text: s('day') }), day),
    list, problem);

  const say = message => { problem.textContent = message; problem.hidden = !message; };

  function drawTimes() {
    list.replaceChildren(...times.filter(iso => dayKey(iso) === day.value).map(iso => {
      const other = differs(iso);
      // Lahore's day is named too when it is not the visitor's day.
      const lahoreDay = other && stamp(iso, LAHORE).slice(0, 10) !== stamp(iso, zone).slice(0, 10)
        ? formatter({ weekday: 'short' }, LAHORE).format(new Date(iso)) + ' ' : '';
      return el('button', {
        type: 'button', class: iso === chosen ? 'btn small' : 'btn line small', 'aria-pressed': String(iso === chosen),
        onclick: () => {
          chosen = iso;
          say('');
          drawTimes();
          list.querySelector('[aria-pressed=true]')?.focus();
        },
      }, el('span', { text: clock(iso, zone) }), other && el('small', { text: `${s('lahore')}: ${lahoreDay}${clock(iso, LAHORE)}` }));
    }));
  }

  function load(next) {
    times = next;
    chosen = null;
    const keep = day.value;
    const days = [...new Map(times.map(iso => [dayKey(iso), iso]))];
    day.replaceChildren(...days.map(([key, iso]) => el('option', { value: key, text: dayName(iso, zone) })));
    if (days.some(([key]) => key === keep)) day.value = keep;
    note.textContent = times.some(differs) ? `${s('twoZones', { zone: zoneName })} ${s('daysYours')}` : s('sameZone');
    drawTimes();
  }
  return { node, load, say, chosen: () => chosen };
}

function done(reference, iso) {
  const heading = el('h2', { tabindex: '-1', text: s('sent') });
  area.replaceChildren(el('div', { class: 'panel' }, heading,
    el('dl', {},
      el('div', {}, el('dt', { text: s('ref') }), el('dd', {}, el('span', { class: 'ltr', text: reference }))),
      el('div', {}, el('dt', { text: s('asked') }), el('dd', {},
        full(iso, zone),
        differs(iso) && el('div', { class: 'muted', text: `${s('lahore')}: ${full(iso, LAHORE)}` })))),
    el('h3', { text: s('next') }),
    el('p', { text: s('next1') }),
    el('p', {}, el('strong', { text: s('next2') })),
    el('div', { class: 'btns' },
      waButton(s('follow'), s('followText', { ref: reference })),
      el('a', { class: 'btn line', href: '/', text: s('home') }))));
  heading.focus();
  heading.scrollIntoView({ block: 'center' });
}

const unavailable = message => area.replaceChildren(el('div', { class: 'panel' },
  el('p', { text: message }), waButton(s('wa'), s('closedText'))));

function show(times) {
  const when = picker();
  const booking = form({
    fields: [
      { name: 'matter', label: s('matter'), type: 'select', required: true,
        options: ['travel', 'passport', 'criminal', 'property', 'family', 'highcourt', 'other'].map(v => [v, s(v)]) },
      { name: 'mode', label: s('mode'), type: 'select', required: true, options: [['online', s('online')], ['chambers', s('chambers')]] },
      { name: 'name', label: s('name'), required: true, autocomplete: 'name', maxlength: 120 },
      { name: 'phone', label: s('phone'), type: 'tel', required: true, autocomplete: 'tel', maxlength: 30, hint: s('phoneHint') },
      { name: 'email', label: s('email'), type: 'email', autocomplete: 'email', maxlength: 200 },
      { name: 'place', label: s('place'), required: true, maxlength: 200 },
      { name: 'other_party', label: s('otherParty'), maxlength: 200, hint: s('otherHint') },
      { name: 'summary', label: s('summary'), type: 'textarea', required: true, maxlength: 2000, rows: 5, hint: s('summaryHint') },
      { name: 'consent', label: s('consent'), type: 'checkbox', required: true },
    ],
    submit: s('send'),
    onsubmit: async ({ consent, ...values }) => {
      const starts_at = when.chosen();
      if (!starts_at) {
        when.say(s('needTime'));
        when.node.focus();
        return;
      }
      try {
        const { reference } = await api('POST', '/bookings', { ...values, starts_at, timezone: zone, lang });
        done(reference, starts_at);
      } catch (e) {
        if (e.code !== 'slot_taken') throw e;
        // The form stays as it is; only the times are fetched again.
        const fresh = await api('GET', '/slots');
        if (!fresh.open || !fresh.times.length) return unavailable(s(fresh.open ? 'none' : 'closed'));
        when.load(fresh.times);
        when.say(s('taken'));
        when.node.focus();
      }
    },
  });
  // The chooser sits after "how would you like to meet".
  booking.children[1].after(when.node);

  // The consent line carries the two links. They open in a new tab so nothing typed is lost.
  const link = (href, text) => el('a', { href, text, target: '_blank', rel: 'noopener' });
  const links = { '{privacy}': link('/privacy/', s('privacy')), '{terms}': link('/terms/', s('terms')) };
  booking.querySelector('[name=consent] + label').replaceChildren(...s('consent').split(/(\{privacy\}|\{terms\})/).map(part => links[part] || part));

  when.load(times);
  area.replaceChildren(el('p', { text: s('intro') }), el('div', { class: 'panel' }, booking));
}

async function start() {
  try {
    const { open, times } = await api('GET', '/slots');
    if (!open) return unavailable(s('closed'));
    if (!times.length) return unavailable(s('none'));
    show(times);
  } catch {
    area.replaceChildren(el('div', { class: 'panel' },
      el('p', { class: 'notice error', role: 'alert', text: s('failed') }),
      el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn', text: s('retry'), onclick: start }), waButton(s('wa'), s('closedText'), 'btn line'))));
  }
}
start();
