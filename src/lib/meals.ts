import type { Meal } from '../db/types';

/** The meal that is most likely right for this time of day. The user can always change it. */
export function defaultMeal(now: Date): Meal {
  const h = now.getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  return 'dinner';
}
