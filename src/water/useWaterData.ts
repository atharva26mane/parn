// What the Water screen shows, read from the phone's database. Reloads when anything is logged
// and every 30 seconds for the clock.
import { useCallback, useEffect, useState } from 'react';
import { getDb, getProfile, listLogsForDay, logsBetween, type WaterLog } from '../db';
import { dayBoundsUtc, dayKey } from '../lib/day';
import { usualMeals, type UsualMeals } from '../reminders/mealLink';
import { listFeelSince, listPlanSignalsSince } from '../db/wellbeing';
import { loadPlan } from '../lib/planData';
import { onWaterChanged } from '../lib/waterEvents';
import { planSignals } from '../logic/trackSignal';
import { freshSignals, SIGNAL_TTL_MS, type BodySignal, type Plan, type PlanSettings } from '../plan';
import type { ReasonCode } from '../plan/reason';
import { loadBottle, type BottleData } from './bottleStore';

export type WaterData = {
  ready: boolean;
  logs: WaterLog[];
  plan: Plan | null;
  reason: ReasonCode;
  signals: BodySignal[];
  bottle: BottleData;
  /** The plan's wake, sleep and slot settings, for the day bar. */
  settings: PlanSettings | null;
  meals: UsualMeals;
  /** Drinks of the last 30 days (not today), per day, for the race against your best day. */
  past: { key: string; drinks: { at: Date; ml: number }[] }[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

const EMPTY: WaterData = { ready: false, logs: [], plan: null, reason: 'onSchedule', signals: [], bottle: { size: 0, open: null, last: null, loggedMl: 0 }, settings: null, meals: usualMeals(null), past: [] };

export function useWaterData(userId: string, today: string, active: boolean): { data: WaterData; now: Date; reload: () => Promise<void> } {
  const [data, setData] = useState<WaterData>(EMPTY);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    const since = new Date(current.getTime() - SIGNAL_TTL_MS);
    const todayStart = new Date(dayBoundsUtc(today).start).getTime();
    const [logs, bundle, feel, saved, bottle, profile, older] = await Promise.all([
      listLogsForDay(db, userId, today),
      loadPlan(db, userId, current, today),
      listFeelSince(db, userId, since),
      listPlanSignalsSince(db, userId, since),
      loadBottle(db, userId, current.getTime()),
      getProfile(db, userId),
      logsBetween(db, userId, todayStart - 30 * DAY_MS, todayStart),
    ]);
    const byDay = new Map<string, { at: Date; ml: number }[]>();
    for (const l of older) {
      const k = dayKey(l.logged_at);
      const list = byDay.get(k) ?? [];
      list.push({ at: new Date(l.logged_at), ml: l.amount_ml });
      byDay.set(k, list);
    }
    // "How I feel" answers on this phone, plus signals synced from another phone. The newest of each kind wins.
    const signals = freshSignals([...feel.flatMap((f) => planSignals(f.answers, f.at)), ...saved], current);
    setData({ ready: true, logs, plan: bundle.plan, reason: bundle.reason, signals, bottle, settings: bundle.settings, meals: usualMeals(profile), past: [...byDay].map(([key, drinks]) => ({ key, drinks })) });
    setNow(current);
  }, [userId, today]);

  useEffect(() => {
    if (!active) return undefined;
    void Promise.resolve().then(reload);
    const off = onWaterChanged(() => void reload());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => { off(); clearInterval(timer); };
  }, [active, reload]);

  return { data, now, reload };
}
