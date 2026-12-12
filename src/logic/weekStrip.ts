// The week strip on Home: 7 days (Monday to Sunday) with a ring that fills toward the water goal.
import { weekKeys } from './history';

export type StripDay = { key: string; weekday: number; date: number; pct: number; met: boolean; today: boolean; future: boolean };

export function weekStrip(today: string, totals: Record<string, number>, goalMl: number, off = 0): StripDay[] {
  return weekKeys(today, off).map((key) => {
    const ml = totals[key] ?? 0;
    const pct = goalMl > 0 ? Math.min(1, ml / goalMl) : 0;
    const [, , d] = key.split('-').map(Number);
    const dow = new Date(`${key}T12:00:00`).getDay();
    return { key, weekday: dow, date: d, pct, met: goalMl > 0 && ml >= goalMl, today: key === today, future: key > today };
  });
}
