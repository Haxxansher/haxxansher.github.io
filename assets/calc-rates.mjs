// Punjab property transfer cost: rates and calculation. Used by the calculator pages and test/calc.test.mjs.
// Rates change with each Finance Act. When they are checked again, update TAX_YEAR, LAST_CHECKED,
// the text on both calculator pages and the two "cost of transfer" articles.
//
// Stamp duty, registration, TMA, PLRA, miscellaneous, filer rates, exemptions and map penalty:
// as in the advocate's own calculator (platform/apps/property-calculator).
// Non-filer 236C and 236K, tax year 2027 (1 July 2026 to 30 June 2027), from published rate cards:
//   https://filing.pk/blog/withholding-tax-rate-card-2026-27
//   https://irshadandco.com/withholding-tax-rates-pakistan-2026-27
//   https://taxbuddyumair.com/withholding-tax-rates

export const TAX_YEAR = '2027';
export const LAST_CHECKED = '2026-12-27';

export const RATES = {
  stampDuty: 0.01,
  registration: { upTo: 500000, low: 500, high: 1000 },
  tma: 0.01,
  plra: { rate: 0.001, minimum: 3600 },
  misc: 800,
  mapPenalty: 0.02,
  filer: { k236: 0.0125, c236: 0.0275 },
  // The rate of the band applies to the whole value, not in slices.
  nonfiler: { c236: 0.115, k236: [[50000000, 0.105], [100000000, 0.145], [Infinity, 0.185]] },
};

export const TRANSACTIONS = ['sale', 'gift_heir', 'gift_nonheir', 'inheritance'];
export const PROPERTY_TYPES = ['plot', 'house', 'building', 'flat', 'commercial'];
export const isExempt = txn => txn === 'gift_heir' || txn === 'inheritance';

export function calculate({ txn = 'sale', propType = 'house', value = 0, filer = true, mapPenalty = false, plotShare = 40 } = {}) {
  if (!TRANSACTIONS.includes(txn)) throw new RangeError('Unknown transaction type: ' + txn);
  if (!PROPERTY_TYPES.includes(propType)) throw new RangeError('Unknown property type: ' + propType);
  const v = Number.isFinite(value) && value > 0 ? value : 0;
  const share = Math.min(100, Math.max(0, Number(plotShare) || 0));
  const exempt = isExempt(txn);
  const k236Rate = exempt ? 0 : filer ? RATES.filer.k236 : RATES.nonfiler.k236.find(([upTo]) => v <= upTo)[1];
  const c236Rate = exempt ? 0 : filer ? RATES.filer.c236 : RATES.nonfiler.c236;
  // Each line is rounded to the rupee, so the lines shown always add up to the totals shown.
  const r = n => (v ? Math.round(n) : 0);
  const items = {
    stampDuty: r(v * RATES.stampDuty),
    registration: r(v <= RATES.registration.upTo ? RATES.registration.low : RATES.registration.high),
    mapPenalty: r(mapPenalty && propType !== 'plot' ? v * (share / 100) * RATES.mapPenalty : 0),
    tma: r(v * RATES.tma),
    plra: r(Math.max(v * RATES.plra.rate, RATES.plra.minimum)),
    misc: r(RATES.misc),
    k236: r(v * k236Rate),
    c236: r(v * c236Rate),
  };
  const { c236, ...first } = items;
  const firstTotal = Object.values(first).reduce((a, b) => a + b, 0); // buyer, donee or heirs
  return { value: v, exempt, k236Rate, c236Rate, items, firstTotal, secondTotal: c236, grandTotal: firstTotal + c236 };
}

// Lakh and crore grouping: 12345678 -> 1,23,45,678
export function commas(n) {
  const s = String(Math.round(n));
  if (s.length <= 3) return s;
  return s.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',') + ',' + s.slice(-3);
}

export function inWords(n, lang = 'en') {
  const w = lang === 'ur'
    ? { crore: 'کروڑ', lakh: 'لاکھ', thousand: 'ہزار', rupees: 'روپے' }
    : { crore: 'crore', lakh: 'lakh', thousand: 'thousand', rupees: 'rupees' };
  let rest = Math.round(n);
  const parts = [];
  for (const [size, name] of [[10000000, w.crore], [100000, w.lakh], [1000, w.thousand]]) {
    const q = Math.floor(rest / size);
    if (q) parts.push(commas(q) + ' ' + name);
    rest %= size;
  }
  if (rest || !parts.length) parts.push(String(rest));
  return parts.join(' ') + ' ' + w.rupees;
}

// Reformats what was typed and says where the caret belongs: after the same digit as before.
export function formatTyped(raw, caret, maxDigits = 12) {
  const clean = s => s
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\.\d*/g, '').replace(/\D/g, '');
  const all = clean(raw);
  const zeros = all.length - all.replace(/^0+(?=\d)/, '').length;
  const digits = all.slice(zeros, zeros + maxDigits);
  const before = Math.min(digits.length, Math.max(0, clean(raw.slice(0, caret)).length - zeros));
  const text = digits ? commas(Number(digits)) : '';
  let pos = 0;
  for (let seen = 0; seen < before; pos++) if (/\d/.test(text[pos])) seen++;
  return { text, caret: pos, value: digits ? Number(digits) : 0 };
}
