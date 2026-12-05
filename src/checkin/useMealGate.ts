import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getDb, getSetting, listFoodForDay, setSetting } from '../db';
import { dayKey } from '../lib/day';
import { useTodayKey } from '../lib/useTodayKey';
import { formatPrompt, mealDue, parsePrompt, MAX_PROMPTS, type MomentMeal, type PromptState } from './mealMoment';

export const mealsEnabledKey = (userId: string) => `meals.enabled:${userId}`;
const promptKey = (userId: string, day: string, meal: MomentMeal) => `meal.prompt:${userId}:${day}:${meal}`;

/** Which meal moment should show now (or null). Checked on open and whenever the app comes back. Never blocks the app. */
export function useMealGate(userId: string): { meal: MomentMeal | null; close: (skip: boolean) => void } {
  const [meal, setMeal] = useState<MomentMeal | null>(null);
  const today = useTodayKey();

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const db = await getDb();
        const now = new Date();
        const day = dayKey(now);
        const enabled = (await getSetting(db, mealsEnabledKey(userId))) === 'yes';
        const logged = (await listFoodForDay(db, userId, day)).map((f) => f.meal);
        const states: Partial<Record<MomentMeal, PromptState>> = {};
        for (const m of ['breakfast', 'lunch', 'dinner'] as MomentMeal[]) states[m] = parsePrompt(await getSetting(db, promptKey(userId, day, m)));
        const due = mealDue({ now, enabled, loggedMeals: logged, prompt: (m) => states[m] as PromptState });
        if (!due || !active) return;
        const s = states[due] as PromptState;
        await setSetting(db, promptKey(userId, day, due), formatPrompt({ count: s.count + 1, lastAt: now.getTime() }));
        setMeal(due);
      } catch {
        // never block the app
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => { active = false; sub.remove(); };
  }, [userId, today]);

  return {
    meal,
    close: (skip) => {
      if (skip && meal) {
        const m = meal;
        void getDb().then((db) => setSetting(db, promptKey(userId, dayKey(new Date()), m), formatPrompt({ count: MAX_PROMPTS, lastAt: Date.now() })));
      }
      setMeal(null);
    },
  };
}
