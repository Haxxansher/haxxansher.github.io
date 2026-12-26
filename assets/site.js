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
    form.addEventListener('submit', e => {
      e.preventDefault();
      const val = id => document.getElementById(id).value.trim();
      const matter = picks.find(p => p.checked);
      const lines = [t.hello, ''];
      if (val('name')) lines.push(t.name + ': ' + val('name'));
      if (val('place')) lines.push(t.place + ': ' + val('place'));
      if (matter) lines.push(t.matter + ': ' + matter.value);
      if (val('summary')) lines.push(t.summary + ': ' + val('summary'));
      if (val('time')) lines.push(t.time + ': ' + val('time'));
      const link = document.createElement('a');
      link.href = 'https://wa.me/923006886226?text=' + encodeURIComponent(lines.join('\n'));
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
