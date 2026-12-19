// The water bottle: start it, sip it in steps until a finish-by time, then log it as a few parts.
// Ported from Daily Log. Times are in ms; all words live in i18n.

export const BOTTLE_OPEN_MS = 8 * 3600e3;
export const BOTTLE_MIN_ML = 100;
export const BOTTLE_MAX_ML = 5000;
export const FINISH_CHOICES = ['plan', 60, 90, 120, 180] as const;
export type FinishChoice = (typeof FINISH_CHOICES)[number];

/**
 * A catch-up plan made when the drinking fell behind: what was left at `at` is drunk in steps of at most 250 ml,
 * `gap` minutes apart, from `at` on. `to` is the finish time it aims for; the steps run later when they need to.
 * `base` is the ml drunk from the bottle at that moment and `kept` how many steps were done.
 */
export type BottleReplan = { at: number; to: number; base: number; kept: number; gap?: number };
/**
 * `gap`: minutes between catch-up steps (15 or 20, from today's urine). `stop`: no step is planned after this time
 * (2 hours before bedtime).
 */
/**
 * `mix`: quick water added while this bottle is open counts in it ('in') or is kept apart ('apart'); asked once
 * per bottle. `apart`: ids of the water logs kept apart, which never count toward the bottle.
 */
export type OpenBottle = { start: number; size: number; by: number; byAuto: boolean; done: number; re?: BottleReplan; gap?: number; stop?: number; mix?: BottleMix; apart?: string[] };
export type BottleMix = 'in' | 'apart';
/** `mark` is how much of the bottle should be gone once this step is drunk. */
export type BottleStep = { i: number; at: number; ml: number; mark: number; done: boolean };
export type BottlePart = { ml: number; at: number };

const MIN = 60000;
/** No single step asks for more than this. */
export const STEP_MAX_ML = 250;
/** Steps are never closer than this. */
export const MIN_GAP_MIN = 15;
/** Catch-up steps are this far apart when there is no urine data today. */
export const DEFAULT_GAP_MIN = 20;
/** No bottle steps in the last 2 hours before bedtime. */
export const BED_QUIET_MS = 2 * 60 * MIN;
/** A step counts as late, and the rest is planned again, once it is this far behind. */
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

/** Bedtime as the time after which no step is planned. */
export const stopBefore = (bedMs: number | null | undefined) => (bedMs == null ? undefined : bedMs - BED_QUIET_MS);

export function startBottle(size: number, start: number, ratePerMin: number, opts: { gap?: number; bedMs?: number | null } = {}): OpenBottle {
  const o: OpenBottle = { start, size, by: start + autoMinutes(size, ratePerMin) * MIN, byAuto: true, done: 0 };
  if (opts.gap) o.gap = opts.gap;
  const stop = stopBefore(opts.bedMs);
  if (stop != null) o.stop = stop;
  return o;
}

/** Fewest steps so that none is over 250 ml (amounts are spread in 5 ml units, so 245 leaves room). */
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

/** Every step as planned, before the bedtime cut and before anything is marked done. */
function plannedSteps(o: OpenBottle): BottleStep[] {
  const size = o.size || 500;
  const span = Math.max(MIN, o.by - o.start);
  const n = Math.max(2, Math.min(16, Math.round(span / MIN / (span > 100 * MIN ? 20 : 15)) + 1), stepsFor(size));
  // Never closer than 15 minutes: when the bottle needs more steps than fit, the finish moves later.
  const every = Math.max(span / (n - 1), MIN_GAP_MIN * MIN);
  const amounts = spread(size, n);
  let mark = 0;
  let out: BottleStep[] = amounts.map((ml, i) => {
    mark += ml;
    return { i, at: roundMin(o.start + i * every), ml, mark, done: false };
  });
  const re = o.re;
  if (re) {
    const kept = out.slice(0, Math.min(re.kept, out.length));
    const left = Math.max(0, size - re.base);
    const gap = (re.gap ?? o.gap ?? DEFAULT_GAP_MIN) * MIN;
    const room = Math.max(0, re.to - re.at);
    // Enough steps that none is over 250 ml, and more, smaller ones when there is time for them at this gap.
    const m = left > 0 ? Math.max(stepsFor(left), Math.min(16, Math.floor(room / gap) + 1)) : 0;
    const step = m > 1 ? Math.max(gap, room / (m - 1)) : 0;
    let reMark = re.base;
    out = [
      ...kept,
      ...spread(left, Math.max(1, m)).slice(0, m).map((ml, j) => {
        reMark += ml;
        return { i: kept.length + j, at: roundMin(re.at + j * step), ml, mark: reMark, done: false };
      }),
    ];
  }
  return out;
}

/**
 * Steps from the start to the finish-by time, about every 15 minutes (20 when over 100 minutes), 2 to 16 of
 * them, never more than 250 ml in one and never closer than 15 minutes. After a catch-up plan, the steps done by
 * then stay and what was left is drunk from that moment on in steps of at most 250 ml. No step comes in the last
 * 2 hours before bedtime: those are left out.
 */
export function bottleSteps(o: OpenBottle, loggedMl = 0): BottleStep[] {
  const all = plannedSteps(o);
  const keptCount = o.re ? Math.min(o.re.kept, all.length) : 0;
  const steps = o.stop != null ? all.filter((s) => s.i < keptCount || s.at <= (o.stop as number)) : all;
  return steps.map((s) => ({ ...s, done: s.i < o.done || s.i < keptCount || s.mark <= loggedMl + MARK_SLACK_ML }));
}

export type BottleState = {
  steps: BottleStep[];
  /** The first step not done yet. */
  next: BottleStep | null;
  /** The step to drink to now: the last due one that is at most 250 ml away, or the next one. */
  target: BottleStep | null;
  /** ml to drink to reach the target's mark, never over 250. */
  targetMl: number;
  dueCount: number;
  /** ml drunk from the bottle so far: what was logged, or the marks ticked before logging counted. */
  drunkMl: number;
  leftMl: number;
  finished: boolean;
  /** The next step is more than 15 minutes late. */
  behind: boolean;
  /** When the last step is planned. */
  finishAt: number | null;
  /** The last step comes after the finish time that was set: "New finish 5:10 pm". */
  finishMoved: boolean;
  /** The bottle can't be finished before the 2 quiet hours before bed: the steps stop there. */
  stopsEarly: boolean;
};

export function bottleState(o: OpenBottle, now: number, loggedMl = 0): BottleState {
  const steps = bottleSteps(o, loggedMl);
  const doneSteps = steps.filter((s) => s.done);
  const lastDone = doneSteps[doneSteps.length - 1];
  const drunkMl = Math.min(o.size, Math.max(loggedMl, lastDone ? lastDone.mark : 0));
  const open = steps.filter((s) => !s.done);
  const next = drunkMl >= o.size ? null : (open[0] ?? null);
  const due = next ? open.filter((s) => s.at <= now + MIN) : [];
  const near = due.filter((s) => s.mark - drunkMl <= STEP_MAX_ML);
  const target = next ? (near[near.length - 1] ?? next) : null;
  const last = steps[steps.length - 1];
  const stopsEarly = !!last ? last.mark < o.size : o.size > 0;
  return {
    steps,
    next,
    target,
    targetMl: target ? Math.min(STEP_MAX_ML, Math.max(5, Math.round((target.mark - drunkMl) / 5) * 5)) : 0,
    dueCount: due.length,
    drunkMl,
    leftMl: Math.max(0, o.size - drunkMl),
    finished: drunkMl >= o.size || (!next && !stopsEarly),
    behind: !!next && next.at < now - BEHIND_MS,
    finishAt: last ? last.at : null,
    finishMoved: !!last && last.at > o.by + MIN,
    stopsEarly,
  };
}

/**
 * When the next step is more than 15 minutes late, plans what is left again from now: steps of at most 250 ml,
 * `gap` minutes apart (15 or 20). When that runs past the finish time, the finish moves later; steps never get
 * bigger. Returns the same bottle when nothing is late. `bedMs` sets the 2 quiet hours before bed.
 */
export function catchUp(o: OpenBottle, now: number, loggedMl: number, bedMs: number | null, gap?: number): OpenBottle {
  const s = bottleState(o, now, loggedMl);
  if (!s.behind) return o;
  const to = Math.max(now, o.by);
  const out: OpenBottle = { ...o, re: { at: now, to, base: s.drunkMl, kept: s.steps.filter((x) => x.done).length, gap: gap ?? o.gap ?? DEFAULT_GAP_MIN } };
  const stop = stopBefore(bedMs);
  if (stop != null) out.stop = stop;
  return out;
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

// ---------- Daily Log Next PR 40: no double logs, water kept apart, "nothing to log" ----------

/** What is still to log when a bottle is finished: its size (or the part drunk) minus the water already logged for it; 0 when under 5 ml. */
export function bottleRestToLog(total: number, had: number): number {
  const rest = Math.round(total - had);
  return rest >= 5 ? rest : 0;
}

/**
 * Quick water while a bottle is open: is it kept apart (the person said so earlier for this bottle), and should we
 * ask once whether it counts in the bottle? With no open bottle, neither.
 */
export function quickWaterChoice(open: OpenBottle | null): { apart: boolean; ask: boolean } {
  if (!open) return { apart: false, ask: false };
  return { apart: open.mix === 'apart', ask: !open.mix };
}

/** The bottle after a quick-water answer: 'in' just remembers the answer; 'apart' also keeps this log out of the bottle. */
export function withMix(open: OpenBottle, mix: BottleMix, logId?: string): OpenBottle {
  const apart = open.apart ?? [];
  if (mix === 'apart' && logId && !apart.includes(logId)) return { ...open, mix, apart: [...apart, logId] };
  return { ...open, mix };
}

/** Water that counts toward the bottle: every water log since it started, except the ones kept apart. */
export function countedMl(logs: { id: string; ml: number }[], open: Pick<OpenBottle, 'apart'>): number {
  const apart = new Set(open.apart ?? []);
  return logs.reduce((a, l) => (apart.has(l.id) ? a : a + l.ml), 0);
}

/**
 * Why "Drank it" has nothing to log: no bottle is open, the open one is too old (over 8 hours), or all its sips are
 * done. null when there is a step to log.
 */
export type NothingToLog = 'none' | 'old' | 'done';
export function nothingToLog(saved: OpenBottle | null, now: number, loggedMl = 0): NothingToLog | null {
  if (!saved) return 'none';
  if (!isOpen(saved, now)) return 'old';
  const s = bottleState(saved, now, loggedMl);
  return s.target ? null : 'done';
}

/** Amount for a part of the bottle (all, 3/4, 1/2, 1/4), rounded to 5 ml. */
export function bottleFracMl(total: number, frac: number): number {
  return Math.round((total * frac) / 5) * 5;
}

/**
 * The bottle answers in chat before the AI (Daily Log Next `bottleChat`): "started my bottle", "finished my
 * bottle", "drank half the bottle". Returns a code for the reply (words live in i18n) and what to do; null when the
 * text is not about the bottle. For a finish, `ml` is what the person drank; log only `bottleRestToLog(ml, had)`.
 */
export type BottleChat =
  | { reply: 'needSize'; act: null }
  | { reply: 'alreadyOpen'; act: null; size: number; start: number }
  | { reply: 'started'; act: { type: 'start' }; size: number }
  | { reply: 'finished'; act: { type: 'finish'; ml: number }; from: number | null };
export function bottleChat(text: string, b: { size: number; open: OpenBottle | null }): BottleChat | null {
  const t = String(text || '').toLowerCase();
  if (!/\b(bottle|flask|tumbler)\b/.test(t)) return null;
  const finishWord = /\b(finish|finished|done|drank|drunk|completed|empty|emptied|had)\b/;
  if (/\b(start|started|starting|filled|refilled|new)\b/.test(t) && !finishWord.test(t)) {
    if (!b.size) return { reply: 'needSize', act: null };
    if (b.open) return { reply: 'alreadyOpen', act: null, size: b.open.size, start: b.open.start };
    return { reply: 'started', act: { type: 'start' }, size: b.size };
  }
  if (!finishWord.test(t)) return null;
  const total = (b.open && b.open.size) || b.size;
  if (!total) return { reply: 'needSize', act: null };
  const frac = /\bhalf\b/.test(t) ? 0.5 : /\b(quarter|a fourth)\b/.test(t) ? 0.25 : /\bthree[- ]quarters?\b/.test(t) ? 0.75 : 1;
  return { reply: 'finished', act: { type: 'finish', ml: bottleFracMl(total, frac) }, from: b.open ? b.open.start : null };
}
