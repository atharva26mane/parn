// Weight, caffeine and sleep insights (Daily Log Next PR 25, "Part B"): Parn's wrapper around the logic copied in
// src/dln/track. That logic writes English sentences; Parn shows its numbers through i18n instead, so these helpers
// return keys and numbers. The caffeine cutoff is a phone setting (see tasks/PARITY.md).
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import type { AllData, Settings } from '../dln/storage/types';
import { dayMinutes } from '../dln/time/day';
import { CAF_CUTOFF_DEFAULT, CAF_DRINKS, cafDay, type CafDrink } from '../dln/track/caffeine';
import { nights, SLEEP_MIN_NIGHTS, type Night } from '../dln/track/sleepInsights';
import { KG_MAX, KG_MIN, num, WAIST_MAX, WAIST_MIN } from '../dln/track/weight';

export { CAF_DRINKS, type CafDrink };

/** What is wrong with the weight boxes, as an i18n key under track.weight.error; '' when fine. Waist is optional. */
export function weightError(kg: string, waist: string): '' | 'kgEmpty' | 'kgNumber' | 'kgRange' | 'waistNumber' | 'waistRange' {
  const w = num(kg);
  if (!kg.trim()) return 'kgEmpty';
  if (isNaN(w)) return 'kgNumber';
  if (w < KG_MIN || w > KG_MAX) return 'kgRange';
  if (waist.trim()) {
    const c = num(waist);
    if (isNaN(c)) return 'waistNumber';
    if (c < WAIST_MIN || c > WAIST_MAX) return 'waistRange';
  }
  return '';
}

// ---------- caffeine ----------

const cutKey = (userId: string) => `track.cafCutoff:${userId}`;
export const CUTOFF_CHOICES = ['14:00', '15:00', '16:00', '17:00', '18:00'] as const;

export async function getCafCutoff(db: Db, userId: string): Promise<string> {
  const v = await getSetting(db, cutKey(userId));
  return v && /^\d{2}:\d{2}$/.test(v) ? v : CAF_CUTOFF_DEFAULT;
}

export async function setCafCutoff(db: Db, userId: string, v: string): Promise<void> {
  await setSetting(db, cutKey(userId), v);
}

/** Daily Log Next's settings shape for the copied logic. */
export const cafSettings = (cutoff: string, waterTarget?: number): Settings => ({ caffeine: { cutoff }, waterTarget } as Settings);

/** A drink at this time is past the cutoff (the gentle note shows). */
export const pastCutoff = (time: string, cutoff: string) => dayMinutes(time) > dayMinutes(cutoff);

/** A day's caffeine: cups, the last time, and cups past the cutoff. */
export function cafSummary(data: AllData, day: string, cutoff: string) {
  return cafDay(data, day, cutoff);
}

// ---------- sleep insights ----------

export type SleepFact = { kind: 'water' | 'caffeine' | 'dinner' | 'bed'; min: number; more: boolean; litres?: number };
export type SleepFacts = { nights: number; left: number; facts: SleepFact[] };

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** Minutes more sleep in group a than in b, when both have 2+ nights and the gap is 15 min or more (as Daily Log Next). */
function gap(a: Night[], b: Night[]): number | null {
  if (a.length < 2 || b.length < 2) return null;
  const d = (avg(a.map((n) => n.hours)) - avg(b.map((n) => n.hours))) * 60;
  return Math.abs(d) >= 15 ? d : null;
}
const round5 = (m: number) => Math.round(Math.abs(m) / 5) * 5;

/** Daily Log Next's sleepInsights as data: what goes with better nights in the person's own logs (7+ nights). */
export function sleepFacts(data: AllData, s: Settings, now: Date): SleepFacts {
  const ns = nights(data, s, now);
  if (ns.length < SLEEP_MIN_NIGHTS) return { nights: ns.length, left: SLEEP_MIN_NIGHTS - ns.length, facts: [] };
  const facts: SleepFact[] = [];
  const target = Math.max(500, +(s.waterTarget || 2500) / 2);
  const wd = gap(ns.filter((n) => n.water >= target), ns.filter((n) => n.water < target));
  if (wd !== null) facts.push({ kind: 'water', min: round5(wd), more: wd > 0, litres: Math.round(target / 100) / 10 });
  const cd = gap(ns.filter((n) => n.late), ns.filter((n) => !n.late));
  if (cd !== null) facts.push({ kind: 'caffeine', min: round5(cd), more: cd > 0 });
  const dd = gap(ns.filter((n) => n.lateDinner === true), ns.filter((n) => n.lateDinner === false));
  if (dd !== null) facts.push({ kind: 'dinner', min: round5(dd), more: dd > 0 });
  const withBed = ns.filter((n) => !isNaN(n.bed));
  const bd = gap(withBed.filter((n) => n.bed <= 23 * 60 + 30), withBed.filter((n) => n.bed > 23 * 60 + 30));
  if (bd !== null) facts.push({ kind: 'bed', min: round5(bd), more: bd > 0 });
  return { nights: ns.length, left: 0, facts };
}
