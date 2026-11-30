import { dayBoundsUtc, dayKey } from './day';

export const GLASS_DEFAULT_ML = 250;
export const CUSTOM_MIN_ML = 10;
export const CUSTOM_MAX_ML = 1500;
export const SIZE_MIN_ML = 50;
export const SIZE_MAX_ML = 1000;
export const DEFAULT_GOAL_ML = 2500;
export const EDIT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const UNDO_MS = 5000;
export const SLOW_DOWN_THRESHOLD_ML = 800;
export const HOUR_MS = 60 * 60 * 1000;

export const DEFAULT_UNITS = { glass: 250, cup: 200, katori: 150 } as const;
export type UnitName = keyof typeof DEFAULT_UNITS;
export type WaterUnits = Record<UnitName, number>;

/** Errors a form can show. Mapped to translation keys in the UI. */
export type InputError = 'amount' | 'time' | 'date' | 'future' | 'outsideToday' | 'tooOld' | 'units';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: InputError };

/** Custom amount: whole ml from 10 to 1500. */
export function parseCustomAmount(text: string): ParseResult<number> {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'amount' };
  const ml = Number(trimmed);
  if (ml < CUSTOM_MIN_ML || ml > CUSTOM_MAX_ML) return { ok: false, error: 'amount' };
  return { ok: true, value: ml };
}

/** Unit sizes: whole ml from 50 to 1000 each. */
export function parseUnits(values: Record<UnitName, string>): ParseResult<WaterUnits> {
  const out = {} as WaterUnits;
  for (const name of Object.keys(DEFAULT_UNITS) as UnitName[]) {
    const text = values[name].trim();
    if (!/^\d+$/.test(text)) return { ok: false, error: 'units' };
    const ml = Number(text);
    if (ml < SIZE_MIN_ML || ml > SIZE_MAX_ML) return { ok: false, error: 'units' };
    out[name] = ml;
  }
  return { ok: true, value: out };
}

/** Saved sizes from storage, falling back to defaults for anything missing or out of range. */
export function unitsFromJson(raw: string | null): WaterUnits {
  if (!raw) return { ...DEFAULT_UNITS };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<UnitName, unknown>>;
    const result = parseUnits({
      glass: String(parsed.glass ?? ''),
      cup: String(parsed.cup ?? ''),
      katori: String(parsed.katori ?? ''),
    });
    return result.ok ? result.value : { ...DEFAULT_UNITS };
  } catch {
    return { ...DEFAULT_UNITS };
  }
}

export function parseHHMM(text: string): { h: number; m: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local calendar date as YYYY-MM-DD. */
export function formatDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatTime(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Shift a 'YYYY-MM-DD' key by whole days (calendar arithmetic, DST-safe). */
export function shiftKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return formatDate(new Date(y, m - 1, d + days));
}

/**
 * A time typed as HH:MM that falls inside today's day window (4 AM today to now).
 * Times from 4 AM onward are today; times before 4 AM are the early hours of tomorrow's calendar date.
 */
export function resolveTodayTime(hhmm: string, now: Date): ParseResult<Date> {
  const parsed = parseHHMM(hhmm);
  if (!parsed) return { ok: false, error: 'time' };
  const key = dayKey(now);
  const [y, m, d] = key.split('-').map(Number);
  const dayStart = new Date(dayBoundsUtc(key).start);
  const onKeyDate = new Date(y, m - 1, d, parsed.h, parsed.m, 0, 0);
  const candidate = onKeyDate >= dayStart ? onKeyDate : new Date(y, m - 1, d + 1, parsed.h, parsed.m, 0, 0);
  if (candidate > now || candidate < dayStart) return { ok: false, error: 'outsideToday' };
  return { ok: true, value: candidate };
}

/** Local date + time for editing a log. Must not be in the future or outside the 30-day window. */
export function resolveLogTime(dateText: string, hhmm: string, now: Date): ParseResult<Date> {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  if (!dm) return { ok: false, error: 'date' };
  const parsed = parseHHMM(hhmm);
  if (!parsed) return { ok: false, error: 'time' };
  const [y, m, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  const value = new Date(y, m - 1, d, parsed.h, parsed.m, 0, 0);
  if (formatDate(value) !== `${dm[1]}-${dm[2]}-${dm[3]}`) return { ok: false, error: 'date' };
  if (value.getTime() > now.getTime()) return { ok: false, error: 'future' };
  if (now.getTime() - value.getTime() > EDIT_WINDOW_MS) return { ok: false, error: 'tooOld' };
  return { ok: true, value };
}

/** One soft message per hour, only when more than 800 ml was logged in the last hour. */
export function shouldShowSlowDown(recentMl: number, lastShownMs: number | null, nowMs: number): boolean {
  if (recentMl <= SLOW_DOWN_THRESHOLD_ML) return false;
  return lastShownMs === null || nowMs - lastShownMs >= HOUR_MS;
}

/** Goal progress as a whole percentage, capped at 100 for the bar. */
export function progressPercent(total: number, goal: number): number {
  if (goal <= 0) return 100;
  return Math.min(100, Math.round((total / goal) * 100));
}

/** Glasses as text with at most one decimal, e.g. 5, 5.5. */
export function glassesText(total: number, glassMl: number): string {
  const value = Math.round((total / glassMl) * 10) / 10;
  return String(value);
}

/**
 * Wraps an async action so a second call while the first is running does nothing.
 * Used for quick buttons so a double tap writes one log.
 */
export function singleFlight<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R | undefined> {
  let busy = false;
  return async (...args: A) => {
    if (busy) return undefined;
    busy = true;
    try {
      return await fn(...args);
    } finally {
      busy = false;
    }
  };
}
