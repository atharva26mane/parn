import { dayDiff, monthEnd, shiftKey, weekday } from './dates';

export type DueWhen = 'today' | 'daily' | 'tomorrow' | 'week' | '2weeks' | 'month';

/**
 * The day a to-do is due for a "when" choice, counted from `today`.
 * "This week" is the coming Sunday, or the next one if that is less than 2 days away.
 * "This month" is the month's last day, or next month's if that is less than 3 days away.
 */
export function dueFor(when: DueWhen, today: string): string {
  if (when === 'today' || when === 'daily') return today;
  if (when === 'tomorrow') return shiftKey(today, 1);
  if (when === 'week') {
    let add = (7 - weekday(today)) % 7;
    if (add < 2) add += 7;
    return shiftKey(today, add);
  }
  if (when === '2weeks') return shiftKey(today, 14);
  let k = monthEnd(today);
  if (dayDiff(today, k) < 3) k = monthEnd(today, 1);
  return k;
}

export type DueBucket = 'today' | 'tomorrow' | 'week' | '2weeks' | 'month';

/** Which list group a due day falls in. Past days count as today. */
export function bucket(due: string, today: string): DueBucket {
  const n = dayDiff(today, due);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n <= 7) return 'week';
  if (n <= 14) return '2weeks';
  return 'month';
}
