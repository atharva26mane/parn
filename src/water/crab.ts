// The crab pal on the water tank, from Daily Log Next (src/lib/forest/crab.ts): its mood and what it says.
// Codes and numbers only; words come from i18n.

export type CrabMood = 'happy' | 'asleep' | 'party' | 'sleepy' | 'ok';

/** How long the crab stays happy after a sip, and how long its bubble shows. Same as Daily Log Next. */
export const CRAB_HAPPY_MS = 5000;
export const CRAB_BUBBLE_MS = 3200;
/** No happy face for water that loads in the first 4 s after the screen opens. */
export const CRAB_BOOT_QUIET_MS = 4000;

export type CrabInput = {
  now: Date;
  total: number;
  goal: number;
  wakeAt: Date | null;
  sleepAt: Date | null;
  /** The water plan says you are behind. */
  behind: boolean;
  happyUntil: number;
};

/** Mood order: asleep > goal party > just drank > behind (sleepy) > ok. */
export function crabMood(i: CrabInput): CrabMood {
  const t = i.now.getTime();
  if (i.wakeAt && i.sleepAt && (t < i.wakeAt.getTime() - 15 * 60_000 || t > i.sleepAt.getTime())) return 'asleep';
  if (i.goal > 0 && i.total >= i.goal) return 'party';
  if (t < i.happyUntil) return 'happy';
  return i.behind ? 'sleepy' : 'ok';
}
