import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getCheckIn, getDb, getProfile } from '../db';
import { welcomeDue } from '../logic/welcome';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planData';
import { useTodayKey } from '../lib/useTodayKey';
import { isCheckInDismissed, markCheckInDismissed, shouldOpenCheckIn, todayKey } from './logic';
import { getCheckInEnabled } from './prefs';

/**
 * True when the morning welcome should be showing by itself: on app open and each time the app comes back,
 * after wake time and within the morning window (until noon, or 4 hours after wake), if today's welcome is not done or skipped.
 * `close` (Android back) hides it until the next cold start; skipping or finishing writes a row, so it is not asked again that day.
 */
export function useCheckInGate(userId: string): { open: boolean; close: () => void; show: () => void } {
  const [open, setOpen] = useState(false);
  const dayKeyNow = useTodayKey();

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const db = await getDb();
        const now = new Date();
        const profile = await getProfile(db, userId);
        const key = todayKey(now);
        const today = await getCheckIn(db, userId, key);
        const wake = profile?.wake_time ?? PLAN_DEFAULT_WAKE;
        // Daily Log's welcome window: only in the morning (until noon, or 4 hours after wake). A done or skipped day is checked below.
        const morning = welcomeDue(key, null, now.getHours() * 60 + now.getMinutes(), wake);
        const should = morning && shouldOpenCheckIn({
          now,
          wake,
          sleep: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP,
          enabled: await getCheckInEnabled(db, userId),
          today,
          dismissedThisSession: isCheckInDismissed(),
        });
        if (active && should) setOpen(true);
      } catch {
        // Never block the app because of the check-in.
      }
    };
    void check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId, dayKeyNow]);

  return { open, show: () => setOpen(true), close: () => {
    markCheckInDismissed(); // back button: stay closed until the next cold start (skip and finish also write a row)
    setOpen(false);
  } };
}
