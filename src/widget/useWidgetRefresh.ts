import { useEffect } from 'react';
import { AppState } from 'react-native';
import { onRemindersChanged } from '../reminders/events';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { refreshWidget } from './refresh';

/**
 * Keeps the home screen widget in step while the app is mounted: every log add/edit/delete/undo, settings change,
 * app open, leaving the app (catches goal and time changes), the 4 AM day change and a language change.
 */
export function useWidgetRefresh(userId: string, language: string): void {
  const todayKey = useTodayKey();
  useEffect(() => {
    const run = () => void refreshWidget(userId).catch(() => undefined);
    run();
    const offWater = onWaterChanged(run);
    const offSettings = onRemindersChanged(run);
    const app = AppState.addEventListener('change', run);
    return () => {
      offWater();
      offSettings();
      app.remove();
    };
  }, [userId, language, todayKey]);
}
