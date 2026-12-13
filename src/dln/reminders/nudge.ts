// Water nudge card text (rules, uses your meal times). Ports `mins`, `hhmm`, `meals`, `nudge` (window.__nudge)
// from index.html ~6867-6896. Inputs are plain numbers so the water totals can come from the water module.
import { pad2 } from '../time/day';
import type { Gap } from './waterGap';

export const DEF_MEALS = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;

function mins(t: unknown): number {
  const p = String(t || '').split(':');
  return +p[0] * 60 + (+p[1] || 0);
}
function hhmm(m: number): string {
  m = ((m % 1440) + 1440) % 1440;
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}

export interface NudgeInput {
  pastDay: boolean;
  /** water plan v1 on (`__wp.on()`): the card hides */
  wpOn: boolean;
  /** minutes since midnight (no 4 AM shift) */
  now: number;
  total: number;
  target: number;
  /** minutes of the last water entry today, or null */
  lastWater: number | null;
  /** minutes of today's food entries */
  foodTimes: readonly number[];
  wake?: string;
  bed?: string;
  mealTimes?: { breakfast?: string; lunch?: string; dinner?: string };
  /** `window.__waterGap()` (mode-aware gap); the old fallback is { gap: 90, reasons: [] } */
  gap?: Gap;
}

export type Nudge = { hidden: true } | { hidden: false; title: string; sub: string };

export function nudge(i: NudgeInput): Nudge {
  if (i.pastDay || i.wpOn) return { hidden: true };
  const now = i.now;
  const left = Math.max(0, i.target - i.total);
  const lastW = i.lastWater;
  const since = lastW === null ? null : now - lastW;
  const wake = mins(i.wake || '06:30');
  const bed = mins(i.bed || '23:00');
  const GAP = i.gap || { gap: 90, reasons: [] };
  const amt = Math.min(250, Math.max(100, Math.round(left / 50) * 50));
  const mt = i.mealTimes || {};
  const meals = (
    [
      ['Breakfast', mt.breakfast || DEF_MEALS.breakfast],
      ['Lunch', mt.lunch || DEF_MEALS.lunch],
      ['Dinner', mt.dinner || DEF_MEALS.dinner],
    ] as const
  ).map((x) => ({ name: x[0], at: mins(x[1]) }));
  const foods = i.foodTimes.filter((m) => now - m >= 0 && now - m <= 60);
  const next = meals.filter((m) => m.at > now)[0];
  if (i.total >= i.target) return { hidden: false, title: 'Water goal done', sub: 'Sip only when you feel thirsty.' };
  if (now < wake - 30 || now > bed + 30) return { hidden: true };
  if (next && next.at - now > 0 && next.at - now <= 35)
    return {
      hidden: false,
      title: next.name + ' in ' + (next.at - now) + ' min',
      sub: 'Only small sips now, then a proper glass about 30 minutes after you eat.',
    };
  if (foods.length) {
    const since0 = now - Math.max(...foods);
    return {
      hidden: false,
      title: 'Good time for ~' + amt + ' ml',
      sub:
        since0 >= 25
          ? 'Your meal was ' + since0 + ' min ago. A glass now settles well.'
          : 'Wait a few minutes after eating, then take a glass.',
    };
  }
  if (lastW === null)
    return { hidden: false, title: 'No water yet today', sub: 'Start with a glass (about ' + amt + ' ml).' };
  if ((since as number) >= GAP.gap) {
    const s = since as number;
    return {
      hidden: false,
      title: 'Time for ~' + amt + ' ml',
      sub:
        (GAP.reasons.length ? GAP.reasons[0].charAt(0).toUpperCase() + GAP.reasons[0].slice(1) + '. ' : '') +
        'It has been ' +
        Math.floor(s / 60) +
        'h ' +
        pad2(s % 60) +
        'm since your last water.',
    };
  }
  return {
    hidden: false,
    title: 'On track',
    sub: 'Next glass around ' + hhmm(lastW + GAP.gap) + '. ' + left + ' ml to go.',
  };
}
