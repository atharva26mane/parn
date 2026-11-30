import { useEffect, useRef } from 'react';
import i18n from '../i18n';
import { getDb } from '../db';
import { logWater } from '../lib/waterActions';
import type { LoggedResult } from '../lib/waterActions';
import { contentFor, resyncReminders } from '../reminders/sync';
import { expoApi } from '../reminders/expoApi';
import { handleWidgetLink, isLogNextLink, type LinkOutcome } from './link';
import { onWidgetLink, takePendingLink } from './linkInbox';
import { writeLastTap } from './diagnostics';

/** Logs the widget's "Log next sip" link while the signed-in app is showing. Links are received by linkInbox, so none is missed. */
export function useWidgetLink(userId: string, onOutcome: (outcome: LinkOutcome) => void): void {
  const outcomeRef = useRef(onOutcome);
  useEffect(() => {
    outcomeRef.current = onOutcome;
  }, [onOutcome]);
  useEffect(() => {
    const run = async (url: string) => {
      if (!isLogNextLink(url)) return;
      let outcome: LinkOutcome;
      try {
        const db = await getDb();
        outcome = await handleWidgetLink(url, userId, i18n.language, { db, api: expoApi, logWater: logWater as (u: string, ml: number) => Promise<LoggedResult>, resync: (u) => resyncReminders(u), dismiss: async () => undefined, content: contentFor, now: () => new Date() });
      } catch {
        await writeLastTap({ at: Date.now(), result: 'failed', reason: 'save_failed' });
        outcome = { kind: 'notice', reason: 'save_failed' };
      }
      outcomeRef.current(outcome);
    };
    const waiting = takePendingLink();
    if (waiting) void run(waiting);
    return onWidgetLink((url) => {
      takePendingLink();
      void run(url);
    });
  }, [userId]);
}
