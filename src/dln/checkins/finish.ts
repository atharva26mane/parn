// Saving a finished check-in, and the done card. Ports `finish`, `addEntry` and `summary` of the check-in block
// (index.html ~11980-12026). Pure: it returns what to save; the caller applies it in this order:
// settings.mealTimes, wp2 saveCheckin(wp2Ci) then `waterLine` at the top of the lines, entries, signals, marks.
import type { AllData, Entry, Settings } from '../storage/types';
import { getCurrentHHMM, getTodayKey } from '../time/day';
import { URINE, URINE_TO_PLAN, SIGS, type FoodAnswer } from './cards';
import type { MedsAnswer, MealsAnswer, Signals } from './answers';
import { ckMeals, nextSlot, TITLE, windows, type Meal, type Slot } from './slots';
import { ckNowMin, ckToMin, fmtT, hm } from './time';
import { welcomeAnswered, welcomeSleepFace } from '../welcome/state';

export interface Wp2Checkin {
  sleep?: number;
  urine?: number;
  thirst?: number;
  activity?: number;
}

export interface FinishInput {
  slot: Slot;
  /** answers by card id */
  a: Record<string, unknown>;
  /** cards answered with Next (not skipped) */
  done: Record<string, boolean>;
  settings: Settings;
  now: Date;
  /** `window.__wp2ui` is there (signals are sent only then) */
  wp2Available: boolean;
  /** the diary, to read today's morning welcome (its sleep quality stands in for a skipped sleep card) */
  data?: AllData;
}

export interface NewEntry {
  cat: string;
  text: string;
  /** null = the time now */
  time: string | null;
}

export interface FinishResult {
  /** saved under the slot with `at` */
  out: Record<string, unknown>;
  /** new SETTINGS.mealTimes, or null when unchanged */
  mealTimes: Record<string, string> | null;
  /** for `__wp2ui.saveCheckin`, or null when nothing to send */
  wp2Ci: Wp2Checkin | null;
  entries: NewEntry[];
  /** [kind, value] for `__wp2ui.setSignal` */
  signals: [string, number][];
  /** marks to save, in order */
  marks: [Slot, Record<string, unknown>][];
  lines: string[];
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function finishCheckin(i: FinishInput): FinishResult {
  const { a, slot } = i;
  const out: Record<string, unknown> = {};
  Object.keys(a).forEach((k) => {
    out[k] = a[k];
  });
  const lines: string[] = [];
  const entries: NewEntry[] = [];
  const signals: [string, number][] = [];
  const marks: [Slot, Record<string, unknown>][] = [];
  let mealTimes: Record<string, string> | null = null;
  let wp2Ci: Wp2Checkin | null = null;
  const curMeals = (): Record<Meal, string> => ckMeals(mealTimes ? { ...i.settings, mealTimes } : i.settings);

  if (slot === 'wake') {
    const ci: Wp2Checkin = {};
    const n = (k: string): number | null => (a[k] == null ? null : (a[k] as number));
    // welcome quality 5 (great) .. 1 (bad) = face 0 .. 4, so the plan still hears about poor sleep
    // (old: `a.sleep = 5 - ws.quality`; `out` was copied before, so it does not get it)
    const ws = a.sleep == null && i.data ? welcomeAnswered(i.data, i.settings, getTodayKey(i.now)) : null;
    const wf = welcomeSleepFace(ws);
    const sl = wf != null ? wf : n('sleep');
    const ur = n('urine');
    if (sl != null) ci.sleep = sl <= 1 ? 0 : sl === 2 ? 1 : 2;
    if (ur != null) ci.urine = URINE_TO_PLAN[ur];
    if (a.thirst != null) ci.thirst = a.thirst as number;
    if (a.activity != null) ci.activity = a.activity as number;
    const ml = a.meals as MealsAnswer | undefined;
    if (i.done.meals && ml) {
      mealTimes = Object.assign({}, i.settings.mealTimes || {}, ml) as Record<string, string>;
      lines.push(
        'Meals set: breakfast ' +
          fmtT(ml.breakfast) +
          ', lunch ' +
          fmtT(ml.lunch) +
          ', dinner ' +
          fmtT(ml.dinner) +
          '.',
      );
    }
    if (Object.keys(ci).length) wp2Ci = ci;
    if (ur != null && ur >= 4) lines.push(URINE[ur][2]);
    const md = a.meds as MedsAnswer | undefined;
    if (md && md.took && md.took.length) {
      md.took.forEach((x) => entries.push({ cat: 'medicines', text: x, time: null }));
      lines.push('Logged: ' + md.took.join(', ') + '.');
    }
    // the morning check-in near breakfast stands in for the breakfast one
    const nm = ckNowMin(i.now);
    const bw = windows(mealTimes ? { ...i.settings, mealTimes } : i.settings)[1];
    if (nm >= bw.from - 30 && nm <= bw.to) {
      out._merged = 1;
      marks.push(['breakfast', { merged: 1 }]);
    }
  } else {
    Object.keys(a).forEach((k) => {
      if (k.indexOf('food_') === 0) {
        const f = a[k] as FoodAnswer;
        const ml = k.slice(5);
        if (f.qty === 'skipped') {
          lines.push('Noted: you skipped ' + ml + '.');
          return;
        }
        if (f.items && f.items.length) {
          entries.push({
            cat: 'food',
            text: f.items.join(', ') + (f.qty !== 'normal' ? ' (' + f.qty + ')' : ''),
            time: curMeals()[ml as Meal],
          });
          lines.push(cap(ml) + ' logged: ' + f.items.join(', ') + '.');
        }
      }
      if (k.indexOf('time_') === 0) {
        const o = ([0, 15, 30, 60, -30, 'skip'] as const)[a[k] as number];
        const ml2 = k.slice(5) as Meal;
        if (typeof o === 'number' && o !== 0) {
          const mt: Record<string, string> = Object.assign({}, curMeals());
          mt[ml2] = hm((ckToMin(mt[ml2]) ?? 0) + o);
          mealTimes = Object.assign({}, mealTimes || i.settings.mealTimes || {}, mt);
          lines.push(cap(ml2) + ' moved to ' + fmtT(mt[ml2]) + '. The water plan follows.');
        } else if (o === 'skip') lines.push('Okay, no ' + ml2 + '. Keep sipping water.');
      }
    });
    const sg = a.signals as Signals | undefined;
    if (sg) {
      let any = 0;
      SIGS.forEach((x) => {
        if (sg[x[0]] && i.wp2Available) {
          signals.push([x[0], x[1]]);
          any++;
        }
      });
      if (any) lines.push('Your next sip changed to match how you feel.');
    }
    const tm = a.tomorrow as string[] | undefined;
    if (tm && tm.length) lines.push(tm.length + (tm.length === 1 ? ' to-do' : ' to-dos') + ' ready for tomorrow.');
  }
  marks.push([slot, out]);
  return { out, mealTimes, wp2Ci, entries, signals, marks, lines };
}

export interface Wp2PlanLike {
  goal: number;
  goalPct?: number;
  next?: { ml: number; at: number } | null;
}
/** "Water today: 2,600 ml (+8% from usual). Next sip 250 ml at 9:00 am." — put first in the lines after saveCheckin. */
export function waterLine(P: Wp2PlanLike, hmFn: (m: number) => string = hm): string {
  return (
    'Water today: ' +
    String(P.goal).replace(/\B(?=(\d{3})+(?!\d))/g, ',') +
    ' ml' +
    (P.goalPct ? ' (' + (P.goalPct > 0 ? '+' : '') + P.goalPct + '% from usual)' : '') +
    (P.next ? '. Next sip ' + P.next.ml + ' ml at ' + fmtT(hmFn(P.next.at)) : '') +
    '.'
  );
}

/** `addEntry`: the entry to push to today's list (time defaults to now). */
export function makeEntry(
  e: NewEntry,
  now: Date,
  rand: () => string = () => Math.random().toString(36).slice(2, 7),
): Entry {
  return {
    id: now.getTime() + '-' + rand(),
    text: e.text,
    cat: e.cat,
    time: e.time || getCurrentHHMM(now),
    createdAt: now.getTime(),
  };
}
/** Adds entries to today (4 AM day). Returns new data. */
export function addEntries(data: AllData, list: NewEntry[], now: Date, rand?: () => string): AllData {
  if (!list.length) return data;
  const key = getTodayKey(now);
  const next: AllData = { ...data };
  next[key] = [...(Array.isArray(data[key]) ? data[key] : []), ...list.map((e) => makeEntry(e, now, rand))];
  return next;
}

export interface DoneCard {
  head: string;
  lines: string[];
  /** "Saved." when there are no lines */
  empty: string | null;
  next: string | null;
}
/** The last card. `settings` should already hold the new check-in marks (the old code drew it after saving). */
export function doneCard(slot: Slot, lines: string[], settings: Settings, now: Date): DoneCard {
  const nx = nextSlot(settings, now);
  const name = (settings.name || '').split(' ')[0];
  const head = {
    wake: 'You are set for today' + (name ? ', ' + name : ''),
    breakfast: 'Enjoy your breakfast',
    lunch: 'Enjoy your lunch',
    dinner: 'Enjoy your dinner',
    sleep: 'Good night' + (name ? ', ' + name : ''),
  }[slot];
  return {
    head,
    lines,
    empty: lines.length ? null : 'Saved.',
    next:
      nx && slot !== 'sleep'
        ? 'Next check-in: ' + TITLE[nx.id].toLowerCase() + ', around ' + fmtT(hm(nx.from + 20)) + '.'
        : null,
  };
}
