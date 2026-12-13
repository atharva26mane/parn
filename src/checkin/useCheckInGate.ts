import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getCheckIn, getDb } from '../db';
import { getSleepRecord } from '../db/wellbeing';
import { useTodayKey } from '../lib/useTodayKey';
import { welcomeOpen, welcomeShows } from '../welcome/rules';
import { isCheckInDismissed, markCheckInDismissed, todayKey } from './logic';
import { getCheckInEnabled } from './prefs';

export type WelcomeStart = 1 | 2;

/**
 * The morning welcome, as in Daily Log Next: it opens by itself from the 4 AM day start until 12:00 while today
 * is not answered or skipped, checked on start and each time the app comes back. After 12:00 Home shows
 * "Log last night's sleep" instead, which opens it at step 2.
 * `close` (Android back) keeps it closed until the next cold start; Skip and Save write today's answer.
 */
export function useCheckInGate(userId: string): { open: boolean; at: WelcomeStart; close: () => void; show: (at?: WelcomeStart) => void } {
  const [state, setState] = useState<{ open: boolean; at: WelcomeStart }>({ open: false, at: 1 });
  const dayKeyNow = useTodayKey();

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        if (isCheckInDismissed()) return;
        const db = await getDb();
        const now = new Date();
        const key = todayKey(now);
        const [row, sleep, enabled] = await Promise.all([getCheckIn(db, userId, key), getSleepRecord(db, userId, key), getCheckInEnabled(db, userId)]);
        if (active && enabled && welcomeShows(now, welcomeOpen(row, sleep))) setState((s) => (s.open ? s : { open: true, at: 1 }));
      } catch {
        // Never block the app because of the welcome.
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId, dayKeyNow]);

  return {
    open: state.open,
    at: state.at,
    show: (at: WelcomeStart = 1) => setState({ open: true, at }),
    close: () => {
      markCheckInDismissed();
      setState((s) => ({ ...s, open: false }));
    },
  };
}
