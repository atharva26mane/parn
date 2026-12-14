// Habits, ported from Daily Log Next (src/lib/track/habits.ts): a name, an icon and the days it is for; ticked once a
// day, with a gentle streak (one freeze a week). In Parn a habit is a row of the habits table and each tick a row of
// habit_ticks (server migration 0015); these helpers work on plain values so they can be tested alone.
import { keyToDate, type DayKey } from '../time/day';
import { freezeStreak, type FreezeStreak } from './freeze';

export const HABIT_ICONS = ['walk', 'barbell', 'book', 'moon', 'sun', 'leaf', 'heart', 'drop', 'food', 'pill', 'note', 'star'] as const;
export type HabitIcon = (typeof HABIT_ICONS)[number];
export const HABIT_MAX = 12;
export const HABIT_NAME_MAX = 30;

export interface Habit {
  id: string;
  name: string;
  icon: HabitIcon;
  /** weekdays (0 = Sunday); empty = every day */
  days: number[];
  /** the day it was made: the streak never reaches before it */
  created: DayKey;
}

export type HabitProblem = '' | 'name' | 'long' | 'same' | 'max';

/** What is wrong with a habit form; '' when fine. Daily Log Next's habitCheck, as codes for translation. */
export function habitCheck(name: string, list: readonly Pick<Habit, 'id' | 'name'>[], id?: string): HabitProblem {
  const n = name.trim();
  if (!n) return 'name';
  if (n.length > HABIT_NAME_MAX) return 'long';
  if (list.some((h) => h.id !== id && h.name.trim().toLowerCase() === n.toLowerCase())) return 'same';
  if (!id && list.length >= HABIT_MAX) return 'max';
  return '';
}

export function isHabitIcon(v: unknown): v is HabitIcon {
  return (HABIT_ICONS as readonly unknown[]).includes(v);
}

export function habitDue(h: Pick<Habit, 'days'>, k: DayKey): boolean {
  return !h.days.length || h.days.includes(keyToDate(k).getDay());
}

/** done(k): was this habit ticked on that day. */
export function habitStreak(h: Habit, done: (k: DayKey) => boolean, today: DayKey): FreezeStreak {
  return freezeStreak((k) => habitDue(h, k), done, today, h.created || today);
}

/** Habits due that day (and made on or before it), with done or not, in the order given. */
export function habitsOn(list: readonly Habit[], doneIds: ReadonlySet<string>, k: DayKey): { h: Habit; done: boolean }[] {
  return list.filter((h) => habitDue(h, k) && (!h.created || h.created <= k)).map((h) => ({ h, done: doneIds.has(h.id) }));
}
