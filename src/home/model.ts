// What Home shows next: the next thing to do, the rest of today in time order, and to-dos that are late.
// Ported from Daily Log's Home (home-next: items, nextCard, row). Pure: the screen passes in today's data.
import { dayMinutes, nowDayMinutes } from '../logic/checkinSlots';
import { bottleState, DEFAULT_GAP_MIN, type OpenBottle } from '../logic/bottle';
import type { Plan } from '../plan/engine';
import type { MealReason } from '../reminders/mealLink';
import type { UrineNudge } from '../logic/urine';

export type HomeTodo = { id: string; title: string; due_day_key: string; done: number; time?: string | null };
/** `why` is set for a reminder tied to a meal: today's time from the logged meal or the usual time. */
export type HomeReminder = { id: string; title: string; time: string; repeat: 'once' | 'daily'; once_day_key: string | null; why?: MealReason | null };

/** `at` is in day minutes (after midnight counts on, so 00:30 is 1470); null means any time today. */
export type HomeItem =
  | { kind: 'water'; key: string; at: number; ml: number; due: boolean; why?: UrineNudge | null; src?: 'first' | 'glass' }
  | { kind: 'bottle'; key: string; at: number; ml: number; mark: number; due: boolean; info?: BottleInfo }
  | { kind: 'todo'; key: string; id: string; text: string; at: number | null }
  | { kind: 'reminder'; key: string; id: string; text: string; at: number; why?: MealReason | null };

export type LateTodo = { id: string; text: string; why: 'earlierDay' | 'wasDue'; at: number | null };

export type HomeModel = { next: HomeItem | null; later: HomeItem[]; hidden: number; late: LateTodo[] };

/** Water belongs to the Water screen, so only this many sips show under Later today. */
export const LATER_SIPS = 2;
export const LATER_MAX = 8;

/**
 * What Next up says about the open bottle (DLN bottleStepText / bottleStepSub): its size, whether it is catching
 * up (re-planned after falling behind), what is left, the gap between catch-up steps, when the last step is, a
 * later finish when the plan moved it, and what can stay in the bottle when the steps stop 2 hours before bed.
 */
export type BottleInfo = { size: number; catchUp: boolean; left: number; gap: number; endAt: number; newBy: number | null; short: number; stepAt: number };

/** The open bottle's next step for Home: the mark to drink to, by when, and how much that is. */
export type HomeBottleStep = { at: Date; ml: number; mark: number; due: boolean; info?: BottleInfo };

const toDayMin = (d: Date) => nowDayMinutes(d);

/** The bottle step Home shows, or null when no bottle is open or it is all drunk. */
export function homeBottleStep(open: OpenBottle | null, loggedMl: number, now: Date): HomeBottleStep | null {
  if (!open) return null;
  const s = bottleState(open, now.getTime(), loggedMl);
  if (!s.target) return null;
  const last = s.steps[s.steps.length - 1];
  const info: BottleInfo = {
    size: open.size,
    catchUp: !!open.re && s.target.i >= open.re.kept,
    left: s.leftMl,
    gap: open.re?.gap ?? open.gap ?? DEFAULT_GAP_MIN,
    endAt: s.finishAt ?? open.by,
    newBy: s.finishMoved && s.finishAt != null ? s.finishAt : null,
    short: s.stopsEarly && last ? Math.max(0, open.size - last.mark) : 0,
    stepAt: s.target.at,
  };
  return { at: new Date(s.target.at), ml: s.targetMl, mark: s.target.i + 1, due: s.target.at <= now.getTime() + 60_000, info };
}
const kindOrder = (x: HomeItem) => (x.kind === 'water' || x.kind === 'bottle' ? 0 : x.kind === 'reminder' ? 1 : 2);

/**
 * `all` shows the whole day (See the whole day) instead of the short list. While a bottle is open, its next
 * step is the one thing Next up shows and the regular sips stay off Home until it is finished or stopped.
 */
export function homeModel(input: { now: Date; today: string; plan: Plan | null; todos: HomeTodo[]; reminders: HomeReminder[]; all?: boolean; bottle?: HomeBottleStep | null; glass?: GlassInput }): HomeModel {
  const { now, today, plan, todos, reminders, all: whole, bottle } = input;
  const nowMin = nowDayMinutes(now);
  const items: HomeItem[] = [];
  const late: LateTodo[] = [];

  const planOn = plan && plan.dayKey === today && (plan.state === 'active' || plan.state === 'beforeWake');
  if (planOn && plan.nextSip && !bottle) {
    const at = toDayMin(plan.nextSip.at);
    const due = plan.nextSip.at.getTime() <= now.getTime();
    items.push({ kind: 'water', key: `w${plan.nextSip.at.getTime()}`, at: due ? nowMin : at, ml: plan.nextSip.ml, due, why: plan.urine ?? null });
    for (const s of plan.slots) {
      if (s.at.getTime() === plan.nextSip.at.getTime() || s.ml <= 0) continue;
      items.push({ kind: 'water', key: `w${s.at.getTime()}`, at: toDayMin(s.at), ml: s.ml, due: false });
    }
  }

  for (const t of todos) {
    if (t.done || t.due_day_key > today) continue;
    const at = dayMinutes(t.time ?? null);
    if (t.due_day_key < today) late.push({ id: t.id, text: t.title, why: 'earlierDay', at: null });
    else if (at !== null && at < nowMin) late.push({ id: t.id, text: t.title, why: 'wasDue', at });
    else items.push({ kind: 'todo', key: `t${t.id}`, id: t.id, text: t.title, at });
  }

  for (const r of reminders) {
    if (r.repeat === 'once' && r.once_day_key !== today) continue;
    if (r.why?.skipped) continue;
    const at = r.why?.at ? toDayMin(r.why.at) : dayMinutes(r.time);
    if (at !== null && at >= nowMin) items.push({ kind: 'reminder', key: `r${r.id}`, id: r.id, text: r.title, at, ...(r.why ? { why: r.why } : {}) });
  }

  const timed = items.filter((x) => x.at !== null).sort((a, b) => (a.at as number) - (b.at as number) || kindOrder(a) - kindOrder(b));
  const open = items.filter((x) => x.at === null);
  const all = [...timed, ...open];
  const bottleItem: HomeItem | null = bottle
    ? { kind: 'bottle', key: `b${bottle.at.getTime()}`, at: bottle.due ? nowMin : toDayMin(bottle.at), ml: bottle.ml, mark: bottle.mark, due: bottle.due, ...(bottle.info ? { info: bottle.info } : {}) }
    : null;
  const planSip = items.some((x) => x.kind === 'water');
  const fb = !bottleItem && !planSip && input.glass ? fallbackGlass(input.glass, nowMin, all.length > 0) : null;
  const first = all[0] ?? null;
  const useFb = !!fb && (!first || !(first.kind === 'water' && first.due));
  const next = bottleItem ?? (useFb ? fb : first);
  const rest = bottleItem || useFb ? all : all.slice(1);
  let sips = 0;
  const shown = whole ? rest : rest.filter((x) => x.kind !== 'water' || ++sips <= LATER_SIPS).slice(0, LATER_MAX);
  return { next, later: shown, hidden: rest.length - shown.length, late };
}

/** What the fallback glass needs: today's water so far, the goal, wake and bed times and the glass size. */
export type GlassInput = { total: number; goal: number; wake: string | null; bed: string | null; glass: number };

/**
 * With no water plan sip today, the first glass of the morning is still due now, and while today's goal is open
 * there is always a next glass, so "All set" only shows when nothing is left (Daily Log Next fallbackSip).
 */
export function fallbackGlass(g: GlassInput, nowMin: number, hasItems: boolean): HomeItem | null {
  if (g.total >= g.goal) return null;
  const wake = dayMinutes(g.wake) ?? 390;
  const bed = dayMinutes(g.bed) ?? 1380;
  if (nowMin < wake - 30 || nowMin > bed) return null;
  const ml = g.glass > 0 ? g.glass : 250;
  if (g.total === 0 && nowMin < 12 * 60) return { kind: 'water', key: 'wfirst', at: nowMin, ml, due: true, src: 'first' };
  if (!hasItems) return { kind: 'water', key: 'wglass', at: nowMin, ml, due: true, src: 'glass' };
  return null;
}

/** DLN sipText: the size of a sip in words, as a key under home.glassWords. */
export function glassWord(ml: number): 'sip' | 'sips' | 'mouthfuls' | 'half' | 'small' | 'glass' | 'big' | null {
  if (ml <= 0) return null;
  if (ml <= 20) return 'sip';
  if (ml <= 45) return 'sips';
  if (ml <= 80) return 'mouthfuls';
  if (ml <= 140) return 'half';
  if (ml <= 210) return 'small';
  if (ml <= 300) return 'glass';
  return 'big';
}

/** "in 25 min", "in 1 h 10 min" as i18n parts; 0 or less is now. */
export function untilParts(at: number, nowMin: number): { key: 'now' | 'min' | 'hours' | 'hoursMin'; h: number; m: number } {
  const d = Math.round(at - nowMin);
  if (d <= 0) return { key: 'now', h: 0, m: 0 };
  if (d < 60) return { key: 'min', h: 0, m: d };
  const h = Math.floor(d / 60);
  const m = d % 60;
  return { key: m ? 'hoursMin' : 'hours', h, m };
}

/** Day minutes back to a Date today, for showing with the phone's own time format. */
export function minutesToDate(at: number, now: Date): Date {
  const base = new Date(now);
  // Day minutes past midnight belong to the same day (4 AM rule): before 4 AM the base is already the next calendar day.
  const nowMin = nowDayMinutes(now);
  base.setSeconds(0, 0);
  base.setMinutes(base.getMinutes() + (at - nowMin));
  return base;
}

/** Hello line by time of day. */
export function greetingKey(now: Date): 'morning' | 'afternoon' | 'evening' | 'night' {
  const h = now.getHours();
  if (h < 4) return 'night';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 21) return 'evening';
  return 'night';
}
