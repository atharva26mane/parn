// The rule-based water nudge banner above the tank (used when no water plan is on).
// Port of the old "Water nudge" block (index.html ~6868-6898: DEF_MEALS, mins, hhmm, meals, nudge).
// Note: this block counts minutes from midnight (no 4 AM shift), like the old code.
import type { AllData, Entry, Settings } from '../storage/types';
import { schedContext } from '../reminders/schedule';
import { modeGap } from '../reminders/waterGap';
import { pad2, sortEntries } from '../time/day';
import { getWaterTotal, waterEntries } from './amount';

export const NUDGE_DEF_MEALS = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;

function mins(hhmm: string | undefined | null): number {
  const p = String(hhmm || '').split(':');
  return +p[0] * 60 + (+p[1] || 0);
}
function hhmm(m: number): string {
  m = ((m % 1440) + 1440) % 1440;
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}

export interface NudgeMeal {
  name: 'Breakfast' | 'Lunch' | 'Dinner';
  at: number;
}
export function nudgeMeals(settings: Settings): NudgeMeal[] {
  const mt = settings.mealTimes || {};
  return (
    [
      ['Breakfast', mt.breakfast || NUDGE_DEF_MEALS.breakfast],
      ['Lunch', mt.lunch || NUDGE_DEF_MEALS.lunch],
      ['Dinner', mt.dinner || NUDGE_DEF_MEALS.dinner],
    ] as const
  ).map((x) => ({ name: x[0], at: mins(x[1]) }));
}

/** What the older smart-water reminder logic says (`window.__waterGap()`); default {gap 90, no reasons}. */
export interface WaterGap {
  gap: number;
  reasons: string[];
}

export interface NudgeInput {
  /** Today's entries (any order). */
  entries: readonly Entry[];
  target: number;
  settings: Settings;
  now: Date;
  /** null when the reminder helper is not there (old default {gap: 90, reasons: []}). */
  gap?: WaterGap | null;
  /** The old water plan (v1) is on: the banner is hidden. */
  wpOn: boolean;
  past: boolean;
}

/** null = hidden. */
export function nudge(o: NudgeInput): { t: string; sub: string } | null {
  if (o.past) return null;
  if (o.wpOn) return null;
  const now = o.now.getHours() * 60 + o.now.getMinutes();
  const es = o.entries;
  const total = getWaterTotal(es);
  const target = o.target;
  const left = Math.max(0, target - total);
  const waters = sortEntries(waterEntries(es));
  const lastW = waters.length ? mins(waters[waters.length - 1].time) : null;
  const since = lastW === null ? null : now - lastW;
  const pr = o.settings.profile || {};
  const wake = mins(pr.wake || '06:30');
  const bed = mins(pr.bed || '23:00');
  const GAP = o.gap || { gap: 90, reasons: [] };
  let t = '';
  let sub = '';
  const amt = Math.min(250, Math.max(100, Math.round(left / 50) * 50));
  const foods = es
    .filter((e) => e.cat === 'food')
    .map((e) => mins(e.time))
    .filter((m) => now - m >= 0 && now - m <= 60);
  const next = nudgeMeals(o.settings).filter((m) => m.at > now)[0];
  if (total >= target) {
    t = 'Water goal done';
    sub = 'Sip only when you feel thirsty.';
  } else if (now < wake - 30 || now > bed + 30) return null;
  else if (next && next.at - now > 0 && next.at - now <= 35) {
    t = next.name + ' in ' + (next.at - now) + ' min';
    sub = 'Only small sips now, then a proper glass about 30 minutes after you eat.';
  } else if (foods.length) {
    const since0 = now - Math.max(...foods);
    t = 'Good time for ~' + amt + ' ml';
    sub =
      since0 >= 25
        ? 'Your meal was ' + since0 + ' min ago. A glass now settles well.'
        : 'Wait a few minutes after eating, then take a glass.';
  } else if (lastW === null) {
    t = 'No water yet today';
    sub = 'Start with a glass (about ' + amt + ' ml).';
  } else if ((since as number) >= GAP.gap) {
    const s = since as number;
    t = 'Time for ~' + amt + ' ml';
    sub =
      (GAP.reasons.length ? GAP.reasons[0].charAt(0).toUpperCase() + GAP.reasons[0].slice(1) + '. ' : '') +
      'It has been ' +
      Math.floor(s / 60) +
      'h ' +
      pad2(s % 60) +
      'm since your last water.';
  } else {
    t = 'On track';
    sub = 'Next glass around ' + hhmm(lastW + GAP.gap) + '. ' + left + ' ml to go.';
  }
  return { t, sub };
}

/** Old `window.__waterGap()`: the reminder gap from today's log (mode from Settings > Reminders). */
export function nudgeGap(settings: Settings, data: AllData, now: Date, target: number): WaterGap {
  const r = modeGap(schedContext(settings, data, now, target), settings.reminders?.water?.mode);
  return { gap: r.gap, reasons: r.reasons };
}
