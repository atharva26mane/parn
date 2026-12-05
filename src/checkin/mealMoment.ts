import type { Meal } from '../db/types';

export type MomentMeal = Exclude<Meal, 'snack'>;
/** Fixed windows for now (minutes after midnight). Meal times in settings come later. */
export const MEAL_WINDOWS: Record<MomentMeal, [number, number]> = {
  breakfast: [7 * 60 + 30, 10 * 60 + 30],
  lunch: [12 * 60 + 30, 15 * 60],
  dinner: [19 * 60 + 30, 22 * 60 + 30],
};
export const MAX_PROMPTS = 2;
export const GAP_MS = 30 * 60 * 1000;

export type PromptState = { count: number; lastAt: number | null };
export const parsePrompt = (raw: string | null): PromptState => {
  const [c, l] = (raw ?? '').split('|');
  const count = Number(c);
  return { count: Number.isFinite(count) && count > 0 ? count : 0, lastAt: l ? Number(l) : null };
};
export const formatPrompt = (s: PromptState): string => `${s.count}|${s.lastAt ?? ''}`;

export function mealInWindow(now: Date): MomentMeal | null {
  const m = now.getHours() * 60 + now.getMinutes();
  for (const meal of Object.keys(MEAL_WINDOWS) as MomentMeal[]) {
    const [a, b] = MEAL_WINDOWS[meal];
    if (m >= a && m < b) return meal;
  }
  return null;
}

/**
 * The meal moment shows when meals are switched on, it is a meal window, nothing is logged for that meal today,
 * and it has been shown fewer than 2 times (the second time at least 30 minutes after the first).
 */
export function mealDue(input: { now: Date; enabled: boolean; loggedMeals: readonly Meal[]; prompt: (meal: MomentMeal) => PromptState }): MomentMeal | null {
  if (!input.enabled) return null;
  const meal = mealInWindow(input.now);
  if (!meal || input.loggedMeals.includes(meal)) return null;
  const p = input.prompt(meal);
  if (p.count >= MAX_PROMPTS) return null;
  if (p.lastAt !== null && input.now.getTime() - p.lastAt < GAP_MS) return null;
  return meal;
}
