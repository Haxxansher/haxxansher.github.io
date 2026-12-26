// Question assistant: a chat window that asks the assistant service. Loaded by site.js only when an address is set there.
export function start(endpoint) {
  const ur = document.documentElement.lang === 'ur';
  const t = ur ? {
    open: 'سوال پوچھیں', title: 'سوال پوچھیں', close: 'بند کریں', label: 'آپ کا سوال', send: 'بھیجیں', wa: 'واٹس ایپ پر دفتر سے بات کریں',
    note: 'یہ خودکار (اے آئی) معاون ہے، وکیل نہیں۔ جواب عمومی معلومات ہیں اور غلط بھی ہو سکتے ہیں۔ نام، شناختی کارڈ یا مقدمہ نمبر نہ لکھیں۔ سوالات نیٹ لیفائی اور اوپن اے آئی کو بھیجے جاتے ہیں۔',
    hello: 'السلام علیکم۔ قانونی خدمات، مشاورت کے طریقے یا تیاری کے بارے میں پوچھیں۔', wait: 'جواب تیار ہو رہا ہے…',
    fail: 'جواب نہیں مل سکا۔ دوبارہ کوشش کریں یا واٹس ایپ پر دفتر سے رابطہ کریں۔', busy: 'بہت سے سوال آ گئے ہیں۔ ایک منٹ بعد کوشش کریں یا واٹس ایپ پر رابطہ کریں۔',
    wrote: 'السلام علیکم، مجھے قانونی مشاورت درکار ہے۔', q: 'میرا سوال',
  } : {
    open: 'Ask a question', title: 'Ask a question', close: 'Close', label: 'Your question', send: 'Send', wa: 'Talk to the office on WhatsApp',
    note: 'This is an automated AI assistant, not a lawyer. Answers are general information and can be wrong. Leave out names, CNIC and case numbers. Questions are sent to Netlify and OpenAI to be answered.',
    hello: 'Assalamualaikum. Ask about the practice areas, how a consultation works or what to prepare.', wait: 'Writing an answer…',
    fail: 'No answer came back. Try again, or message the office on WhatsApp.', busy: 'Too many questions just now. Try again in a minute, or message the office on WhatsApp.',
    wrote: 'Assalamualaikum, I would like a legal consultation.', q: 'My question',
  };
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const log = el('div', { className: 'chat-log', tabIndex: 0 });
  log.setAttribute('role', 'log'); log.setAttribute('aria-label', t.title);
  const input = el('textarea', { id: 'chat-q', rows: 2, maxLength: 1000, required: true, dir: 'auto' });
  const send = el('button', { className: 'btn', textContent: t.send });
  const wa = el('a', { textContent: t.wa, target: '_blank', rel: 'noopener' });
  const setWa = q => { wa.href = 'https://wa.me/923006886226?text=' + encodeURIComponent(t.wrote + (q ? `\n${t.q}: ${q}` : '')); };
  setWa();
  const form = el('form', {}, el('label', { htmlFor: 'chat-q', textContent: t.label }), input, send);
  const shut = el('button', { type: 'button', className: 'chat-close', textContent: t.close });
  const box = el('dialog', { className: 'chat' },
    el('div', { className: 'chat-head' }, el('h2', { id: 'chat-title', textContent: t.title }), shut),
    el('p', { className: 'chat-note', textContent: t.note }), log, form, el('p', { className: 'chat-wa' }, wa));
  box.setAttribute('aria-labelledby', 'chat-title');
  const open = el('button', { type: 'button', className: 'chat-open', textContent: t.open });
  document.body.append(open, box);

  const say = (who, text) => { const p = el('p', { className: who, textContent: text, dir: 'auto' }); log.append(p); log.scrollTop = log.scrollHeight; return p; };
  say('assistant', t.hello);
  open.addEventListener('click', () => { box.showModal(); input.focus(); });
  shut.addEventListener('click', () => box.close());
  box.addEventListener('click', e => { if (e.target === box) box.close(); });

  let past = [], busy = false;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || busy) return;
    busy = send.disabled = true;
    say('user', q); input.value = ''; setWa(q);
    const reply = say('assistant', t.wait);
    try {
      const messages = [...past, { role: 'user', content: q }];
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }), signal: AbortSignal.timeout(50000) });
      if (!res.ok) throw res;
      const { answer } = await res.json();
      reply.textContent = answer;
      past = [...messages, { role: 'assistant', content: answer.slice(0, 4000) }].slice(-8);
    } catch (err) {
      reply.textContent = err.status === 429 ? t.busy : t.fail;
      input.value = q;
    }
    log.scrollTop = log.scrollHeight;
    busy = send.disabled = false;
    input.focus();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
}
