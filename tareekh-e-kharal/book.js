const $ = s => document.querySelector(s);
const text = $('#text'), scan = $('#scan'), go = $('#go');
const en = document.documentElement.lang === 'en';
let view = 'text';
const target = n => view === 'text' ? document.getElementById('p' + (n == 3 ? 2 : n)) : document.getElementById('s' + n);
function show(v) {
  const n = go.value;
  view = v;
  if (v === 'scan' && $('#scans')) { const t = $('#scans'); scan.append(t.content); t.remove(); watch(); }
  text.hidden = v !== 'text';
  scan.hidden = v !== 'scan';
  document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  target(n).scrollIntoView({ behavior: 'instant' });
}
document.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));
go.addEventListener('change', () => target(go.value).scrollIntoView({ behavior: 'instant' }));
document.querySelectorAll('.toc a').forEach(a => a.addEventListener('click', e => {
  if (view === 'text') return;
  e.preventDefault();
  document.getElementById('s' + a.hash.slice(2)).scrollIntoView();
}));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) go.value = e.target.id.slice(1); }), { rootMargin: '-20% 0px -75% 0px' });
const watch = () => document.querySelectorAll('.pg, .scan').forEach(s => io.observe(s));
watch();
$('#copy').addEventListener('click', async e => {
  const b = e.currentTarget, url = document.querySelector('link[rel=canonical]').href;
  try { await navigator.clipboard.writeText(url); b.textContent = en ? 'Link copied' : 'لنک کاپی ہو گیا'; } catch { prompt(en ? 'Copy this link' : 'یہ لنک کاپی کریں', url); }
});
