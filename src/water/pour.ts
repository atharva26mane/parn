// Drag-to-pour, from Daily Log: hold the water card, then drag up. 80% of the card's height pours 1000 ml.
// Amounts move in 10 ml steps; the phone ticks at every 50 ml; under 10 ml nothing is logged.

export const POUR_HOLD_MS = 300;
export const POUR_MAX_ML = 1000;
export const POUR_MIN_ML = 10;
export const POUR_TICK_ML = 50;

/** ml for an upward drag of `up` px on a card `height` px tall. A downward drag pours nothing. */
export function pourMl(up: number, height: number): number {
  if (!(height > 0) || !(up > 0)) return 0;
  const ml = Math.round(((up / (height * 0.8)) * POUR_MAX_ML) / 10) * 10;
  return Math.max(0, Math.min(POUR_MAX_ML, ml));
}

/** True when the amount crossed a 50 ml step, so the phone gives one tick. */
export function pourTicked(prev: number, next: number): boolean {
  return Math.floor(prev / POUR_TICK_ML) !== Math.floor(next / POUR_TICK_ML);
}

/** True when the pour is big enough to log. */
export function pourCommits(ml: number): boolean {
  return ml >= POUR_MIN_ML;
}

/** How full the water card looks, 0 to 1, with an amount being poured on top. */
export function fillLevel(total: number, pouring: number, goal: number): number {
  if (!(goal > 0)) return 0;
  return Math.max(0, Math.min(1, (total + pouring) / goal));
}
