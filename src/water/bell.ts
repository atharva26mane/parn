// The bell on the Water tab, as on Home (DLN shares one header): today's reminders due within the hour, counted
// until Updates is opened from here. The count makes the bell ring when it goes up (useBellRing).
import { useCallback, useEffect, useState } from 'react';
import { getDb, listReminders } from '../db';
import { bellCount, dueSoon, seenNow, type DueSoon } from '../home/updates';
import { loadMealCtx } from '../reminders/mealCtx';
import { mealToday } from '../reminders/custom';
import { onRemindersChanged } from '../reminders/events';
import { firesOn, reminderOn } from '../reminders/sheet';

export function useWaterBell(userId: string, today: string, now: Date, active: boolean): { count: number; open: () => void } {
  const [due, setDue] = useState<DueSoon[]>([]);
  const [seen, setSeen] = useState<{ day: string; ids: string[] }>({ day: '', ids: [] });
  const load = useCallback(async () => {
    try {
      const db = await getDb();
      const current = new Date();
      const list = await listReminders(db, userId);
      const meal = (await loadMealCtx(db, userId, current)).ctx;
      const on = list.filter((r) => (r.repeat === 'once' ? reminderOn(r) : firesOn(r, current))).map((r) => ({ ...r, why: mealToday(r, meal, current) }));
      setDue(dueSoon(on, today, current));
    } catch {
      setDue([]);
    }
  }, [today, userId]);
  // Reloaded with the screen's clock (every 30 s) and whenever reminders change.
  const minute = Math.floor(now.getTime() / 30_000);
  useEffect(() => {
    if (!active) return undefined;
    void Promise.resolve().then(load);
    return onRemindersChanged(() => void load());
  }, [active, load, minute]);
  const count = bellCount(due, seen.day === today ? seen.ids : []);
  return { count, open: () => setSeen({ day: today, ids: seenNow(due) }) };
}
