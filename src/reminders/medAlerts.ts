// Medicine dose alerts, as in Daily Log Next (schedule.ts, "medicines"): each dose at its time on its days, today and
// tomorrow, unless it is already ticked that day. They go out with the person's own reminders (customSync), so they
// follow Settings → Alerts → Reminders and get Done and Snooze 10 min.
import { dosesOn, isLow, type Med } from '../dln/track/meds';
import { CUSTOM_PREFIX, calendarKey, type CustomPlan } from './custom';
import { DAY_CHANGE_HOUR } from '../lib/day';

/** The words of one dose alert. */
export type DoseWords = (m: Med, time: string, low: boolean) => string;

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

/** Pure: the dose alerts still ahead today and tomorrow (from a minute from now), skipping doses already taken. */
export function planMedAlerts(meds: readonly Med[], taken: Record<string, ReadonlySet<string>>, today: string, now: Date, words: DoseWords): CustomPlan[] {
  const out: CustomPlan[] = [];
  for (const k of [today, nextDayKey(today)]) {
    for (const d of dosesOn(meds, taken[k] ?? new Set<string>(), k)) {
      if (d.taken) continue;
      const at = doseAt(k, d.time);
      if (at.getTime() <= now.getTime() + 60_000) continue;
      out.push({ kind: 'date', id: medAlertId(d.med.id, d.time, k), at, title: words(d.med, d.time, isLow(d.med)), style: null });
    }
  }
  return out.sort((a, b) => (a.kind === 'date' && b.kind === 'date' ? a.at.getTime() - b.at.getTime() : 0));
}
