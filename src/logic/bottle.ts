// The water bottle: start it, sip it in steps until a finish-by time, then log it as a few parts.
// Ported from Daily Log. Times are in ms; all words live in i18n.

export const BOTTLE_OPEN_MS = 8 * 3600e3;
export const BOTTLE_MIN_ML = 100;
export const BOTTLE_MAX_ML = 5000;
export const FINISH_CHOICES = ['plan', 60, 90, 120, 180] as const;
export type FinishChoice = (typeof FINISH_CHOICES)[number];

export type OpenBottle = { start: number; size: number; by: number; byAuto: boolean; done: number };
export type BottleStep = { i: number; at: number; ml: number; done: boolean };
export type BottlePart = { ml: number; at: number };

const MIN = 60000;

export function validSize(n: unknown): number {
  const v = Number(n);
  return v >= BOTTLE_MIN_ML && v <= BOTTLE_MAX_ML ? Math.round(v) : 0;
}

/** A bottle counts as open for up to 8 hours after it was started. */
export function isOpen(o: Pick<OpenBottle, 'start'> | null | undefined, now: number): boolean {
  return !!o && !!o.start && now - o.start < BOTTLE_OPEN_MS;
}

/** Minutes to finish at the plan's pace (ml per minute), between 45 and 240, in 15-minute steps. */
export function autoMinutes(size: number, ratePerMin: number): number {
  const m = ratePerMin > 0 ? size / ratePerMin : 120;
  return Math.min(240, Math.max(45, Math.round(m / 15) * 15));
}

export function startBottle(size: number, start: number, ratePerMin: number): OpenBottle {
  return { start, size, by: start + autoMinutes(size, ratePerMin) * MIN, byAuto: true, done: 0 };
}

/** Steps from the start to the finish-by time, about every 15 minutes (20 when over 100 minutes), 2 to 16 of them. */
export function bottleSteps(o: OpenBottle): BottleStep[] {
  const size = o.size || 500;
  const span = Math.max(MIN, o.by - o.start);
  const n = Math.max(2, Math.min(16, Math.round(span / MIN / (span > 100 * MIN ? 20 : 15)) + 1));
  const base = Math.floor(size / n / 5) * 5;
  let used = 0;
  const out: BottleStep[] = [];
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? size - used : base;
    used += ml;
    out.push({ i, at: Math.round((o.start + (i * span) / (n - 1)) / MIN) * MIN, ml, done: i < o.done });
  }
  return out;
}

export type BottleState = { steps: BottleStep[]; next: BottleStep | null; dueCount: number; leftMl: number; finished: boolean };

export function bottleState(o: OpenBottle, now: number): BottleState {
  const steps = bottleSteps(o);
  const next = steps[o.done] ?? null;
  return {
    steps,
    next,
    dueCount: steps.filter((s) => !s.done && s.at <= now + MIN).length,
    leftMl: steps.slice(o.done).reduce((a, s) => a + s.ml, 0),
    finished: !next,
  };
}

/** Done covers every step that is due now, or at least one. */
export function tickBottle(o: OpenBottle, now: number): OpenBottle {
  const s = bottleState(o, now);
  if (s.finished) return o;
  return { ...o, done: Math.min(s.steps.length, o.done + Math.max(1, s.dueCount)) };
}

/** Changes the finish-by time. A fixed time is never sooner than 15 minutes from now. */
export function setFinishBy(o: OpenBottle, choice: FinishChoice, now: number, ratePerMin: number): OpenBottle {
  const next: OpenBottle =
    choice === 'plan'
      ? { ...o, by: o.start + autoMinutes(o.size, ratePerMin) * MIN, byAuto: true }
      : { ...o, by: Math.max(now + 15 * MIN, o.start + choice * MIN), byAuto: false };
  return { ...next, done: Math.min(o.done, bottleSteps(next).length - 1) };
}

/** Sips for an amount, as numbers for i18n: under 25 ml is 1 to 2 sips. */
export function sips(ml: number): { lo: number; hi: number } {
  if (ml <= 25) return { lo: 1, hi: 2 };
  const lo = Math.max(1, Math.round(ml / 30));
  return { lo, hi: lo + 1 };
}

/**
 * Splits a finished bottle into parts of about 100 ml spread from start to end, so the
 * water plan sees it drunk over time. Short spans or small amounts are one part at the end.
 */
export function splitDrink(total: number, startMs: number, endMs: number, dayStartMs: number): BottlePart[] {
  const from = Math.max(startMs, dayStartMs);
  const span = endMs - from;
  if (span < 20 * MIN || total < 150) return [{ ml: total, at: endMs }];
  const n = Math.max(2, Math.min(12, Math.round(total / 100)));
  const base = Math.floor(total / n / 5) * 5;
  const extra = Math.round((total - base * n) / 5);
  let used = 0;
  const out: BottlePart[] = [];
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? total - used : base + (i >= n - extra ? 5 : 0);
    used += ml;
    out.push({ ml, at: Math.round((from + ((i + 1) * span) / n) / MIN) * MIN });
  }
  return out;
}
