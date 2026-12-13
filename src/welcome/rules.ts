// When Daily Log Next's morning welcome shows, and the words it uses (src/lib/welcome there). Pure.
import { FULL_UNTIL, fmtHours, hoursBetween, nowDayMin } from '../dln/welcome/core';
import type { TFunction } from 'i18next';
import type { CheckIn } from '../db/types';
import type { SleepRecord } from '../db/wellbeing';

/** The Saved screen closes this long after the tick shows (Daily Log Next DONE_MS). */
export const DONE_MS = 1100;

/**
 * Today's welcome is still open: not finished or skipped, and no sleep answer yet.
 * A sleep answer that came from another phone by sync counts as answered.
 */
export function welcomeOpen(row: Pick<CheckIn, 'status'> | null, sleep: Pick<SleepRecord, 'skipped'> | null): boolean {
  if (row && row.status !== 'in_progress') return false;
  return !sleep;
}

/** The full screen pops up by itself from the 4 AM day start until 12:00 while today is open. */
export function welcomeShows(now: Date, open: boolean): boolean {
  return open && nowDayMin(now) < FULL_UNTIL;
}

/** From 12:00 until the next 4 AM Home shows "Log last night's sleep" instead; it opens the welcome at step 2. */
export function sleepCardShows(now: Date, open: boolean): boolean {
  return open && nowDayMin(now) >= FULL_UNTIL;
}

export type HelloKind = 'hi' | 'morning' | 'afternoon' | 'evening';

/** "Hi, <name>" when the line already says good morning, else the greeting by the hour (before 12, before 17, later). */
export function helloKind(line: string, greetings: string[], now: Date): HelloKind {
  const start = line.trim().toLowerCase();
  if (greetings.some((g) => g && start.startsWith(g.trim().toLowerCase()))) return 'hi';
  const h = now.getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

/** Hours slept as "7h 30m" (rounded to 5 minutes); '' when the two times are the same or not times. */
export function sleptText(bed: string | null, wake: string | null): string {
  return fmtHours(hoursBetween(bed, wake));
}

/** "7:00" from "07:00" (no leading zero), as Daily Log Next writes the wake time. */
export function clockText(t: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':');
  return `${Number(h)}:${m}`;
}


/** "Slept well · 8h · up at 7:00" (Daily Log Next summaryOf, in the app's language); '' for no record or a skipped one. */
export function summaryText(rec: Pick<SleepRecord, 'skipped' | 'quality' | 'hours' | 'wake'> | null, t: TFunction): string {
  if (!rec || rec.skipped) return '';
  const bits = [t(`welcome.quality.${rec.quality != null && rec.quality >= 1 && rec.quality <= 5 ? rec.quality : 0}`)];
  const h = fmtHours(rec.hours);
  if (h) bits.push(h);
  if (rec.wake) bits.push(t('welcome.upAt', { wake: clockText(rec.wake) }));
  return bits.join(' \u00b7 ');
}
