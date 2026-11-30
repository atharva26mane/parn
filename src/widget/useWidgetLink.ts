import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import i18n from '../i18n';
import { getDb } from '../db';
import { logWater } from '../lib/waterActions';
import type { LoggedResult } from '../lib/waterActions';
import { contentFor, resyncReminders } from '../reminders/sync';
import { expoApi } from '../reminders/expoApi';
import { handleWidgetLink, isWidgetLink, type LinkOutcome } from './link';

/** Handles the widget's "Log next sip" link while the signed-in app is showing (cold start or already open). */
export function useWidgetLink(userId: string, onOutcome: (outcome: LinkOutcome) => void): void {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    const run = async (url: string | null) => {
      if (!isWidgetLink(url)) return;
      let outcome: LinkOutcome;
      try {
        const db = await getDb();
        outcome = await handleWidgetLink(url, userId, i18n.language, { db, api: expoApi, logWater: logWater as (u: string, ml: number) => Promise<LoggedResult>, resync: (u) => resyncReminders(u), dismiss: async () => undefined, content: contentFor, now: () => new Date() });
      } catch {
        outcome = { kind: 'notice', reason: 'save_failed' };
      }
      if (active) onOutcome(outcome);
    };
    // A tap while the app is closed arrives as the initial link; each distinct link is handled once.
    void Linking.getInitialURL().then((url) => {
      if (url && !seen.current.has(url)) {
        seen.current.add(url);
        void run(url);
      }
    });
    const sub = Linking.addEventListener('url', ({ url }) => void run(url));
    return () => {
      active = false;
      sub.remove();
    };
  }, [userId, onOutcome]);
}
