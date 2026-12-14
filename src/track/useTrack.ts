// Today's medicines, doses, habits and habit ticks, reloaded whenever a log changes (Home, the sheets and History share it).
import { useCallback, useEffect, useState } from 'react';
import { getDb } from '../db';
import { habitTicksBetween, listHabits, listMeds, takenDoses } from '../db/track';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { shiftDateKey } from '../dln/time/day';
import type { Habit } from '../dln/track/habits';
import type { Med } from '../dln/track/meds';

/** How far back ticks are read for streaks (as Daily Log Next's freeze streak). */
export const STREAK_DAYS = 400;

export type TrackData = { meds: Med[]; taken: Set<string>; habits: Habit[]; ticks: Set<string> };
export const EMPTY_TRACK: TrackData = { meds: [], taken: new Set(), habits: [], ticks: new Set() };

export const tickKey = (habitId: string, day: string) => `${habitId}:${day}`;

export async function loadTrack(userId: string, today: string): Promise<TrackData> {
  const db = await getDb();
  const [meds, taken, habits, ticks] = await Promise.all([listMeds(db, userId), takenDoses(db, userId, today), listHabits(db, userId), habitTicksBetween(db, userId, shiftDateKey(today, -STREAK_DAYS), today)]);
  return { meds, taken, habits, ticks: new Set(ticks.map((t) => tickKey(t.habit_id, t.day_key))) };
}

export function useTrack(userId: string, today: string): { data: TrackData; changed: () => void } {
  const [data, setData] = useState<TrackData>(EMPTY_TRACK);
  const load = useCallback(async () => {
    try {
      setData(await loadTrack(userId, today));
    } catch {
      // Keep what is shown; the next change tries again.
    }
  }, [userId, today]);
  useEffect(() => {
    void Promise.resolve().then(load);
    return onDayChanged(() => void load());
  }, [load]);
  // Every write tells Home, History and the sheets, and starts a sync (Home listens).
  const changed = useCallback(() => emitDayChanged(), []);
  return { data, changed };
}
