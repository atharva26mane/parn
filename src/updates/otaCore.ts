// Over-the-air updates (EAS Update, docs/OTA.md): when to look for one, what "ready" means and the version text
// in Settings > About. Plain logic, no React, so it can be tested with a stand-in for expo-updates.
import type { TFunction } from 'i18next';
import { formatTime } from '../lib/water';

/** Look again at most every 30 minutes (on start and when Parn comes back to the front). */
export const CHECK_GAP_MS = 30 * 60 * 1000;

export type OtaResult = 'ready' | 'none' | 'skipped' | 'error';

/** The parts of expo-updates the checker uses. */
export type OtaApi = {
  checkForUpdateAsync: () => Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>;
  fetchUpdateAsync: () => Promise<{ isNew: boolean; isRollBackToEmbedded?: boolean }>;
};

export type OtaChecker = {
  /** Looks for an update and downloads it. Skips while one is ready, while a look is running, or within the gap. */
  run: () => Promise<OtaResult>;
  isReady: () => boolean;
  isDismissed: () => boolean;
  /** The banner's X: hidden until Parn restarts. */
  dismiss: () => void;
  subscribe: (fn: () => void) => () => void;
};

export function createOtaChecker(api: OtaApi, opts: { now?: () => number; gapMs?: number } = {}): OtaChecker {
  const now = opts.now ?? Date.now;
  const gap = opts.gapMs ?? CHECK_GAP_MS;
  let last = Number.NEGATIVE_INFINITY;
  let inflight: Promise<OtaResult> | null = null;
  let ready = false;
  let dismissed = false;
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());

  async function look(): Promise<OtaResult> {
    try {
      const check = await api.checkForUpdateAsync();
      if (!check.isAvailable && !check.isRollBackToEmbedded) return 'none';
      const fetched = await api.fetchUpdateAsync();
      if (!fetched.isNew && !fetched.isRollBackToEmbedded) return 'none';
      ready = true;
      emit();
      return 'ready';
    } catch {
      // Offline or the server is away: try again after the gap. Never bother the user about it.
      return 'error';
    } finally {
      inflight = null;
    }
  }

  return {
    run() {
      if (ready) return Promise.resolve('ready');
      if (inflight) return inflight;
      const t = now();
      if (t - last < gap) return Promise.resolve('skipped');
      last = t;
      inflight = look();
      return inflight;
    },
    isReady: () => ready,
    isDismissed: () => dismissed,
    dismiss() {
      if (dismissed) return;
      dismissed = true;
      emit();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}

/** Whether Parn should look for updates at all: a release build with updates turned on, on a phone. */
export function otaActive(env: { enabled: boolean; dev: boolean; os: string; jest: boolean }): boolean {
  return env.enabled && !env.dev && env.os !== 'web' && !env.jest;
}

/** "22 Dec 21:40" in the app's language (24-hour clock, like the rest of Parn). */
export function updateWhen(d: Date, lang: string): string {
  const month = d.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { month: 'short' });
  return `${d.getDate()} ${month} ${formatTime(d)}`;
}

/**
 * Settings > About's version value: "1.0.0 · update 22 Dec 21:40" after an update arrived, "1.0.0 · built-in"
 * while the APK's own code runs, and just "1.0.0" when updates are off.
 */
export function versionLabel(version: string, info: { enabled: boolean; isEmbeddedLaunch: boolean; createdAt: Date | null }, t: TFunction, lang: string): string {
  if (!info.enabled) return t('settings.versionValue', { version });
  if (info.isEmbeddedLaunch || !info.createdAt) return t('ota.versionBuiltIn', { version });
  return t('ota.versionUpdate', { version, when: updateWhen(info.createdAt, lang) });
}
