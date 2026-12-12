// The morning welcome: a full screen once each morning (after the 4 AM day change), with a warm
// line that does not repeat within 30 days and a quick sleep check. The lines themselves live in i18n
// (welcome.lines.*); this file only picks which one.
import { dayDiff, fromMinutes, toMinutes } from './dates';

export const WELCOME_NO_REPEAT_DAYS = 30;
/** The welcome is offered until noon, or until 4 hours after wake time for late risers. */
export const WELCOME_LATEST_MIN = 12 * 60;
export const WELCOME_AFTER_WAKE_MIN = 4 * 60;

export const SLEEP_FACES = ['great', 'good', 'okay', 'poor', 'bad'] as const;
export type SleepFace = (typeof SLEEP_FACES)[number];

export type SleepAnswer = { face: SleepFace; bed: string; wake: string };
export type ShownLine = { key: string; index: number };

/** Minutes since midnight, but times before 4 AM count as the night before (e.g. 01:00 is 1500). */
function dayMin(hhmm: string): number {
  const m = toMinutes(hhmm);
  return m < 4 * 60 ? m + 1440 : m;
}

/** True when the welcome screen should open now. */
export function welcomeDue(today: string, answeredFor: string | null, nowMin: number, wake: string): boolean {
  if (answeredFor === today) return false;
  const now = nowMin < 4 * 60 ? nowMin + 1440 : nowMin;
  const latest = Math.max(WELCOME_LATEST_MIN, dayMin(wake) + WELCOME_AFTER_WAKE_MIN);
  return now >= 4 * 60 && now < latest;
}

/** A small seeded number from the day key, so the same day always picks the same line. */
function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Picks a line not shown in the last 30 days. `count` is how many lines the language has. */
export function pickLine(today: string, shown: ShownLine[], count: number): number {
  if (count <= 0) return 0;
  const same = shown.find((s) => s.key === today);
  if (same && same.index < count) return same.index;
  const recent = new Set(
    shown.filter((s) => {
      const d = dayDiff(s.key, today);
      return d > 0 && d < WELCOME_NO_REPEAT_DAYS;
    }).map((s) => s.index),
  );
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.has(i));
  const pool = free.length ? free : Array.from({ length: count }, (_, i) => i);
  return pool[seedOf(today) % pool.length];
}

/** Keeps the shown-lines list short: only the last 30 days matter. */
export function rememberLine(shown: ShownLine[], today: string, index: number): ShownLine[] {
  const kept = shown.filter((s) => s.key !== today && dayDiff(s.key, today) < WELCOME_NO_REPEAT_DAYS);
  return [...kept, { key: today, index }];
}

/** Minutes slept from bedtime to wake time (bedtime after midnight works too). */
export function sleptMinutes(bed: string, wake: string): number {
  let m = toMinutes(wake) - toMinutes(bed);
  if (m <= 0) m += 1440;
  return m;
}

/** Hours and minutes for display, rounded to 5 minutes. */
export function sleptParts(minutes: number): { h: number; m: number } {
  const r = Math.round(minutes / 5) * 5;
  return { h: Math.floor(r / 60), m: r % 60 };
}

/**
 * Pre-filled bedtime and wake time: last night's answer when there is one,
 * otherwise the routine from onboarding. Wake defaults to now when it is earlier than the routine.
 */
export function sleepDefaults(
  routine: { bed: string; wake: string },
  last: SleepAnswer | null,
  nowMin: number,
): { bed: string; wake: string } {
  const bed = last?.bed ?? routine.bed;
  let wake = routine.wake;
  if (nowMin >= 4 * 60 && nowMin < toMinutes(wake)) wake = fromMinutes(Math.floor(nowMin / 5) * 5);
  return { bed, wake };
}

/** Today's wake time for the water plan: the answer moves today's plan; other days use the routine. */
export function planWake(routineWake: string, answer: { key: string; wake: string } | null, today: string): string {
  return answer && answer.key === today ? answer.wake : routineWake;
}

/** What the one-line Home summary needs after the welcome is answered. */
export function welcomeSummary(a: SleepAnswer): { face: SleepFace; hours: number; minutes: number; wake: string } {
  const p = sleptParts(sleptMinutes(a.bed, a.wake));
  return { face: a.face, hours: p.h, minutes: p.m, wake: a.wake };
}
