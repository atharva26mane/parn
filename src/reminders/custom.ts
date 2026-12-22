import type { CustomReminder } from '../db/types';
import { mealReminderDay, reminderLink, type LinkMeal, type MealReason, type UsualMeals } from './mealLink';
import { parseDays, pickedDates, reminderOn } from './sheet';

export const CUSTOM_PREFIX = 'custom:';
/** How many days ahead a daily meal-linked reminder is set, one notification a day (each day's meal time can differ). */
export const MEAL_DAYS_AHEAD = 7;
/** A "before" reminder whose meal was logged early fires this soon. */
export const NOW_DELAY_MS = 5_000;
export const CUSTOM_SNOOZE_PREFIX = 'customsnooze:';
export const CUSTOM_SNOOZE_MINUTES = 10;

/**
 * style: the reminder's own alert choice; null follows Settings → Alerts → Reminders. rid: the reminder's row id (or
 * "m" + a medicine id) and src how it is set, so a snooze of one that changed or went is dropped. time: its 'HH:MM'.
 * head/body: the alert's own words when the plan sets them (medicines); go: the screen a tap opens.
 */
type Own = { id: string; title: string; style: 'call' | 'normal' | null; rid?: string; src?: string; time?: string; head?: string; body?: string; go?: 'reminders' | 'meds' };

/** How a reminder is set, in short: a snooze made under another version of it is dropped. */
export function customSrc(r: CustomReminder): string {
  return [r.title, r.time, r.repeat, r.once_day_key ?? '', r.days ?? '', r.meal ?? '', r.meal_side ?? '', r.meal_gap_min ?? '', reminderOn(r) ? 1 : 0].join('|');
}
export type CustomPlan = (Own & { kind: 'date'; at: Date; reason?: MealReason }) | (Own & { kind: 'daily'; hour: number; minute: number });

/** What the plan needs to place meal-linked reminders. Without it they fire at their stored usual-day time. */
export type MealCtx = {
  usual: UsualMeals;
  /** Meals logged on a calendar day ('YYYY-MM-DD'). */
  logged: (day: string) => Partial<Record<LinkMeal, Date>>;
  /** True when this reminder already fired on that day. */
  fired: (id: string, day: string) => boolean;
};

/** 'YYYY-MM-DD' of a date's calendar day. */
export function calendarKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fromKey(key: string, hour = 12, minute = 0): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

/**
 * What should be scheduled on the phone for the person's own reminders. Past one-off reminders and switched-off ones are
 * dropped. A daily reminder with picked week days is set one day at a time on those days for two weeks; the list is
 * made again each time the app opens or a reminder changes.
 */
export function planCustom(rows: CustomReminder[], now: Date, meal?: MealCtx): CustomPlan[] {
  const out: CustomPlan[] = [];
  for (const r of rows) {
    if (r.deleted_at || !reminderOn(r)) continue;
    const days = r.repeat === 'daily' ? parseDays(r.days) : [];
    const style = r.alert_style === 'call' || r.alert_style === 'normal' ? r.alert_style : null;
    const own = { title: r.title, style, rid: r.id, src: customSrc(r), time: r.time, go: 'reminders' as const };
    const link = meal ? reminderLink(r) : null;
    if (link && meal) {
      const dates = r.repeat === 'daily' ? pickedDates(days, now, MEAL_DAYS_AHEAD) : r.once_day_key ? [fromKey(r.once_day_key)] : [];
      for (const day of dates) {
        const key = calendarKey(day);
        const why = mealReminderDay({ link, usual: meal.usual, day, logged: meal.logged(key), now, fired: meal.fired(r.id, key) });
        if (why.skipped || !why.at) continue;
        // "Fire now" (a before-meal reminder whose meal came early) goes out a few seconds from now.
        const at = why.at.getTime() <= now.getTime() && why.moved && link.side === 'before' ? new Date(now.getTime() + NOW_DELAY_MS) : why.at;
        if (at.getTime() > now.getTime()) out.push({ ...own, id: `${CUSTOM_PREFIX}${r.id}:${key}`, kind: 'date', at, reason: { ...why, at } });
      }
      continue;
    }
    const [hour, minute] = r.time.split(':').map(Number);
    if (r.repeat === 'daily' && days.length) {
      for (const day of pickedDates(days, now)) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
        if (at.getTime() > now.getTime()) out.push({ ...own, id: `${CUSTOM_PREFIX}${r.id}:${calendarKey(day)}`, kind: 'date', at });
      }
      continue;
    }
    if (r.repeat === 'daily') { out.push({ ...own, id: `${CUSTOM_PREFIX}${r.id}`, kind: 'daily', hour, minute }); continue; }
    if (!r.once_day_key) continue;
    const at = fromKey(r.once_day_key, hour, minute);
    if (at.getTime() > now.getTime()) out.push({ ...own, id: `${CUSTOM_PREFIX}${r.id}`, kind: 'date', at });
  }
  return out;
}

/** Today's meal-linked fire time and reason for one reminder, or null for a plain reminder. */
export function mealToday(r: CustomReminder, meal: MealCtx, now: Date): MealReason | null {
  const link = reminderLink(r);
  if (!link) return null;
  const key = calendarKey(now);
  return mealReminderDay({ link, usual: meal.usual, day: now, logged: meal.logged(key), now, fired: meal.fired(r.id, key) });
}
