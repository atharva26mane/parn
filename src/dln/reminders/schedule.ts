// The alert schedule for the next ~30 hours (pure). Ports `toMin`, `context`, `R`, `atMin`, `buildSchedule`
// (window.__buildSchedule) and `goFor` from the reminders block (index.html ~6524-6634, 6644).
// Water plan / bottle plan alerts belong to other modules: pass them in as functions of the horizon.
import type { AllData, CustomReminder, Settings } from '../storage/types';
import { getTodayKey, shiftDateKey, sortEntries } from '../time/day';
import { todoDays } from '../todos/dates';
import { getWaterTotal, extractWaterMl } from '../history/water';
import { modeGap, type GapCtx } from './waterGap';

export interface ScheduleItem {
  at: number;
  title: string;
  body: string;
  tag: string;
  channel?: string;
  [k: string]: unknown;
}

/** "HH:MM" -> minutes since midnight (no 4 AM shift). Junk gives NaN, as in the old code. */
export function remToMin(t: unknown): number {
  const p = String(t || '').split(':');
  return +p[0] * 60 + (+p[1] || 0);
}

export interface SchedCtx extends GapCtx {
  goals: string[];
  /** minutes of the last water entry today (sorted 4 AM order), or null */
  lastWater: number | null;
}

/** Old `context()`: this person's state from the log. `waterMl` / `waterTotal` default to the local copies. */
export function schedContext(
  settings: Settings,
  data: AllData,
  now: Date,
  target: number,
  waterMl: (text: string) => number = extractWaterMl,
  waterTotal = getWaterTotal,
): SchedCtx {
  const pr = settings.profile || {};
  const key = getTodayKey(now);
  const day = (k: string) => (Array.isArray(data[k]) ? data[k] : []);
  const es = day(key);
  const texts = day(shiftDateKey(key, -1))
    .concat(es)
    .map((e) => e.text || '');
  const waters = sortEntries(es.filter((e) => e.cat === 'water' && waterMl(e.text) > 0));
  return {
    now: now.getHours() * 60 + now.getMinutes(),
    wake: remToMin(pr.wake || '06:30'),
    bed: remToMin(pr.bed || '23:00'),
    target,
    total: waterTotal(es),
    activity: pr.activity || 'moderate',
    goals: pr.goals || [],
    texts,
    lastWater: waters.length ? remToMin(waters[waters.length - 1].time) : null,
  };
}

/** Old `R()`: the reminder settings with defaults filled in (does not change `settings`). */
export function remSettings(settings: Settings): { water: { on: boolean; mode: string }; custom: CustomReminder[] } {
  const r = settings.reminders || {};
  return { water: r.water || { on: true, mode: 'smart' }, custom: r.custom || [] };
}

/** Old `atMin`: local midnight of today (calendar day of `nowMs`) + dayOffset days + minutes. */
export function atMin(nowMs: number, dayOffset: number, minutes: number): number {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime() + dayOffset * 86400000 + minutes * 60000;
}

export interface ScheduleInput {
  now: Date;
  settings: Settings;
  ctx: SchedCtx;
  /** water plan v1 on (`__wp.on()`) */
  wpOn?: boolean;
  /** water plan v2 on (`__wp2ui.on()`) */
  wp2On?: boolean;
  /** `__wp2ui.reminders(horizon)` / `__wp.reminders(horizon)` (whichever is on) */
  planReminders?: (horizon: number) => ScheduleItem[];
  /** `__bottlePace.alerts(horizon)` */
  bottleAlerts?: (horizon: number) => ScheduleItem[];
}

const tasks = (n: number) => n + (n === 1 ? ' task is' : ' tasks are');

/** Custom reminders, to-dos, to-do nudges, bottle, water plan or the older smart water alerts. Max 14 (200 with a water plan). */
export function buildSchedule(i: ScheduleInput): ScheduleItem[] {
  const r = remSettings(i.settings);
  let out: ScheduleItem[] = [];
  const nowMs = i.now.getTime();
  const c = i.ctx;
  const horizon = nowMs + 30 * 3600000;
  const A = (d: number, m: number) => atMin(nowMs, d, m);
  // custom reminders
  r.custom.forEach((x) => {
    if (x.on === false) return;
    for (let d = 0; d <= 1; d++) {
      const at = A(d, remToMin(x.time));
      const dow = new Date(at).getDay();
      if (at <= nowMs + 60000 || at > horizon) continue;
      if (x.days && x.days.length && x.days.indexOf(dow) < 0) continue;
      out.push({ at, title: x.label || 'Reminder', body: 'Your reminder for ' + x.time, tag: 'c' + x.id });
    }
  });
  // to-dos: alerts at their time, plus a morning and an evening nudge for open tasks
  try {
    const tk = getTodayKey(i.now);
    const todos = (i.settings.todos || []).filter((t) => t && !t.done && t.due);
    todos.forEach((t) => {
      if (!t.time) return;
      const off = todoDays(tk, t.due);
      if (off < 0 || off > 1) return;
      const at = A(off, remToMin(t.time));
      if (at > nowMs + 60000 && at <= horizon) out.push({ at, title: 'To-do', body: t.text, tag: 't' + t.id });
    });
    // every-day to-dos: tomorrow's copy does not exist yet, so its alert is set from the saved pattern
    (i.settings.todoDaily || []).forEach((d) => {
      if (!d || !d.time) return;
      const at = A(1, remToMin(d.time));
      if (at > nowMs + 60000 && at <= horizon) out.push({ at, title: 'To-do', body: d.text, tag: 'td' + d.id });
    });
    const nT = todos.filter((t) => t.due <= tk).length;
    const nM = todos.filter((t) => t.due === shiftDateKey(tk, 1)).length;
    const amT = A(0, c.wake + 45);
    const pmT = A(0, 18 * 60 + 30);
    if (nT && amT > nowMs + 60000)
      out.push({
        at: amT,
        title: 'Your to-do today',
        body: tasks(nT) + ' waiting. Open Daily Log to see them.',
        tag: 'todo-am',
      });
    if (nT && pmT > nowMs + 60000)
      out.push({ at: pmT, title: 'Still to do today', body: tasks(nT) + ' still open.', tag: 'todo-pm' });
    if (nM) {
      const amM = A(1, c.wake + 45);
      if (amM <= horizon + 3600000)
        out.push({ at: amM, title: 'Your to-do today', body: tasks(nM) + ' planned for today.', tag: 'todo-am' });
    }
  } catch {
    /* as the old code: a broken to-do list skips the to-do alerts */
  }
  // an open bottle: one nudge to log it, and no water reminders while you are drinking it
  const bo = i.settings.bottleOpen;
  const bottleOn = !!(bo && bo.start && nowMs - bo.start < 6 * 3600000);
  if (bottleOn && bo) {
    const nb = bo.start + 3 * 3600000;
    if (nb > nowMs + 60000 && nb <= horizon)
      out.push({ at: nb, title: 'Your water bottle', body: 'Finished it? Tap to log it.', tag: 'bottle' });
  }
  if (bottleOn) {
    try {
      if (i.bottleAlerts) out = out.concat(i.bottleAlerts(horizon));
    } catch {
      /* ignored as before */
    }
  }
  // water plan (when it is on) or the older smart water reminders
  const wp2On = !!i.wp2On;
  const wpOn = !!i.wpOn || wp2On;
  if (wpOn) {
    if (!bottleOn) {
      try {
        if (i.planReminders) out = out.concat(i.planReminders(horizon));
      } catch {
        /* ignored as before */
      }
    }
  } else if (r.water.on !== false && c.total < c.target && !bottleOn) {
    const plan = modeGap(c, r.water.mode);
    const gap = plan.gap;
    const amt = Math.min(300, Math.max(150, Math.round((c.target - c.total) / 6 / 50) * 50));
    const last = c.lastWater;
    let t = last === null ? Math.max(c.now + 5, c.wake + 30) : Math.max(c.now + 5, last + gap);
    const mt0 = i.settings.mealTimes || {};
    const DEF = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;
    const meals = (['breakfast', 'lunch', 'dinner'] as const).map((k) => remToMin(mt0[k] || DEF[k]));
    let n = 0;
    while (t < c.bed && n < 7) {
      const mt = meals.filter((m) => t > m - 35 && t < m)[0];
      if (mt !== undefined) t = mt + 30;
      if (t >= c.bed) break;
      out.push({
        at: A(0, t),
        title: last === null && n === 0 ? 'No water yet today' : 'Time for water',
        body:
          'About ' +
          amt +
          ' ml now.' +
          (plan.reasons.length && n === 0
            ? ' ' + plan.reasons[0].charAt(0).toUpperCase() + plan.reasons[0].slice(1) + '.'
            : ''),
        tag: 'water',
      });
      t += gap;
      n++;
    }
    // tomorrow morning
    const tm = A(1, c.wake + 30);
    if (tm < horizon + 3600000)
      out.push({ at: tm, title: 'Good morning', body: 'Start the day with a glass of water.', tag: 'water' });
  }
  return out
    .filter((x) => x.at > nowMs)
    .sort((a, b) => a.at - b.at)
    .slice(0, wpOn ? 200 : 14);
}

/**
 * Which screen a tapped alert opens.
 * OLD-BUG: real to-do and custom reminder ids are base-36 times that start with a letter ("mj3k..."), so tags like
 * "tmj3k..." / "cmj3k..." do not match /^t\d/ or /^c\d/ and give '' (nothing opens); only "todo-am"/"todo-pm" work.
 */
export function goFor(tag: unknown): '' | 'water' | 'todo' | 'reminders' {
  const t = String(tag || '');
  return t === 'water' || t === 'bottle'
    ? 'water'
    : t.indexOf('todo') === 0 || /^t\d/.test(t)
      ? 'todo'
      : /^c\d/.test(t)
        ? 'reminders'
        : '';
}

/** What `pushSchedule` compares to skip a resend: [at, title, body] of each item (+ the alerts flag on Android). */
export function scheduleSig(list: readonly ScheduleItem[]): string {
  return JSON.stringify(list.map((r) => [r.at, r.title, r.body]));
}
