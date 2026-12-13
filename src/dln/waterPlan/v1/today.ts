// Water plan v1 for a real day: the input from settings and the diary, today's live plan, the words
// for each drink, the reminder schedule, the next drinks, the AI summary line and the widget plan.
// Ports from old index.html (~9221-9313, 9641-9656): inputFor, today, dayStartMs, why, label,
// statusText, reminders, nextList, summary, pack, widgetPlan.
import type { AllData, Settings } from '../../storage/types';
import { waterTargetOf } from '../../storage/store';
import { getTodayKey, keyToDate, shiftDateKey, type DayKey } from '../../time/day';
import { dayEntries, extractWaterMl, getWaterTotal } from '../../water/amount';
import type { ScheduleItem } from '../../water/bottle';
import { build, live, type BuildAct, type BuildInput, type Live, type WpPlan, type WpSlot } from './build';
import {
  gutCare,
  inForget,
  mealTimesIn,
  setMeals,
  urineState,
  wakeBed,
  waterPlanSettings,
  wpIsOn,
  zones,
  type WpAct,
} from './diary';
import { dayMin, fmtMl, hm, nowMinOf, r10, sipText, toMin } from './util';

/** Everything the plan reads: the diary, the settings and the clock. */
export interface WpCtx {
  data: AllData;
  settings: Settings;
  now: Date;
}

function actsToBuild(acts: readonly WpAct[]): BuildAct[] {
  return acts.map((a) => ({
    label: a.label,
    at: toMin(a.time),
    dur: +a.dur || 0,
    type: a.type === 'busy' ? 'busy' : 'work',
  }));
}

/** Old `inputFor(key, isToday)`: logged meal times only for today; "once" acts only on their date. */
export function inputFor(ctx: WpCtx, key: DayKey, isToday: boolean): BuildInput {
  const w = waterPlanSettings(ctx.settings);
  const wb = wakeBed(ctx.settings);
  const set = setMeals(ctx.settings);
  const es = dayEntries(ctx.data, key);
  const logged = isToday ? mealTimesIn(es, set) : {};
  return {
    wake: wb.wake,
    bed: wb.bed,
    goal: waterTargetOf(ctx.settings),
    gap: w.gap,
    gut: gutCare(ctx.data, ctx.settings, getTodayKey(ctx.now)),
    meals: set.map((s) => ({
      k: s.k,
      name: s.name,
      at: logged[s.k] != null ? (logged[s.k] as number) : s.at,
      src: logged[s.k] != null ? 'logged' : 'usual',
    })),
    acts: actsToBuild(w.acts.filter((a) => a && (a.days !== 'once' || a.date === key))),
  };
}

export interface WpToday {
  key: DayKey;
  p: WpPlan;
  L: Live;
  /** day minutes (with seconds) */
  now: number;
  drunk: number;
}

function waterMins(ctx: WpCtx, key: DayKey): number[] {
  return dayEntries(ctx.data, key)
    .filter((e) => e.cat === 'water' && extractWaterMl(e.text) > 0)
    .map((e) => dayMin(e.time))
    .filter((m): m is number => m !== null);
}

/** Today's plan and its live state. */
export function today(ctx: WpCtx): WpToday {
  const key = getTodayKey(ctx.now);
  const es = dayEntries(ctx.data, key);
  const now = nowMinOf(ctx.now);
  const p = build(inputFor(ctx, key, true));
  const L = live(p, { now, drunk: getWaterTotal(es), waters: waterMins(ctx, key), urine: urineState(es, now) });
  return { key, p, L, now, drunk: getWaterTotal(es) };
}

/** Midnight of the day key (slot times are day minutes from here). */
export function dayStartMs(key: DayKey): number {
  return keyToDate(key).getTime();
}

/** Why this drink, in words. */
export function why(s: WpSlot, p: WpPlan): string {
  let t = '';
  const meal = s.meal;
  switch (s.kind) {
    case 'morning':
      t = p.gut ? 'Warm water soon after waking can help your gut get going.' : 'Start your day with water.';
      break;
    case 'pre':
      t = meal!.name + ' at ' + hm(meal!.at as number) + '. Have this now, then only sips while you eat.';
      break;
    case 'post':
      t =
        meal!.name +
        (meal!.src === 'logged'
          ? ' was at ' + hm(meal!.at as number) + '.'
          : ' is usually at ' + hm(meal!.at as number) + '.') +
        ' Now is a good time.';
      break;
    case 'wpre':
      t = 'Before ' + s.act + '. Drink before you start.';
      break;
    case 'wdur':
      t = 'Small sips while you move.';
      break;
    case 'wpost':
      t = 'After ' + s.act + '. Refill what you sweated out.';
      break;
    case 'before':
      t = 'You cannot drink during ' + s.act + ', so have it now.';
      break;
    case 'after':
      t = s.act + ' is over. Catch up a little.';
      break;
    default:
      t = '';
  }
  if (s.also)
    s.also.forEach((a) => {
      if (a.kind === 'pre') t += ' ' + a.meal!.name + ' at ' + hm(a.meal!.at as number) + ' next, then only sips.';
    });
  if (s.last) t += (t ? ' ' : '') + 'Last one for today, so your sleep stays unbroken.';
  return t;
}

/** The drink's name ("Sip", "After lunch and before gym"). */
export function label(s: WpSlot): string {
  if (s.kind === 'sip') return 'Sip';
  let l = s.label;
  if (s.also)
    s.also.forEach((a) => {
      if (a.label && l.indexOf(a.label) < 0) l += ' and ' + a.label.charAt(0).toLowerCase() + a.label.slice(1);
    });
  return l;
}

export function statusText(L: Live): string {
  return L.status === 'done'
    ? 'Goal reached'
    : L.status === 'behind'
      ? 'Behind by ' + fmtMl(-L.diff) + ' ml'
      : L.status === 'ahead'
        ? 'Ahead by ' + fmtMl(L.diff) + ' ml'
        : L.status === 'ok'
          ? 'On track'
          : L.status === 'before'
            ? 'Not started yet'
            : '';
}

/** One alert per upcoming drink (today and tomorrow), firmer in forgetting hours. */
export function reminders(ctx: WpCtx, horizonMs: number): ScheduleItem[] {
  if (!wpIsOn(ctx.settings)) return [];
  const w = waterPlanSettings(ctx.settings);
  if (w.remind === 'off') return [];
  const out: ScheduleItem[] = [];
  const nowMs = ctx.now.getTime();
  const T = today(ctx);
  const Z = zones(ctx.data, ctx.settings, T.key);
  function add(list: WpSlot[], key: DayKey, useAmt: boolean): void {
    const base = dayStartMs(key);
    let lastAt = -1e9;
    list.forEach((s, j) => {
      const ml = useAmt ? (s.amt as number) : r10(s.base);
      if (!(ml > 0)) return;
      const firm = inForget(Z, s.at);
      if (w.remind === 'hourly' && s.kind === 'sip' && !firm && s.at - lastAt < 55) return;
      const at = base + Math.round(s.at * 60000);
      if (at <= nowMs + 60000 || at > horizonMs) return;
      lastAt = s.at;
      const nx = list.slice(j + 1).filter((x) => (useAmt ? (x.amt as number) : x.base) > 0)[0];
      const wy = why(s, T.p);
      let body =
        (firm ? 'You usually forget water around now. ' : '') +
        sipText(ml).charAt(0).toUpperCase() +
        sipText(ml).slice(1) +
        '. ' +
        wy;
      if (!wy && nx) body += 'Next at ' + hm(nx.at) + '.';
      const item: ScheduleItem = { at, title: 'Water: ' + ml + ' ml', body: body.trim(), tag: 'water' };
      if (firm) item.channel = 'water_firm';
      else if (w.remind === 'all' && s.kind === 'sip' && Z.reliable[Math.floor(s.at / 60)])
        item.channel = 'water_quiet';
      out.push(item);
      // a second nudge in forgetting zones
      const room = (nx ? nx.at : s.at + 60) - s.at;
      if (firm && room >= 28) {
        const at2 = at + Math.min(10, room - 5) * 60000;
        if (at2 <= horizonMs)
          out.push({
            at: at2,
            title: 'Still need ' + ml + ' ml',
            body: 'This is when you usually forget. Have it now.',
            tag: 'water',
            channel: 'water_firm',
          });
      }
    });
  }
  if (T.L.status !== 'done')
    add(
      T.L.upcoming.filter((s) => (s.amt as number) > 0),
      T.key,
      true,
    );
  const k2 = shiftDateKey(T.key, 1);
  const i2 = inputFor(ctx, k2, false);
  i2.acts = actsToBuild(waterPlanSettings(ctx.settings).acts.filter((a) => a && a.days !== 'once'));
  add(build(i2).slots, k2, false);
  return out;
}

/** The next `n` drinks as [ms, ml] (default 40). [] when off or done. */
export function nextList(ctx: WpCtx, n?: number): [number, number][] {
  if (!wpIsOn(ctx.settings)) return [];
  const T = today(ctx);
  if (T.L.status === 'done') return [];
  const base = dayStartMs(T.key);
  return T.L.upcoming
    .filter((s) => (s.amt as number) > 0)
    .slice(0, n || 40)
    .map((s) => [base + Math.round(s.at * 60000), s.amt as number]);
}

/** The WATER PLAN line for the AI chat. */
export function summary(ctx: WpCtx): string {
  if (!wpIsOn(ctx.settings))
    return 'Water plan: not set up yet (the user can tap the line under the water number to make one).';
  const T = today(ctx);
  const L = T.L;
  const p = T.p;
  const meals = p.meals
    .map((m) => m.name + ' ' + hm(m.at as number) + (m.src === 'logged' ? ' (logged)' : ' (usual)'))
    .join(', ');
  return (
    'WATER PLAN (on): wake ' +
    hm(p.wake) +
    ', last drink ' +
    hm(p.end) +
    ', a drink every ' +
    p.gap +
    ' min, meals: ' +
    meals +
    '. ' +
    (L.status === 'done'
      ? 'Goal reached today.'
      : (L.due ? 'Due now: ' + L.due.amt + ' ml. ' : '') +
        (L.next ? 'Next: ' + L.next.amt + ' ml at ' + hm(L.next.at) + '. ' : '') +
        'Status: ' +
        statusText(L) +
        '.') +
    ' When the user asks when or how much to drink, answer from this plan.'
  );
}

export interface PackedPlan {
  key: DayKey;
  start: number;
  wake: number;
  end: number;
  to: number;
  gap: number;
  goal: number;
  /** [at (1 decimal), base ml, 1 = special drink] */
  slots: [number, number, 0 | 1][];
  meals: number[];
  quiet: [number, number][];
  busy: [number, number][];
  drinks: number[];
  dark: number;
}

export function pack(p: WpPlan, key: DayKey, drinks: number[], dark: number): PackedPlan {
  const last = p.slots.length ? p.slots[p.slots.length - 1].at : p.end;
  return {
    key,
    start: dayStartMs(key),
    wake: p.wake,
    end: p.end,
    to: Math.max(p.end, last),
    gap: p.gap,
    goal: p.goal,
    slots: p.slots.map((s) => [Math.round(s.at * 10) / 10, Math.round(s.base), s.kind === 'sip' ? 0 : 1]),
    meals: p.meals.map((m) => m.at as number),
    quiet: p.quiet.map((q) => [q.from, q.to]),
    busy: p.blocks.filter((b) => b.busy).map((b) => [b.from, b.to]),
    drinks,
    dark,
  };
}

/** The plan for the phone widgets (today and tomorrow), null when off. */
export function widgetPlan(ctx: WpCtx): { today: PackedPlan; tomorrow: PackedPlan } | null {
  if (!wpIsOn(ctx.settings)) return null;
  const T = today(ctx);
  const u = T.L.urine;
  const drinks = waterMins(ctx, T.key);
  const k2 = shiftDateKey(T.key, 1);
  const i2 = inputFor(ctx, k2, false);
  return {
    today: pack(T.p, T.key, drinks, u && u.s === 'dark' ? u.at : -1e9),
    tomorrow: pack(build(i2), k2, [], -1e9),
  };
}
