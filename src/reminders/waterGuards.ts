// Last rules for water alerts (Daily Log Next PR 39, `waterGuards` in src/lib/reminders/schedule.ts), run after the
// water plan's sips and the open bottle's steps are both planned. Pure: no notification or storage code.
//   1. No water or bottle alert between bedtime and wake time.
//   2. No sip alert within 20 minutes after the last water log (bottle steps keep their own pace).
//   3. At most one water or bottle alert every 15 minutes: when two fall closer, the earlier one stays.
// Other alerts (own reminders, to-dos, medicines) never pass through here.
import type { BottleReminder } from './bottle';
import type { Reminder } from './planner';

/** Water and bottle alerts are kept at least this far apart. */
export const WATER_MIN_GAP_MS = 15 * 60_000;
/** No sip alert this soon after water was logged. */
export const WATER_RECENT_MS = 20 * 60_000;

export type GuardKind = 'water' | 'bottle';
export type GuardItem = { at: Date; kind: GuardKind };
export type GuardContext = {
  /** 'HH:MM' local. */
  wake: string;
  /** 'HH:MM' local; may be after midnight. */
  sleep: string;
  /** When water was last logged, or null. */
  lastWaterAt: Date | null;
  now: Date;
};

function minutes(hhmm: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return fallback;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v < 1440 ? v : fallback;
}

/** True between bedtime and wake time (bedtime may be after midnight). */
export function asleepAt(at: Date, wake: string, sleep: string): boolean {
  const w = minutes(wake, 390);
  const b = minutes(sleep, 1380);
  const m = at.getHours() * 60 + at.getMinutes();
  if (w === b) return false;
  return b > w ? m >= b || m < w : m >= b && m < w;
}

/** Keeps the alerts that pass the three rules, in time order. Items keep their own extra fields. */
export function waterGuards<T extends GuardItem>(list: T[], c: GuardContext): T[] {
  const now = c.now.getTime();
  const last = c.lastWaterAt && c.lastWaterAt.getTime() <= now ? c.lastWaterAt.getTime() : null;
  let prev = -Infinity;
  return [...list]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .filter((x) => {
      const at = x.at.getTime();
      if (asleepAt(x.at, c.wake, c.sleep)) return false;
      if (x.kind === 'water' && last !== null && at - last < WATER_RECENT_MS) return false;
      if (at - prev < WATER_MIN_GAP_MS) return false;
      prev = at;
      return true;
    });
}

/** The newest water log at or before now, from the plan's logs. */
export function lastWaterAt(logs: { loggedAt: Date; ml: number }[], now: Date): Date | null {
  let best: Date | null = null;
  for (const l of logs) {
    if (l.ml <= 0 || l.loggedAt.getTime() > now.getTime()) continue;
    if (!best || l.loggedAt.getTime() > best.getTime()) best = l.loggedAt;
  }
  return best;
}

/** Runs the guards over the plan's sips and the bottle's steps together; returns what stays of each. */
export function guardWaterAndBottle(water: Reminder[], bottle: BottleReminder[], c: GuardContext): { water: Reminder[]; bottleIds: Set<string> } {
  const items = [...water.map((r) => ({ at: r.at, kind: 'water' as const, id: r.id })), ...bottle.map((r) => ({ at: r.at, kind: 'bottle' as const, id: r.id }))];
  const kept = waterGuards(items, c);
  const waterIds = new Set(kept.filter((x) => x.kind === 'water').map((x) => x.id));
  return { water: water.filter((r) => waterIds.has(r.id)), bottleIds: new Set(kept.filter((x) => x.kind === 'bottle').map((x) => x.id)) };
}
