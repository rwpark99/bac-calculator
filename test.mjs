#!/usr/bin/env node
import {
  alcoholGrams, peakBac, currentBac, estimate, levelFromBac, parseNumber,
  R_MALE, LIMIT_SUSPEND,
} from './calc.js';

function almost(a, b, eps = 1e-9) {
  if (Math.abs(a - b) > eps) throw new Error(`expected ${b}, got ${a}`);
}

function assertNaN(v, label) {
  if (!Number.isNaN(v)) throw new Error(`${label}: expected NaN, got ${v}`);
}

almost(parseNumber('70,5'), 70.5);
almost(parseNumber(' 150 '), 150);
almost(parseNumber('1,5'), 1.5);
almost(parseNumber('1,234.5'), 1234.5);
almost(parseNumber('1.234,5'), 1234.5);
almost(parseNumber(70), 70);
assertNaN(parseNumber(''), 'empty');
assertNaN(parseNumber('  '), 'spaces');

// 70kg 남성, 와인 12.5% 100cc, 1.5시간
const g100 = alcoholGrams(100, 12.5);
almost(g100, 100 * 0.125 * 0.789);
const peak100 = peakBac(g100, R_MALE, 70);
almost(peak100, g100 / (0.68 * 70 * 10));
const e100 = estimate({
  weightKg: 70, r: R_MALE,
  drinks: [{ cc: 100, abv: 12.5 }],
  hoursElapsed: 1.5,
});
almost(e100.grams, g100);
almost(e100.peak, peak100);
almost(e100.minNow, 0);
almost(e100.maxNow, currentBac(peak100, 1.5, 0.010));
if (!(e100.minNow === 0 && e100.maxNow > 0.005 && e100.maxNow < 0.0065)) {
  throw new Error(`100cc range unexpected: ${e100.minNow} ~ ${e100.maxNow}`);
}
if (levelFromBac(e100.maxNow) !== 'below') throw new Error('100cc should be below 0.03');
console.log('CASE 70kg male wine 100cc 1.5h');
console.log('  grams', e100.grams.toFixed(4));
console.log('  peak', e100.peak.toFixed(6) + '%');
console.log('  now', e100.minNow.toFixed(6), '~', e100.maxNow.toFixed(6) + '%', '(expect ~0-0.005%)');

// 200cc
const e200 = estimate({
  weightKg: 70, r: R_MALE,
  drinks: [{ cc: 200, abv: 12.5 }],
  hoursElapsed: 1.5,
});
if (!(e200.minNow > 0.018 && e200.minNow < 0.021 && e200.maxNow > 0.025 && e200.maxNow < 0.028)) {
  throw new Error(`200cc range unexpected: ${e200.minNow} ~ ${e200.maxNow}`);
}
if (e200.maxNow >= LIMIT_SUSPEND) throw new Error('200cc max should still be under 0.03 in this fixture');
if (levelFromBac(e200.maxNow) !== 'below') throw new Error('200cc should be below 0.03 (just under)');
console.log('CASE 70kg male wine 200cc 1.5h');
console.log('  grams', e200.grams.toFixed(4));
console.log('  peak', e200.peak.toFixed(6) + '%');
console.log('  now', e200.minNow.toFixed(6), '~', e200.maxNow.toFixed(6) + '%', '(expect ~0.02-0.03%)');

// comma-formatted inputs
const eComma = estimate({
  weightKg: '70,0', r: R_MALE,
  drinks: [{ cc: '200', abv: '12,5' }],
  hoursElapsed: '1,5',
});
almost(eComma.peak, e200.peak);
almost(eComma.maxNow, e200.maxNow);

// 0 floor
almost(currentBac(0.01, 2, 0.015), 0);

// multiple drinks sum
const eSum = estimate({
  weightKg: 70, r: R_MALE,
  drinks: [{ cc: 100, abv: 12.5 }, { cc: 100, abv: 12.5 }],
  hoursElapsed: 1.5,
});
almost(eSum.peak, e200.peak);
almost(eSum.maxNow, e200.maxNow);

console.log('All checks passed.');
