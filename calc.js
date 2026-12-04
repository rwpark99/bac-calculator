/* 혈중알코올농도(BAC) 계산 — 위드마크 공식
 * 알코올 g = cc × (도수/100) × 0.789
 * 최고 BAC(%) = g / (r × 체중kg × 10)
 * 현재 BAC = max(0, 최고 − 분해율 × 경과시간)
 * 분해율: 0.010%/h(느림, 보수적) ~ 0.015%/h(빠름)
 */
export const R_MALE = 0.68;
export const R_FEMALE = 0.55;
export const BETA_SLOW = 0.010;
export const BETA_FAST = 0.015;
export const ETHANOL_DENSITY = 0.789;
export const LIMIT_SUSPEND = 0.03;
export const LIMIT_CANCEL = 0.08;

export function alcoholGrams(cc, abvPercent) {
  const vol = Number(cc);
  const abv = Number(abvPercent);
  if (!(vol > 0) || !(abv > 0)) return 0;
  return vol * (abv / 100) * ETHANOL_DENSITY;
}

export function peakBac(grams, r, weightKg) {
  const g = Number(grams);
  const w = Number(weightKg);
  const dist = Number(r);
  if (!(g > 0) || !(w > 0) || !(dist > 0)) return 0;
  return g / (dist * w * 10);
}

export function currentBac(peak, hoursElapsed, beta) {
  const p = Number(peak);
  const h = Number(hoursElapsed);
  const b = Number(beta);
  if (!(p > 0) || !(h >= 0) || !(b > 0)) return p > 0 && h >= 0 ? Math.max(0, p) : 0;
  return Math.max(0, p - b * h);
}

/** remaining hours until BAC reaches target, using a given beta. From drink start. */
export function hoursUntilTarget(peak, hoursElapsed, target, beta) {
  const p = Number(peak);
  const h = Math.max(0, Number(hoursElapsed) || 0);
  const t = Number(target);
  const b = Number(beta);
  if (!(p > 0) || !(b > 0)) {
    return { already: true, remaining: 0, totalFromStart: 0 };
  }
  if (p <= t) {
    return { already: true, remaining: 0, totalFromStart: 0 };
  }
  const totalFromStart = (p - t) / b;
  const remaining = totalFromStart - h;
  if (remaining <= 0) {
    return { already: true, remaining: 0, totalFromStart };
  }
  return { already: false, remaining, totalFromStart };
}

export function estimate(params) {
  const { weightKg, r, drinks, hoursElapsed } = params;
  const grams = (drinks || []).reduce(
    (sum, d) => sum + alcoholGrams(d.cc, d.abv),
    0
  );
  const peak = peakBac(grams, r, weightKg);
  const hours = Math.max(0, Number(hoursElapsed) || 0);
  const minNow = currentBac(peak, hours, BETA_FAST);
  const maxNow = currentBac(peak, hours, BETA_SLOW);
  return {
    grams,
    peak,
    hours,
    minNow,
    maxNow,
    toSuspend: hoursUntilTarget(peak, hours, LIMIT_SUSPEND, BETA_SLOW),
    toZero: hoursUntilTarget(peak, hours, 0, BETA_SLOW),
  };
}

export function levelFromBac(maxNow) {
  if (maxNow >= LIMIT_CANCEL) return 'cancel';
  if (maxNow >= LIMIT_SUSPEND) return 'suspend';
  return 'below';
}
