// Which check-in is due, and where answers are stored. Ports `MEAL_DEF`, `meals`, `store`, `day`, `mark`, `enabled`,
// `slotOn`, `windows`, `slotNow`, `nextSlot`, `TITLE`, `later`, `snoozed`, `auto` and `open`'s slot choice
// (index.html ~11772-11856, 12089-12122).
import type { Settings } from '../storage/types';
import { getTodayKey } from '../time/day';
import { ckNowMin, ckToMin, fix } from './time';

export type Slot = 'wake' | 'breakfast' | 'lunch' | 'dinner' | 'sleep';
export type Meal = 'breakfast' | 'lunch' | 'dinner';
export type DayCheckins = Record<string, { at: number; [k: string]: unknown }>;
export type Checkins = Record<string, DayCheckins>;

export const MEAL_DEF: Record<Meal, string> = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' };
export const TITLE: Record<Slot, string> = {
  wake: 'Morning check-in',
  breakfast: 'Before breakfast',
  lunch: 'Before lunch',
  dinner: 'Before dinner',
  sleep: 'Before sleep',
};

export function ckMeals(s: Settings): Record<Meal, string> {
  const mt = s.mealTimes || {};
  return {
    breakfast: mt.breakfast || MEAL_DEF.breakfast,
    lunch: mt.lunch || MEAL_DEF.lunch,
    dinner: mt.dinner || MEAL_DEF.dinner,
  };
}
export function ckStore(s: Settings): Checkins {
  return s.checkins && typeof s.checkins === 'object' ? (s.checkins as Checkins) : {};
}
export function ckDay(s: Settings, key: string): DayCheckins {
  return ckStore(s)[key] || {};
}
/** Check-ins on at all (`SETTINGS.checkinCards !== false`). */
export function ckEnabled(s: Settings): boolean {
  return s.checkinCards !== false;
}
export function slotOn(s: Settings, id: Slot): boolean {
  const o = s.checkinSlots || {};
  return o[id] !== false;
}

/**
 * Mark a slot done for today with its answers (`{at, ...val}`) and keep only the newest 30 days. Returns the new
 * store (the old code then saved settings).
 */
export function markCheckin(
  checkins: unknown,
  slot: string,
  val: Record<string, unknown> | null | undefined,
  now: Date,
): Checkins {
  const c: Checkins = { ...(checkins && typeof checkins === 'object' ? (checkins as Checkins) : {}) };
  const k = getTodayKey(now);
  c[k] = { ...(c[k] || {}) };
  c[k][slot] = Object.assign({ at: now.getTime() }, val || {});
  Object.keys(c)
    .sort()
    .slice(0, -30)
    .forEach((x) => {
      delete c[x];
    });
  return c;
}

export interface CkWindow {
  id: Slot;
  from: number;
  to: number;
}

/** The five windows in day minutes. Defaults wake 06:30, bed 23:00 (a bed before wake is moved to the next day). */
export function windows(s: Settings): CkWindow[] {
  const pr = s.profile || {};
  let w = fix(ckToMin(pr.wake));
  let b = fix(ckToMin(pr.bed));
  const m = ckMeals(s);
  const B = fix(ckToMin(m.breakfast)) as number;
  const L = fix(ckToMin(m.lunch)) as number;
  const D = fix(ckToMin(m.dinner)) as number;
  if (w == null) w = 390;
  if (b == null) b = 1380;
  if (b <= w) b += 1440;
  return [
    { id: 'wake', from: w - 60, to: Math.max(w + 180, L - 45) },
    { id: 'breakfast', from: B - 50, to: B + 20 },
    { id: 'lunch', from: L - 50, to: L + 30 },
    { id: 'dinner', from: D - 50, to: D + 30 },
    { id: 'sleep', from: b - 100, to: b + 180 },
  ];
}

/** The open slot not done yet and switched on; wake wins, else the latest. */
export function slotNow(s: Settings, now: Date): Slot | null {
  const n = ckNowMin(now);
  const t = ckDay(s, getTodayKey(now));
  const open = windows(s).filter((x) => n >= x.from && n <= x.to && !t[x.id] && slotOn(s, x.id));
  if (!open.length) return null;
  return open.some((x) => x.id === 'wake') ? 'wake' : open[open.length - 1].id;
}

/** The next window that starts later today and is not done (on/off switches are not checked, as before). */
export function nextSlot(s: Settings, now: Date): CkWindow | null {
  const n = ckNowMin(now);
  const t = ckDay(s, getTodayKey(now));
  const w = windows(s).filter((x) => x.from > n && !t[x.id]);
  return w.length ? w[0] : null;
}

/** `open(force, slot)`: which slot to show. Forced with nothing open: the next one, or wake when not done yet, else sleep. */
export function pickSlot(s: Settings, now: Date, force: boolean, slot?: Slot | null): Slot | null {
  if (!ckEnabled(s) && !force) return null;
  let sl = slot || slotNow(s, now);
  if (!sl && force) {
    const nx = nextSlot(s, now);
    sl = ckDay(s, getTodayKey(now)).wake ? (nx ? nx.id : 'sleep') : 'wake';
  }
  return sl || null;
}

export interface Snooze {
  day: string;
  slot: string;
  until: number;
}
export const SNOOZE_MS = 45 * 60000;

/** "Later" while cards are left: snooze this slot 45 min (`dl_ck_snooze`). Null when every card was done (no snooze). */
export function laterSnooze(slot: Slot, cardsLeft: boolean, now: Date): Snooze | null {
  return cardsLeft ? { day: getTodayKey(now), slot, until: now.getTime() + SNOOZE_MS } : null;
}
export function isSnoozed(z: unknown, slot: string, now: Date): boolean {
  const s = z as Snooze | null;
  return !!(s && s.day === getTodayKey(now) && s.slot === slot && now.getTime() < s.until);
}

export interface AutoInput {
  settings: Settings;
  now: Date;
  /** cards already showing */
  showing: boolean;
  /** `__wp2ui.on()` */
  wp2On: boolean;
  pastDay: boolean;
  /** localStorage dl_wp2_ci_skip */
  skipDay: string | null;
  /** a sheet (.overlay.open) or the Settings page is open */
  sheetOpen: boolean;
  /** the sign-in gate shows */
  gateShown: boolean;
  /** parsed dl_ck_snooze */
  snooze: unknown;
}

export type AutoResult = { action: 'none' } | { action: 'markOld' } | { action: 'open'; slot: Slot };

/** Old `auto()`: should the cards pop up by themselves now? `markOld` = mark wake {old:1} because the wp2 check-in was done. */
export function autoCheck(i: AutoInput): AutoResult {
  const s = i.settings;
  if (!ckEnabled(s) || i.showing) return { action: 'none' };
  if (!s.onboarded) return { action: 'none' };
  if (!i.wp2On) return { action: 'none' };
  if (i.pastDay) return { action: 'none' };
  const key = getTodayKey(i.now);
  if (i.skipDay === key) return { action: 'none' };
  if (i.sheetOpen) return { action: 'none' };
  if (i.gateShown) return { action: 'none' };
  const sl = slotNow(s, i.now);
  if (!sl || isSnoozed(i.snooze, sl, i.now)) return { action: 'none' };
  if (sl === 'wake' && s.wp2 && s.wp2.ci && s.wp2.ci[key] && ckDay(s, key).wake == null) return { action: 'markOld' };
  return { action: 'open', slot: sl };
}

export const AUTO_FIRST_MS = 2600;
export const AUTO_RESUME_MS = 900;
export const AUTO_EVERY_MS = 5 * 60000;
