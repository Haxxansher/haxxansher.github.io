// Enquiry form: builds a WhatsApp message in the visitor's browser. Nothing is stored or sent elsewhere.
{
  const form = document.getElementById('enquiry');
  if (form) {
    const t = JSON.parse(document.getElementById('enquiry-text').textContent);
    const ready = document.getElementById('ready-text');
    const picks = [...document.querySelectorAll('input[name=matter]')];
    const show = () => { const p = picks.find(x => x.checked); if (p) ready.textContent = p.dataset.ready; };
    picks.forEach(p => p.addEventListener('change', show));
    show();
    document.querySelectorAll('[data-matter]').forEach(a => a.addEventListener('click', () => { document.getElementById(a.dataset.matter).checked = true; show(); }));

    // Dates are read on the visitor's own clock and shown again in Lahore time.
    const lang = document.documentElement.lang === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB';
    const time = document.getElementById('time'), timeNote = document.getElementById('time-note'), hint = timeNote.textContent;
    const at = (d, timeZone) => new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone }).format(d);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    time.addEventListener('input', () => { timeNote.textContent = time.value ? t.inLahore + ' ' + at(new Date(time.value), 'Asia/Karachi') : hint; });

    const message = () => {
      const val = id => document.getElementById(id).value.trim();
      const matter = picks.find(p => p.checked);
      const lines = [t.hello, ''];
      if (val('urgent')) lines.push(t.urgent + ': ' + new Intl.DateTimeFormat(lang, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(val('urgent'))));
      if (val('name')) lines.push(t.name + ': ' + val('name'));
      if (val('place')) lines.push(t.place + ': ' + val('place'));
      if (matter) lines.push(t.matter + ': ' + matter.value);
      if (val('summary')) lines.push(t.summary + ': ' + val('summary'));
      if (val('time')) {
        const d = new Date(val('time'));
        lines.push(`${t.time} (${t.yours}, ${zone}): ${at(d)}`, `${t.lahore}: ${at(d, 'Asia/Karachi')}`);
      }
      return lines.join('\n');
    };
    const copyNote = document.getElementById('copy-note');
    document.getElementById('copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(message()); copyNote.textContent = t.copied; } catch { copyNote.textContent = t.copyFail; }
      copyNote.hidden = false;
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const link = document.createElement('a');
      link.href = 'https://wa.me/923006886226?text=' + encodeURIComponent(message());
      link.target = '_blank'; link.rel = 'noopener';
      document.body.append(link); link.click(); link.remove();
    });
  }
  const clock = document.getElementById('pk-time');
  if (clock) {
    const tick = () => { clock.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date()); };
    tick(); setInterval(tick, 15000);
  }
}

// Question assistant. Make ASSISTANT empty to turn it off.
{
  const ASSISTANT = 'https://nimble-cajeta-229ba1.netlify.app/api/ask';
  if (ASSISTANT) import(new URL('assistant.js', document.currentScript.src)).then(m => m.start(ASSISTANT));
}

// Share button on the practice area pages, where the device can share.
{
  const side = document.querySelector('.side');
  if (side && navigator.share) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn line', textContent: 'Share this page' });
    b.addEventListener('click', () => navigator.share({ title: document.title, url: location.origin + location.pathname }).catch(() => {}));
    side.append(b);
  }
}

// Lets the website be installed and opened without internet.
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
