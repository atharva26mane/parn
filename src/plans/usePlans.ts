// The plans and the to-dos they read, reloaded whenever a log or to-do changes (Home's plan strip).
import { useCallback, useEffect, useState } from 'react';
import { getDb, listPlans, planTodos } from '../db';
import { onDayChanged } from '../lib/dayEvents';
import type { PlanItem, PlanTodo } from '../dln/plans/plans';

export function usePlans(userId: string): { plans: PlanItem[]; todos: PlanTodo[]; reload: () => void } {
  const [state, setState] = useState<{ plans: PlanItem[]; todos: PlanTodo[] }>({ plans: [], todos: [] });
  const load = useCallback(async () => {
    try {
      const db = await getDb();
      const [plans, todos] = await Promise.all([listPlans(db, userId), planTodos(db, userId)]);
      setState({ plans, todos });
    } catch {
      // Keep what is shown.
    }
  }, [userId]);
  useEffect(() => {
    void Promise.resolve().then(load);
    return onDayChanged(() => void load());
  }, [load]);
  return { ...state, reload: () => void load() };
}
