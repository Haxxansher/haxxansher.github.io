import { calculate, commas, inWords, formatTyped } from './calc-rates.mjs';

const lang = document.documentElement.lang === 'ur' ? 'ur' : 'en';
const t = JSON.parse(document.getElementById('calc-text').textContent);
const form = document.getElementById('calc');
const $ = id => document.getElementById(id);
const valueBox = $('value');
const money = n => `<span class="ltr">${commas(n)}</span>`;
const pct = r => `<span class="ltr">${+(r * 100).toFixed(2)}%</span>`;

let shown = valueBox.value;

function typed(e) {
  let raw = valueBox.value, caret = valueBox.selectionStart ?? raw.length;
  // The Delete key in front of a comma would otherwise do nothing: remove the digit after it.
  if (e?.inputType === 'deleteContentForward' && raw.replace(/\D/g, '') === shown.replace(/\D/g, '')) raw = raw.slice(0, caret) + raw.slice(caret + 1);
  const out = formatTyped(raw, caret);
  valueBox.value = shown = out.text;
  if (document.activeElement === valueBox) valueBox.setSelectionRange(out.caret, out.caret);
}

function show() {
  const txn = form.elements.txn.value, propType = $('propType').value;
  const value = formatTyped(valueBox.value, 0).value;
  const filer = form.elements.filer.value === 'filer';
  const mapPenalty = $('mapPenalty').checked;
  const r = calculate({ txn, propType, value, filer, mapPenalty, plotShare: Number(formatTyped($('plotShare').value, 0).value) });

  $('penaltyBlock').hidden = propType === 'plot';
  $('shareField').hidden = !mapPenalty;
  $('filerBlock').hidden = r.exempt;
  $('exemptNote').hidden = !r.exempt;
  $('valueWords').textContent = r.value ? inWords(r.value, lang) : '';

  $('total').innerHTML = r.value ? `${money(r.grandTotal)} <small>${t.rs}</small>` : '';
  $('totalWords').textContent = r.value ? inWords(r.grandTotal, lang) : t.enter;
  $('parties').hidden = !r.value;

  const [first, second] = t.parties[txn];
  const line = (label, amount, note = '') => `<tr><th scope="row">${label}${note ? `<small>${note}</small>` : ''}</th><td>${amount}</td></tr>`;
  const tax = (label, rate, amount) => r.exempt ? line(label, t.exempt) : line(label, money(amount), `${filer ? t.filer : t.nonfiler}: ${pct(rate)}`);
  const table = (who, rows, total) => `<table><caption>${who}</caption><tbody>${rows}</tbody><tfoot>${line(t.total, money(total))}</tfoot></table>`;
  const i = r.items;
  $('parties').innerHTML = table(first,
    line(t.stampDuty, money(i.stampDuty)) + line(t.registration, money(i.registration)) +
    (i.mapPenalty ? line(t.mapPenalty, money(i.mapPenalty)) : '') +
    line(t.tma, money(i.tma)) + line(t.plra, money(i.plra)) + line(t.misc, money(i.misc)) +
    tax(t.k236, r.k236Rate, i.k236), r.firstTotal) +
    (second ? table(second, tax(t.c236, r.c236Rate, i.c236), r.secondTotal) : '');
}

valueBox.addEventListener('input', e => { typed(e); show(); });
form.addEventListener('input', e => { if (e.target !== valueBox) show(); });
form.addEventListener('submit', e => e.preventDefault());
typed();
show();
