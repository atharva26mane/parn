import type { Meal } from '../db/types';

/** Which meal fits the clock. Only a starting choice; the person can change it. */
export function mealForTime(now: Date): Meal {
  const h = now.getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  return 'dinner';
}
