// The bell on Home and its Updates sheet, from Daily Log Next (lib/social/snippets.ts dueSoon, bellCount,
// updatesPanel; lib/home/tabs.ts bellBadge). Snippets are v2, so only today's reminders count: the badge is the
// number due within the hour, and the sheet lists the next five.
import { dayMinutes, nowDayMinutes } from '../logic/checkinSlots';
import type { HomeReminder } from './model';

export type DueSoon = { id: string; title: string; at: number; mins: number; soon: boolean };

/** Reminders still to come today, soonest first. `soon` is due within 60 minutes. */
export function dueSoon(reminders: readonly HomeReminder[], today: string, now: Date): DueSoon[] {
  const nowMin = nowDayMinutes(now);
  const out: DueSoon[] = [];
  for (const r of reminders) {
    if (r.repeat === 'once' && r.once_day_key !== today) continue;
    if (r.why?.skipped) continue;
    const at = r.why?.at ? nowDayMinutes(r.why.at) : dayMinutes(r.time);
    if (at === null || at <= nowMin) continue;
    const mins = Math.round(at - nowMin);
    out.push({ id: r.id, title: r.title, at, mins, soon: mins <= 60 });
  }
  return out.sort((a, b) => a.mins - b.mins);
}

/** The number on the bell: reminders due within the hour that were not there when Updates was last opened. */
export function bellCount(due: readonly DueSoon[], seen: readonly string[] = []): number {
  return due.filter((x) => x.soon && !seen.includes(x.id)).length;
}

/** Opening Updates clears the bell: the reminders it counted now are seen. */
export function seenNow(due: readonly DueSoon[]): string[] {
  return due.filter((x) => x.soon).map((x) => x.id);
}

/** "9+" above nine; hidden at zero. */
export function bellBadge(n: number): { hidden: boolean; text: string } {
  return { hidden: !n, text: n > 9 ? '9+' : String(n) };
}

/** The Updates sheet shows the next five reminders. */
export const UPDATES_MAX = 5;
