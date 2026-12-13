// The 30-day edit limit, counted in 4 AM days. Ports `canEdit` and `EDIT_DAYS` of the p5-history block (index.html ~10274-10289).
import { getTodayKey } from '../time/day';
import { dayDiff, isKey } from './days';

export const EDIT_DAYS = 30;

/** Today and the 30 days before it can be changed; older days and future days are view only. */
export function canEdit(key: unknown, now: Date = new Date()): boolean {
  if (!isKey(key)) return false;
  const d = dayDiff(key, getTodayKey(now));
  return d >= 0 && d <= EDIT_DAYS;
}

/** Old banner text on a view-only day (renderMain wrap). */
export const VIEW_ONLY_BANNER = 'View only. This day is older than ' + EDIT_DAYS + ' days.';
/** Old toast for Add/Edit on a view-only day. */
export const VIEW_ONLY_TOAST = 'Older than 30 days: view only';
