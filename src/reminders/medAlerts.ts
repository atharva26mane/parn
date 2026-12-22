// Medicine dose alerts, as in Daily Log Next (schedule.ts, "medicines"): each dose at its time on its days, unless it is
// already ticked that day. Daily Log Next's phone rolls them on by itself; Parn sets a week ahead instead, so they keep
// coming without opening the app. They go out with the person's own reminders (customSync), so they follow
// Settings → Alerts → Reminders and get Done and Snooze 10 min.
import { dosesOn, isLow, type Med } from '../dln/track/meds';
import { CUSTOM_PREFIX, calendarKey, type CustomPlan } from './custom';
import { DAY_CHANGE_HOUR } from '../lib/day';

/** How many days of doses are set ahead (today included). */
export const MED_DAYS_AHEAD = 7;

/** The words of one dose alert: title (the medicine's name) and body ("1 tab, your dose for 9:00 AM."). */
export type DoseWords = (m: Med, time: string, low: boolean) => { head: string; body: string };

/** How a medicine is set, in short: a snooze made under another version of it is dropped. */
export function medSrc(m: Med, time: string): string {
  return [m.name, m.dose, time, m.days.join(','), m.on ? 1 : 0].join('|');
}

/** "custom:m<id>-0900@2026-12-14": one alert per dose per day. */
export function medAlertId(medId: string, time: string, day: string): string {
  return `${CUSTOM_PREFIX}m${medId}-${time.replace(':', '')}@${day}`;
}

/** The day after a day key. */
export function nextDayKey(k: string): string {
  const [y, m, d] = k.split('-').map(Number);
  return calendarKey(new Date(y, m - 1, d + 1, 12));
}

/** When a dose on a day key rings: that day at its time; a time before 4 AM is in the night after (the 4 AM rule). */
export function doseAt(k: string, time: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d + (h < DAY_CHANGE_HOUR ? 1 : 0), h, min, 0, 0);
}

/** Pure: the dose alerts still ahead this week (from a minute from now), skipping doses already taken. */
export function planMedAlerts(meds: readonly Med[], taken: Record<string, ReadonlySet<string>>, today: string, now: Date, words: DoseWords, days = MED_DAYS_AHEAD): CustomPlan[] {
  const out: CustomPlan[] = [];
  const keys = [today];
  while (keys.length < days) keys.push(nextDayKey(keys[keys.length - 1]));
  for (const k of keys) {
    for (const d of dosesOn(meds, taken[k] ?? new Set<string>(), k)) {
      if (d.taken) continue;
      const at = doseAt(k, d.time);
      if (at.getTime() <= now.getTime() + 60_000) continue;
      const w = words(d.med, d.time, isLow(d.med));
      out.push({ kind: 'date', id: medAlertId(d.med.id, d.time, k), at, title: w.body, head: w.head, body: w.body, style: null, rid: `m${d.med.id}`, src: medSrc(d.med, d.time), time: d.time, go: 'meds' });
    }
  }
  return out.sort((a, b) => (a.kind === 'date' && b.kind === 'date' ? a.at.getTime() - b.at.getTime() : 0));
}
