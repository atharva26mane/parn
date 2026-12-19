// "Share today" (Daily Log Next lib/share/todayCard.ts, PR 33): the numbers on the 1080 x 1350 picture. Parn shows
// the words through i18n, so this returns numbers; the picture is drawn in TodayPicture.tsx.
import type { Db } from '../db/types';
import { getDailyGoal } from '../db/water';
import { getProfile } from '../db/profile';
import { listTodosForToday } from '../db/dailyLogs';
import { loadDiary } from '../db/diary';
import type { AllData } from '../dln/storage/types';
import { getWaterTotal } from '../dln/history/water';
import { sleepHours } from '../dln/insights/trends';
import { shiftKey } from '../logic/dates';

export const TODAY_W = 1080;
export const TODAY_H = 1350;
/** How far back the streak looks. */
export const STREAK_DAYS = 400;

export type TodayCard = {
  key: string;
  /** First name, or '' for "My day". */
  name: string;
  waterMl: number;
  goalMl: number;
  /** 0..1 */
  pct: number;
  todosDone: number;
  todosTotal: number;
  /** Hours slept last night, or null when not logged. */
  sleep: number | null;
  /** Days in a row with something logged (Daily Log Next `journey`). */
  streak: number;
};

const logged = (data: AllData, k: string) => (data[k] ?? []).length > 0;

/** Daily Log Next `journey().streak`: days in a row with entries, from today (or yesterday when today is empty). */
export function streakOf(data: AllData, today: string): number {
  let k = logged(data, today) ? today : shiftKey(today, -1);
  let n = 0;
  while (logged(data, k) && n < STREAK_DAYS) {
    n++;
    k = shiftKey(k, -1);
  }
  return n;
}

export function buildCard(input: { key: string; name: string | null; data: AllData; goalMl: number; todos: { done: number }[] }): TodayCard {
  const goal = Math.max(1, input.goalMl);
  const ml = Math.max(0, getWaterTotal(input.data[input.key] ?? []));
  const h = sleepHours(input.data, input.key);
  return {
    key: input.key,
    name: (input.name ?? '').trim().split(/\s+/)[0] ?? '',
    waterMl: ml,
    goalMl: goal,
    pct: Math.max(0, Math.min(1, ml / goal)),
    todosDone: input.todos.filter((x) => x.done).length,
    todosTotal: input.todos.length,
    sleep: Number.isFinite(h) && h > 0 ? h : null,
    streak: streakOf(input.data, input.key),
  };
}

export async function loadTodayCard(db: Db, userId: string, today: string): Promise<TodayCard> {
  const [data, goalMl, todos, profile] = await Promise.all([
    loadDiary(db, userId, shiftKey(today, -STREAK_DAYS), today),
    getDailyGoal(db, userId),
    listTodosForToday(db, userId, today),
    getProfile(db, userId),
  ]);
  return buildCard({ key: today, name: profile?.name ?? null, data, goalMl, todos });
}

/** parn-today-2026-12-19.png */
export const todayFileName = (key: string) => `parn-today-${key}.png`;

/** "1,850" */
export const groupMl = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Font size at which `text` fits `maxW` (a rough width: 0.56 of the size per letter), from `size` down. */
export function fitSize(text: string, maxW: number, size: number): number {
  let s = size;
  while (s > 12 && text.length * s * 0.56 > maxW) s -= 2;
  return s;
}
