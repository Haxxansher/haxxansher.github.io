// node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, commas, inWords, formatTyped } from '../assets/calc-rates.mjs';

// check(input, [stamp, registration, penalty, TMA, PLRA, misc, 236K, 236C], first party total, grand total)
function check(input, lines, firstTotal, grandTotal) {
  const r = calculate(input);
  const i = r.items;
  assert.deepEqual([i.stampDuty, i.registration, i.mapPenalty, i.tma, i.plra, i.misc, i.k236, i.c236], lines);
  assert.equal(r.firstTotal, firstTotal);
  assert.equal(r.secondTotal, i.c236);
  assert.equal(r.grandTotal, grandTotal);
}

test('1. filer sale at exactly 500,000: low registration fee, PLRA minimum', () => {
  // 1% = 5,000; fee 500; TMA 5,000; 0.1% = 500 so minimum 3,600; misc 800
  // 236K 1.25% = 6,250; 236C 2.75% = 13,750
  // buyer 5000+500+5000+3600+800+6250 = 21,150; grand 21,150+13,750 = 34,900
  check({ value: 500000 }, [5000, 500, 0, 5000, 3600, 800, 6250, 13750], 21150, 34900);
});

test('2. filer sale at 500,001: higher registration fee', () => {
  // 1% = 5,000.01 -> 5,000; fee 1,000; 236K 6,250.01 -> 6,250; 236C 13,750.03 -> 13,750
  // buyer 5000+1000+5000+3600+800+6250 = 21,650; grand 35,400
  check({ value: 500001 }, [5000, 1000, 0, 5000, 3600, 800, 6250, 13750], 21650, 35400);
});

test('3. filer sale at 3,600,000: 0.1% equals the PLRA minimum', () => {
  // 36,000; 1,000; 36,000; 3,600; 800; 236K 45,000; 236C 99,000
  // buyer 36000+1000+36000+3600+800+45000 = 122,400; grand 221,400
  check({ value: 3600000 }, [36000, 1000, 0, 36000, 3600, 800, 45000, 99000], 122400, 221400);
});

test('4. filer sale at 3,700,000: PLRA above the minimum', () => {
  // 37,000; 1,000; 37,000; 3,700; 800; 236K 46,250; 236C 101,750
  // buyer 125,750; grand 227,500
  check({ value: 3700000 }, [37000, 1000, 0, 37000, 3700, 800, 46250, 101750], 125750, 227500);
});

test('5. non-filer sale at exactly 50 million: 236K 10.5%', () => {
  // 500,000; 1,000; 500,000; 50,000; 800; 236K 5,250,000; 236C 11.5% 5,750,000
  // buyer 6,301,800; grand 12,051,800
  check({ value: 50000000, filer: false }, [500000, 1000, 0, 500000, 50000, 800, 5250000, 5750000], 6301800, 12051800);
});

test('6. non-filer sale at 50,000,001: 14.5% on the whole value', () => {
  // 236K 7,250,000.145 -> 7,250,000; 236C 5,750,000.115 -> 5,750,000
  // buyer 500000+1000+500000+50000+800+7250000 = 8,301,800; grand 14,051,800
  check({ value: 50000001, filer: false }, [500000, 1000, 0, 500000, 50000, 800, 7250000, 5750000], 8301800, 14051800);
});

test('7. non-filer sale at exactly 100 million: still 14.5%', () => {
  // 1,000,000; 1,000; 1,000,000; 100,000; 800; 236K 14,500,000; 236C 11,500,000
  // buyer 16,601,800; grand 28,101,800
  check({ value: 100000000, filer: false }, [1000000, 1000, 0, 1000000, 100000, 800, 14500000, 11500000], 16601800, 28101800);
});

test('8. non-filer sale at 100,000,001: 18.5% on the whole value', () => {
  // 236K 18,500,000.185 -> 18,500,000; 236C 11,500,000
  // buyer 20,601,800; grand 32,101,800
  check({ value: 100000001, filer: false }, [1000000, 1000, 0, 1000000, 100000, 800, 18500000, 11500000], 20601800, 32101800);
});

test('9. plot: no map penalty even when ticked', () => {
  // as a 1 crore filer sale: buyer 100000+1000+100000+10000+800+125000 = 336,800; grand 611,800
  check({ value: 10000000, propType: 'plot', mapPenalty: true }, [100000, 1000, 0, 100000, 10000, 800, 125000, 275000], 336800, 611800);
});

test('10. house with map penalty on a 40% land share', () => {
  // land 4,000,000; 2% = 80,000; buyer 336,800+80,000 = 416,800; grand 691,800
  check({ value: 10000000, mapPenalty: true }, [100000, 1000, 80000, 100000, 10000, 800, 125000, 275000], 416800, 691800);
});

test('11. gift to an heir is exempt from withholding, non-filer or not', () => {
  // 100,000+1,000+100,000+10,000+800 = 211,800
  for (const filer of [true, false]) check({ txn: 'gift_heir', value: 10000000, filer }, [100000, 1000, 0, 100000, 10000, 800, 0, 0], 211800, 211800);
});

test('12. inheritance is exempt; map penalty still applies', () => {
  // 20,000,000: 200,000+1,000+200,000+20,000+800 = 421,800; land 50% 10,000,000; 2% = 200,000; 621,800
  check({ txn: 'inheritance', value: 20000000, mapPenalty: true, plotShare: 50 }, [200000, 1000, 200000, 200000, 20000, 800, 0, 0], 621800, 621800);
});

test('13. gift to a non-heir is taxed like a sale', () => {
  // non-filer 1 crore: 236K 1,050,000; 236C 1,150,000; donee 1,261,800; grand 2,411,800
  check({ txn: 'gift_nonheir', value: 10000000, filer: false }, [100000, 1000, 0, 100000, 10000, 800, 1050000, 1150000], 1261800, 2411800);
});

test('no value gives no charges; land share is kept within 0 to 100', () => {
  assert.equal(calculate({ value: 0 }).grandTotal, 0);
  assert.equal(calculate({ value: 1000000, mapPenalty: true, plotShare: 500 }).items.mapPenalty, 20000);
  assert.throws(() => calculate({ txn: 'lease', value: 1 }), RangeError);
});

test('Pakistani commas and words', () => {
  assert.equal(commas(999), '999');
  assert.equal(commas(100000), '1,00,000');
  assert.equal(commas(123456789), '12,34,56,789');
  assert.equal(inWords(611800), '6 lakh 11 thousand 800 rupees');
  assert.equal(inWords(32101800), '3 crore 21 lakh 1 thousand 800 rupees');
  assert.equal(inWords(10000000, 'ur'), '1 کروڑ روپے');
});

test('caret stays after the same digit', () => {
  // typing 9 after the first digit of 10,00,000
  assert.deepEqual(formatTyped('190,00,000', 2), { text: '1,90,00,000', caret: 3, value: 19000000 });
  // deleting a comma leaves the caret where the comma was
  assert.equal(formatTyped('1000,000', 4).caret, 5);
  // Urdu digits and pasted paisa
  assert.equal(formatTyped('۵۰۰۰۰۰', 6).text, '5,00,000');
  assert.equal(formatTyped('1,500.00', 8).value, 1500);
  assert.deepEqual(formatTyped('', 0), { text: '', caret: 0, value: 0 });
});
