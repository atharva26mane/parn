import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { notificationsAllowed } from './sync';

export const ANDROID_PACKAGE = 'com.daily.parn';

/** Whether Android lets Parn show notifications. Re-checked when the app comes back (for example from Android settings). */
export function useNotificationPermission(): { allowed: boolean | null; openSettings: () => void } {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => void notificationsAllowed().then(setAllowed).catch(() => setAllowed(null));
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, []);
  // Opens the notification settings for Parn. Never asks for the permission again.
  const openSettings = useCallback(() => {
    void Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [{ key: 'android.provider.extra.APP_PACKAGE', value: ANDROID_PACKAGE }]).catch(() => Linking.openSettings());
  }, []);
  return { allowed, openSettings };
}
