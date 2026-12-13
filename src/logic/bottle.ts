// The water bottle: start it, sip it in steps until a finish-by time, then log it as a few parts.
// Ported from Daily Log. Times are in ms; all words live in i18n.

export const BOTTLE_OPEN_MS = 8 * 3600e3;
export const BOTTLE_MIN_ML = 100;
export const BOTTLE_MAX_ML = 5000;
export const FINISH_CHOICES = ['plan', 60, 90, 120, 180] as const;
export type FinishChoice = (typeof FINISH_CHOICES)[number];

/**
 * A catch-up plan made when the drinking fell behind: what was left at `at` is spread evenly until `to`.
 * `base` is the ml drunk from the bottle at that moment and `kept` how many steps were done.
 */
export type BottleReplan = { at: number; to: number; base: number; kept: number };
export type OpenBottle = { start: number; size: number; by: number; byAuto: boolean; done: number; re?: BottleReplan };
/** `mark` is how much of the bottle should be gone once this step is drunk. */
export type BottleStep = { i: number; at: number; ml: number; mark: number; done: boolean };
export type BottlePart = { ml: number; at: number };

const MIN = 60000;
/** No single step asks for more than this. */
export const STEP_MAX_ML = 500;
/** A step counts as late, and the rest is spread again, once it is this far behind. */
export const BEHIND_MS = 15 * MIN;
/** Water logged within this much of a mark counts as reaching it. */
const MARK_SLACK_ML = 10;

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

/** Fewest steps so that none is over 500 ml (amounts are spread in 5 ml units, so 495 leaves room). */
function stepsFor(ml: number): number {
  return Math.ceil(ml / (STEP_MAX_ML - 5));
}

/** Splits `total` into `n` amounts in 5 ml units that differ by at most 5; the last one takes what is left. */
function spread(total: number, n: number): number[] {
  const units = Math.floor(total / 5);
  const base = Math.floor(units / n);
  const extra = units - base * n;
  const out: number[] = [];
  let used = 0;
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? total - used : (base + (i >= n - extra ? 1 : 0)) * 5;
    used += ml;
    out.push(ml);
  }
  return out;
}

const roundMin = (ms: number) => Math.round(ms / MIN) * MIN;

/**
 * Steps from the start to the finish-by time, about every 15 minutes (20 when over 100 minutes), 2 to 16 of
 * them, and never more than 500 ml in one. After a catch-up plan, the steps done by then stay and what was
 * left is spread from that moment to its end.
 */
export function bottleSteps(o: OpenBottle, loggedMl = 0): BottleStep[] {
  const size = o.size || 500;
  const span = Math.max(MIN, o.by - o.start);
  const n = Math.max(2, Math.min(16, Math.round(span / MIN / (span > 100 * MIN ? 20 : 15)) + 1), stepsFor(size));
  const amounts = spread(size, n);
  let mark = 0;
  let out: BottleStep[] = amounts.map((ml, i) => {
    mark += ml;
    return { i, at: roundMin(o.start + (i * span) / (n - 1)), ml, mark, done: false };
  });
  const re = o.re;
  if (re) {
    const kept = out.slice(0, Math.min(re.kept, out.length));
    const left = Math.max(0, size - re.base);
    const reSpan = Math.max(MIN, re.to - re.at);
    const gap = reSpan > 100 * MIN ? 20 : 15;
    const m = left > 0 ? Math.max(1, Math.round(reSpan / MIN / gap), stepsFor(left)) : 0;
    let reMark = re.base;
    out = [
      ...kept,
      ...spread(left, Math.max(1, m)).slice(0, m).map((ml, j) => {
        reMark += ml;
        return { i: kept.length + j, at: roundMin(re.at + ((j + 1) * reSpan) / m), ml, mark: reMark, done: false };
      }),
    ];
  }
  const keptCount = re ? Math.min(re.kept, out.length) : 0;
  return out.map((s) => ({ ...s, done: s.i < o.done || s.i < keptCount || s.mark <= loggedMl + MARK_SLACK_ML }));
}

export type BottleState = {
  steps: BottleStep[];
  /** The first step not done yet. */
  next: BottleStep | null;
  /** The step to drink to now: the last one that is due, or the next one. */
  target: BottleStep | null;
  /** ml to drink to reach the target's mark. */
  targetMl: number;
  dueCount: number;
  /** ml drunk from the bottle so far: what was logged, or the marks ticked before logging counted. */
  drunkMl: number;
  leftMl: number;
  finished: boolean;
  /** The next step is more than 15 minutes late. */
  behind: boolean;
};

export function bottleState(o: OpenBottle, now: number, loggedMl = 0): BottleState {
  const steps = bottleSteps(o, loggedMl);
  const doneSteps = steps.filter((s) => s.done);
  const lastDone = doneSteps[doneSteps.length - 1];
  const drunkMl = Math.min(o.size, Math.max(loggedMl, lastDone ? lastDone.mark : 0));
  const open = steps.filter((s) => !s.done);
  const next = drunkMl >= o.size ? null : (open[0] ?? null);
  const due = next ? open.filter((s) => s.at <= now + MIN) : [];
  const target = next ? (due[due.length - 1] ?? next) : null;
  return {
    steps,
    next,
    target,
    targetMl: target ? Math.max(5, Math.round((target.mark - drunkMl) / 5) * 5) : 0,
    dueCount: due.length,
    drunkMl,
    leftMl: Math.max(0, o.size - drunkMl),
    finished: !next,
    behind: !!next && next.at < now - BEHIND_MS,
  };
}

/**
 * When the next step is more than 15 minutes late, spreads what is left evenly from now until the finish-by
 * time, or bedtime if that is sooner, and never sooner than 15 minutes from now. Returns the same bottle
 * when nothing is late.
 */
export function catchUp(o: OpenBottle, now: number, loggedMl: number, bedMs: number | null): OpenBottle {
  const s = bottleState(o, now, loggedMl);
  if (!s.behind) return o;
  const end = bedMs != null && bedMs > now ? Math.min(o.by, bedMs) : o.by;
  const to = Math.max(now + BEHIND_MS, end);
  return { ...o, re: { at: now, to, base: s.drunkMl, kept: s.steps.filter((x) => x.done).length } };
}

/** Done covers every step that is due now, or at least one. Kept for bottles ticked before logging counted. */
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
  // A new finish time makes new steps, so an old catch-up plan no longer applies.
  const fresh: OpenBottle = { ...next };
  delete fresh.re;
  return { ...fresh, done: Math.min(o.done, bottleSteps(fresh).length - 1) };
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
