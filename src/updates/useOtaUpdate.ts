// Looks for an over-the-air update on start and when Parn comes back to the front (at most every 30 minutes),
// downloads it, and tells Home to offer a Restart. Never restarts by itself. Does nothing on web, in tests,
// in development and while updates are off (EAS_PROJECT_ID empty in app.config.ts).
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Updates from 'expo-updates';
import { createOtaChecker, otaActive, versionLabel, type OtaChecker } from './otaCore';

let shared: OtaChecker | null = null;
/** One checker for the whole app, so the 30-minute gap and the X hold across screens. */
function checker(): OtaChecker {
  if (!shared) shared = createOtaChecker(Updates);
  return shared;
}

export function isOtaActive(): boolean {
  return otaActive({ enabled: !!Updates.isEnabled, dev: __DEV__, os: Platform.OS, jest: typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID });
}

const never = () => () => undefined;
const no = () => false;

export function useOtaUpdate(): { show: boolean; restart: () => void; dismiss: () => void } {
  const active = isOtaActive();
  const c = active ? checker() : null;
  const ready = useSyncExternalStore(c ? c.subscribe : never, c ? c.isReady : no, no);
  const dismissed = useSyncExternalStore(c ? c.subscribe : never, c ? c.isDismissed : no, no);

  useEffect(() => {
    if (!c) return;
    void c.run();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void c.run();
    });
    return () => sub.remove();
  }, [c]);

  const restart = useCallback(() => {
    // Only on the user's tap. If it cannot reload now, the update still starts next time Parn opens.
    Updates.reloadAsync().catch(() => undefined);
  }, []);
  const dismiss = useCallback(() => c?.dismiss(), [c]);

  return { show: !!c && ready && !dismissed, restart, dismiss };
}

/** Settings > About's version value, with when the running update was made (see versionLabel). */
export function useVersionLabel(version: string): string {
  const { t, i18n } = useTranslation();
  const active = isOtaActive();
  return versionLabel(version, { enabled: active, isEmbeddedLaunch: active ? Updates.isEmbeddedLaunch : true, createdAt: active ? Updates.createdAt : null }, t, i18n.language);
}
