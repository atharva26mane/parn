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

/** The crab's motion, from DLN's .pal styles (01-main.css palBlink, palBob, palBreathe, palZ, palDance, palHop). */
export const CRAB_MOTION = {
  /** Eyes close for a moment at 94-96% of every 5.5 s. */
  blinkMs: 5500,
  /** Sleepy: down 2 px and turned -3° and back, 3.2 s ease-in-out. */
  bobMs: 3200,
  /** Asleep: breathes (scaleY 0.95) every 4 s, and a "z" floats up every 3.6 s. */
  breatheMs: 4000,
  zMs: 3600,
  /** Party: sways ±8° and up 2 px, 0.5 s each way, 8 times. */
  danceMs: 500,
  danceTimes: 8,
  /** Tap: hops 12 px, 600 ms ease-spring. */
  hopMs: 600,
  /** Claws move in 300 ms ease-spring when the mood changes. */
  clawMs: 300,
} as const;

/** The left claw's turn in degrees (the right one turns the other way): up when happy, down when sleepy. */
export function crabClaw(mood: CrabMood): number {
  return mood === 'happy' || mood === 'party' ? 28 : mood === 'sleepy' ? -22 : 0;
}
