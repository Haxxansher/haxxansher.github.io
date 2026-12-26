// The client's own page. Every list comes from a route that returns only their records.
import { api, el, errorText, formatDate, formatDateTime, lang, money, page, passwordPanel, requireUser, t, whatsapp } from '/assets/app.js';
import { filePicker } from '/assets/upload.js';

const OFFICE = '+923006886226';
const s = t({
  en: {
    title: 'Your portal', hello: 'Assalam o alaikum, {name}',
    next: 'Next date', hearing: 'Court hearing', consultation: 'Consultation', today: 'Today', tomorrow: 'Tomorrow',
    noNext: 'No hearing or consultation is scheduled at the moment. A new date will show here once it is added.',
    fees: 'Fees', noFees: 'There is nothing to pay at the moment.', due: 'Due', submitted: 'Receipt sent, being checked', paid: 'Paid',
    howTo: 'How to pay', noHow: 'Please message the office on WhatsApp for payment details.', note: 'Note from the office',
    receipt: 'Upload receipt', receiptAgain: 'Send a different receipt', seeReceipt: 'Download the receipt you sent', paidList: 'Paid fees', paidOn: 'Paid on {date}',
    cases: 'Your cases', caseName: 'Case', noCases: 'No case has been added to your account yet.', open: 'Open', closed: 'Closed',
    stage: 'Stage', court: 'Court', caseNo: 'Case number', hearingDate: 'Next hearing', hearingNote: 'Hearing note', notSet: 'Not set yet',
    updates: 'Updates', noUpdates: 'No updates yet.', caseDocs: 'Documents in this case', addToCase: 'Upload a document for this case',
    docs: 'Your documents', noDocs: 'No documents yet. You can send PDF files or clear photos of papers.', addDoc: 'Upload a document',
    download: 'Download', receiptKind: 'Receipt', fromYou: 'Sent by you', fromOffice: 'From the office', fileHint: 'PDF, JPG or PNG, up to 15 MB.',
    consults: 'Your consultations', noConsults: 'You have no consultations yet.', book: 'Book a consultation',
    yourTime: 'Your time', lahore: 'Lahore time', online: 'Online', chambers: 'At chambers', reference: 'Reference',
    requested: 'Waiting for the office', accepted: 'Accepted, fee pending', confirmed: 'Confirmed', done: 'Completed', cancelled: 'Cancelled',
    travel: 'Travel', passport: 'Passport', criminal: 'Criminal', property: 'Property', family: 'Family', highcourt: 'High Court', other: 'Other',
    wa: 'Message the office on WhatsApp', waText: 'Assalam o alaikum, this is {name}. I have a question about my matter.',
    loading: 'Loading…', retry: 'Try again',
  },
  ur: {
    title: 'آپ کا پورٹل', hello: 'السلام علیکم، {name}',
    next: 'اگلی تاریخ', hearing: 'عدالتی پیشی', consultation: 'مشاورت', today: 'آج', tomorrow: 'کل',
    noNext: 'فی الحال کوئی پیشی یا مشاورت طے نہیں۔ نئی تاریخ درج ہونے پر یہاں نظر آئے گی۔',
    fees: 'فیس', noFees: 'فی الحال کوئی ادائیگی باقی نہیں۔', due: 'واجب الادا', submitted: 'رسید موصول، جانچ جاری ہے', paid: 'ادا شدہ',
    howTo: 'ادائیگی کا طریقہ', noHow: 'ادائیگی کی تفصیل کے لیے دفتر کو واٹس ایپ پر پیغام بھیجیں۔', note: 'دفتر کا نوٹ',
    receipt: 'رسید اپ لوڈ کریں', receiptAgain: 'دوسری رسید بھیجیں', seeReceipt: 'بھیجی ہوئی رسید ڈاؤن لوڈ کریں', paidList: 'ادا شدہ فیس', paidOn: 'ادائیگی کی تاریخ: {date}',
    cases: 'آپ کے مقدمات', caseName: 'مقدمہ', noCases: 'ابھی آپ کے اکاؤنٹ میں کوئی مقدمہ درج نہیں ہوا۔', open: 'زیر کارروائی', closed: 'بند',
    stage: 'مرحلہ', court: 'عدالت', caseNo: 'مقدمہ نمبر', hearingDate: 'اگلی پیشی', hearingNote: 'پیشی سے متعلق ہدایت', notSet: 'ابھی طے نہیں',
    updates: 'تازہ صورتحال', noUpdates: 'ابھی کوئی نئی اطلاع نہیں۔', caseDocs: 'اس مقدمے کی دستاویزات', addToCase: 'اس مقدمے کی دستاویز اپ لوڈ کریں',
    docs: 'آپ کی دستاویزات', noDocs: 'ابھی کوئی دستاویز موجود نہیں۔ آپ پی ڈی ایف فائل یا کاغذات کی صاف تصویر بھیج سکتے ہیں۔', addDoc: 'دستاویز اپ لوڈ کریں',
    download: 'ڈاؤن لوڈ کریں', receiptKind: 'رسید', fromYou: 'آپ نے بھیجی', fromOffice: 'دفتر کی طرف سے', fileHint: 'پی ڈی ایف، JPG یا PNG، زیادہ سے زیادہ 15 ایم بی۔',
    consults: 'آپ کی مشاورتیں', noConsults: 'ابھی کوئی مشاورت درج نہیں۔', book: 'مشاورت کا وقت لیں',
    yourTime: 'آپ کا وقت', lahore: 'لاہور کا وقت', online: 'آن لائن', chambers: 'چیمبر میں', reference: 'حوالہ نمبر',
    requested: 'دفتر کے جواب کا انتظار ہے', accepted: 'منظور، فیس باقی ہے', confirmed: 'طے شدہ', done: 'مکمل', cancelled: 'منسوخ',
    travel: 'سفری معاملہ', passport: 'پاسپورٹ', criminal: 'فوجداری', property: 'جائیداد', family: 'خاندانی معاملہ', highcourt: 'ہائی کورٹ', other: 'دیگر',
    wa: 'دفتر کو واٹس ایپ پر پیغام بھیجیں', waText: 'السلام علیکم، میں {name} ہوں۔ مجھے اپنے معاملے کے بارے میں کچھ پوچھنا ہے۔',
    loading: 'معلومات لائی جا رہی ہیں…', retry: 'دوبارہ کوشش کریں',
  },
});

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi';
const lahoreDay = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const TONE = { due: 'warn', submitted: 'info', paid: 'good', requested: 'warn', accepted: 'warn', confirmed: 'good', done: '', cancelled: 'bad' };
const tag = status => el('span', { class: `tag ${TONE[status] ?? ''}`, text: s(status) });
const empty = (...children) => el('div', { class: 'empty' }, ...children);
const typed = (name, value) => el(name, { class: 'lines', dir: 'auto', text: value });
const facts = pairs => el('dl', {}, pairs.filter(([, v]) => v).map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', {}, v))));
const download = (id, label, name) => el('a', { class: 'btn line small', href: `/api/documents/${id}/file`, download: true, 'aria-label': name ? `${label}: ${name}` : null, text: label });
const times = iso => [
  zone === 'Asia/Karachi' ? null : [s('yourTime'), formatDateTime(iso, zone)],
  [s('lahore'), formatDateTime(iso, 'Asia/Karachi')],
].filter(Boolean);

async function get(path) {
  try { return await api('GET', path); } catch (e) {
    if (e.code === 'sign_in') { location.replace('/sign-in/?next=%2Fportal%2F'); return new Promise(() => {}); }
    throw e;
  }
}

// One part of the page. A failure here leaves the rest usable.
function section(key, render) {
  const body = el('div', {}, el('p', { class: 'muted', text: s('loading') }));
  const node = el('section', { 'aria-labelledby': `h-${key}` }, el('h2', { id: `h-${key}`, text: s(key) }), body);
  const load = async () => {
    try {
      body.replaceChildren(...[await render()].flat(Infinity).filter(Boolean));
    } catch (e) {
      if (!e?.code) console.error(e);
      body.replaceChildren(el('p', { class: 'notice error', role: 'alert', text: errorText(e) }),
        el('button', { type: 'button', class: 'btn line small', text: s('retry'), onclick: load }));
    }
  };
  return { node, load };
}

const documentRow = d => el('li', { class: 'row' },
  el('div', { class: 'info' },
    el('b', { class: 'name', dir: 'auto', text: d.name }),
    el('span', { class: 'muted', text: [formatDate(lahoreDay(new Date(d.created_at))), d.mine ? s('fromYou') : s('fromOffice'), d.kind === 'receipt' ? s('receiptKind') : ''].filter(Boolean).join(' · ') })),
  download(d.id, s('download'), d.name));
const documentList = list => el('ul', { class: 'list' }, list.map(documentRow));

async function start() {
  const user = await requireUser('client');
  const main = page({ title: s('title'), user });
  // If the office has ended this session, the very next tap (a download link too) leads to sign-in.
  main.addEventListener('click', async e => {
    if (!e.target.closest('a, button, summary')) return;
    const answer = await api('GET', '/me').catch(() => null);
    if (answer && !answer.user) location.replace('/sign-in/?next=%2Fportal%2F');
  }, true);

  // Shared between the sections, so each list is asked for once per refresh.
  const cache = {};
  const fetchOnce = path => (cache[path] ||= get(path).catch(e => { delete cache[path]; throw e; }));
  const forget = (...paths) => paths.forEach(p => delete cache[p]);

  const next = section('next', async () => {
    const [{ cases }, { bookings }] = await Promise.all([fetchOnce('/cases'), fetchOnce('/bookings')]);
    const today = lahoreDay(new Date()), tomorrow = lahoreDay(new Date(Date.now() + 864e5));
    const items = [
      ...cases.filter(c => c.status === 'open' && c.next_hearing >= today).map(c => ({ day: c.next_hearing, sort: c.next_hearing, hearing: c })),
      ...bookings.filter(b => ['accepted', 'confirmed'].includes(b.status) && new Date(b.starts_at) > new Date(Date.now() - 36e5))
        .map(b => ({ day: lahoreDay(new Date(b.starts_at)), sort: `${lahoreDay(new Date(b.starts_at))}T${b.starts_at}`, booking: b })),
    ].sort((a, b) => a.sort.localeCompare(b.sort));
    const first = items[0];
    if (!first) return empty(el('p', { text: s('noNext') }));
    const soon = first.day === today ? s('today') : first.day === tomorrow ? s('tomorrow') : '';
    const { hearing: h, booking: b } = first;
    return el('div', { class: 'panel next' },
      el('div', { class: 'head' }, el('b', { text: s(h ? 'hearing' : 'consultation') }), soon && el('span', { class: 'tag warn', text: soon })),
      h ? [
        el('p', { class: 'when', text: formatDate(h.next_hearing) }),
        facts([[s('caseName'), typed('span', h.title)], [s('court'), h.court && typed('span', h.court)], [s('caseNo'), h.case_no && el('span', { class: 'ltr', text: h.case_no })], [s('hearingNote'), h.hearing_note && typed('span', h.hearing_note)]]),
      ] : [
        el('p', { class: 'when', text: formatDateTime(b.starts_at, zone) }),
        facts([...times(b.starts_at), [s('consultation'), `${s(b.mode)} · ${s(b.matter)}`]]),
        tag(b.status),
      ]);
  });

  const fees = section('fees', async () => {
    const { payments } = await fetchOnce('/payments');
    const owing = payments.filter(p => p.status === 'due' || p.status === 'submitted');
    const settled = payments.filter(p => p.status === 'paid');
    let how = '';
    if (owing.length) {
      const d = await fetchOnce('/payment-details');
      how = (lang === 'ur' ? d.payment_ur || d.payment_en : d.payment_en || d.payment_ur) || '';
    }
    const feeHead = p => [
      el('div', { class: 'head' }, el('span', { class: 'amount', text: money(p.amount) }), tag(p.status)),
      typed('p', p.description),
    ];
    return [
      !owing.length && empty(el('p', { text: s('noFees') })),
      owing.length && el('div', { class: 'panel' }, el('h3', { text: s('howTo') }), how ? typed('p', how) : el('p', { text: s('noHow') })),
      owing.map(p => el('article', { class: 'panel' },
        feeHead(p),
        p.note && el('div', { class: `notice${p.status === 'due' ? ' error' : ''}` }, el('b', { text: s('note') }), typed('p', p.note)),
        p.receipt_id && el('p', {}, el('a', { href: `/api/documents/${p.receipt_id}/file`, download: true, text: s('seeReceipt') })),
        filePicker({
          label: s(p.status === 'due' ? 'receipt' : 'receiptAgain'), kind: 'receipt',
          ondone: async doc => {
            forget('/documents');
            await api('POST', `/payments/${p.id}/receipt`, { document_id: doc.id });
            forget('/payments');
            await Promise.all([fees.load(), documents.load()]);
          },
        }),
        el('p', { class: 'hint', text: s('fileHint') }))),
      settled.length && el('details', { class: 'more' }, el('summary', { text: `${s('paidList')} (${settled.length})` }),
        el('ul', { class: 'list' }, settled.map(p => el('li', { class: 'row' },
          el('div', { class: 'info' }, typed('b', p.description), p.paid_at && el('span', { class: 'muted', text: s('paidOn', { date: formatDate(lahoreDay(new Date(p.paid_at))) }) }), p.note && typed('span', p.note)),
          el('span', { text: money(p.amount) }), tag('paid'))))),
    ];
  });

  function caseCard(c) {
    const inside = el('div', {});
    const files = el('div', {});
    const showFiles = list => files.replaceChildren(...(list.length ? [documentList(list)] : []));
    const load = async () => {
      inside.replaceChildren(el('p', { class: 'muted', text: s('loading') }));
      try {
        const data = await get(`/cases/${c.id}`);
        const k = data.case;
        showFiles(data.documents);
        inside.replaceChildren(
          facts([
            [s('stage'), k.stage && typed('span', k.stage)], [s('court'), k.court && typed('span', k.court)],
            [s('caseNo'), k.case_no && el('span', { class: 'ltr', text: k.case_no })],
            [s('hearingDate'), k.next_hearing ? formatDate(k.next_hearing) : s('notSet')],
            [s('hearingNote'), k.hearing_note && typed('span', k.hearing_note)],
          ]),
          el('h3', { text: s('updates') }),
          data.updates.length
            ? el('ul', { class: 'list' }, data.updates.map(u => el('li', { class: 'row' }, el('div', { class: 'info' },
              el('span', { class: 'muted', text: formatDate(lahoreDay(new Date(u.created_at))) }), typed('span', u.body)))))
            : el('p', { class: 'muted', text: s('noUpdates') }),
          el('h3', { text: s('caseDocs') }),
          files,
          filePicker({
            label: s('addToCase'), kind: 'document', case_id: c.id,
            ondone: async () => {
              forget('/documents');
              showFiles((await get(`/cases/${c.id}`)).documents);
              await documents.load();
            },
          }),
          el('p', { class: 'hint', text: s('fileHint') }));
      } catch (e) {
        inside.replaceChildren(el('p', { class: 'notice error', role: 'alert', text: errorText(e) }),
          el('button', { type: 'button', class: 'btn line small', text: s('retry'), onclick: load }));
      }
    };
    let asked = false;
    return el('details', { class: 'case', ontoggle: e => { if (e.target.open && !asked) { asked = true; load(); } } },
      el('summary', {}, el('b', { dir: 'auto', text: c.title }),
        c.next_hearing && c.status === 'open' && el('span', { class: 'muted', text: formatDate(c.next_hearing) }),
        el('span', { class: `tag ${c.status === 'open' ? 'info' : ''}`, text: s(c.status) })),
      inside);
  }
  const cases = section('cases', async () => {
    const { cases: list } = await fetchOnce('/cases');
    return list.length ? list.map(caseCard) : empty(el('p', { text: s('noCases') }));
  });

  // The picker stays put while the list under it is redrawn, so its message is not lost.
  const docList = el('div', {});
  const addDocument = filePicker({ label: s('addDoc'), kind: 'document', ondone: async () => { forget('/documents'); await documents.load(); } });
  const docHint = el('p', { class: 'hint', text: s('fileHint') });
  const documents = section('docs', async () => {
    const { documents: list } = await fetchOnce('/documents');
    docList.replaceChildren(list.length ? documentList(list) : empty(el('p', { text: s('noDocs') })));
    return [docList, addDocument, docHint];
  });

  const consults = section('consults', async () => {
    const { bookings } = await fetchOnce('/bookings');
    const list = [...bookings].sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));
    return [
      list.length
        ? el('ul', { class: 'list' }, list.map(b => el('li', { class: 'row' },
          el('div', { class: 'info' },
            times(b.starts_at).map(([k, v]) => el('span', {}, `${k}: `, el('b', { text: v }))),
            el('span', { class: 'muted' }, `${s(b.mode)} · ${s(b.matter)} · ${s('reference')}: `, el('span', { class: 'ltr', text: b.reference }))),
          tag(b.status))))
        : empty(el('p', { text: s('noConsults') })),
      el('a', { class: 'btn line', href: '/book/', text: s('book') }),
    ];
  });

  const all = [next, fees, cases, documents, consults];
  main.append(el('div', { class: 'wrap portal' },
    el('h1', { text: s('hello', { name: user.name }) }),
    all.map(x => x.node),
    el('a', { class: 'btn', href: whatsapp(OFFICE, s('waText', { name: user.name })), target: '_blank', rel: 'noopener', text: s('wa') }),
    passwordPanel()));
  await Promise.all(all.map(x => x.load()));
}

start().catch(e => {
  console.error(e);
  page({ title: s('title') }).append(el('div', { class: 'wrap narrow' }, el('p', { class: 'notice error', role: 'alert', text: errorText(e) })));
});
