import type { CustomReminder } from '../db/types';
import { mealReminderDay, reminderLink, type LinkMeal, type MealReason, type UsualMeals } from './mealLink';

export const CUSTOM_PREFIX = 'custom:';
/** How many days ahead a daily meal-linked reminder is set, one notification a day (each day's meal time can differ). */
export const MEAL_DAYS_AHEAD = 7;
/** A "before" reminder whose meal was logged early fires this soon. */
export const NOW_DELAY_MS = 5_000;
export const CUSTOM_SNOOZE_PREFIX = 'customsnooze:';
export const CUSTOM_SNOOZE_MINUTES = 10;

/** style: the reminder's own alert choice; null follows Settings → Alerts → Reminders. */
type Own = { id: string; title: string; style: 'call' | 'normal' | null };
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

/** What should be scheduled on the phone for the person's own reminders. Past one-off reminders are dropped. */
export function planCustom(rows: CustomReminder[], now: Date, meal?: MealCtx): CustomPlan[] {
  const out: CustomPlan[] = [];
  for (const r of rows) {
    if (r.deleted_at) continue;
    const style = r.alert_style === 'call' || r.alert_style === 'normal' ? r.alert_style : null;
    const link = meal ? reminderLink(r) : null;
    if (link && meal) {
      const days = r.repeat === 'daily'
        ? Array.from({ length: MEAL_DAYS_AHEAD }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12))
        : r.once_day_key ? [fromKey(r.once_day_key)] : [];
      for (const day of days) {
        const key = calendarKey(day);
        const why = mealReminderDay({ link, usual: meal.usual, day, logged: meal.logged(key), now, fired: meal.fired(r.id, key) });
        if (why.skipped || !why.at) continue;
        // "Fire now" (a before-meal reminder whose meal came early) goes out a few seconds from now.
        const at = why.at.getTime() <= now.getTime() && why.moved && link.side === 'before' ? new Date(now.getTime() + NOW_DELAY_MS) : why.at;
        if (at.getTime() > now.getTime()) out.push({ id: `${CUSTOM_PREFIX}${r.id}:${key}`, title: r.title, style, kind: 'date', at, reason: { ...why, at } });
      }
      continue;
    }
    const [hour, minute] = r.time.split(':').map(Number);
    if (r.repeat === 'daily') { out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, style, kind: 'daily', hour, minute }); continue; }
    if (!r.once_day_key) continue;
    const at = fromKey(r.once_day_key, hour, minute);
    if (at.getTime() > now.getTime()) out.push({ id: `${CUSTOM_PREFIX}${r.id}`, title: r.title, style, kind: 'date', at });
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
