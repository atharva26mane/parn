// What the Water screen shows, read from the phone's database. Reloads when anything is logged
// and every 30 seconds for the clock.
import { useCallback, useEffect, useState } from 'react';
import { getDb, listLogsForDay, type WaterLog } from '../db';
import { listFeelSince, listPlanSignalsSince } from '../db/wellbeing';
import { loadPlan } from '../lib/planData';
import { onWaterChanged } from '../lib/waterEvents';
import { planSignals } from '../logic/trackSignal';
import { freshSignals, SIGNAL_TTL_MS, type BodySignal, type Plan } from '../plan';
import type { ReasonCode } from '../plan/reason';
import { loadBottle, type BottleData } from './bottleStore';

export type WaterData = {
  ready: boolean;
  logs: WaterLog[];
  plan: Plan | null;
  reason: ReasonCode;
  signals: BodySignal[];
  bottle: BottleData;
};

const EMPTY: WaterData = { ready: false, logs: [], plan: null, reason: 'onSchedule', signals: [], bottle: { size: 0, open: null, last: null, loggedMl: 0 } };

export function useWaterData(userId: string, today: string, active: boolean): { data: WaterData; now: Date; reload: () => Promise<void> } {
  const [data, setData] = useState<WaterData>(EMPTY);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    const since = new Date(current.getTime() - SIGNAL_TTL_MS);
    const [logs, bundle, feel, saved, bottle] = await Promise.all([
      listLogsForDay(db, userId, today),
      loadPlan(db, userId, current, today),
      listFeelSince(db, userId, since),
      listPlanSignalsSince(db, userId, since),
      loadBottle(db, userId, current.getTime()),
    ]);
    // "How I feel" answers on this phone, plus signals synced from another phone. The newest of each kind wins.
    const signals = freshSignals([...feel.flatMap((f) => planSignals(f.answers, f.at)), ...saved], current);
    setData({ ready: true, logs, plan: bundle.plan, reason: bundle.reason, signals, bottle });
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
