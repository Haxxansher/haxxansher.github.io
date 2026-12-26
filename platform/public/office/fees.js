// Fees: due, receipt to check, paid.
import { api, el, money, t } from '/assets/app.js';
import { addFee, button, empty, feeRow, heading, s } from './common.js';

const w = t({
  en: { title: 'Fees', total: 'Total: {amount}' },
  ur: { title: 'فیس', total: 'کل رقم: {amount}' },
});
let tab = null;

export default async function fees() {
  const [{ payments }, { clients }, { cases }] = await Promise.all([api('GET', '/office/payments'), api('GET', '/office/clients'), api('GET', '/office/cases')]);
  const of = k => payments.filter(p => p.status === k);
  tab ||= of('submitted').length ? 'submitted' : 'due';
  const box = el('div', {});
  const tabs = el('div', { class: 'tabs' }, ['due', 'submitted', 'paid', 'cancelled'].map(k =>
    el('button', { type: 'button', dataset: { k }, onclick: () => { tab = k; draw(); } }, `${s(`st_${k}`)} (${of(k).length})`)));
  function draw() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === tab));
    const list = of(tab);
    box.replaceChildren(...(list.length
      ? [el('p', { class: 'muted', text: w('total', { amount: money(list.reduce((n, p) => n + p.amount, 0)) }) }), el('ul', { class: 'list' }, list.map(p => feeRow(p)))]
      : [empty()]));
  }
  draw();
  return [heading(w('title'), clients.length > 0 && button(s('add_fee'), () => addFee({ clients, cases }), 'small')), tabs, box];
}
