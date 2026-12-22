import { useEffect, useRef } from 'react';
import i18n from '../i18n';
import { getDb } from '../db';
import { logWater } from '../lib/waterActions';
import type { LoggedResult } from '../lib/waterActions';
import { contentFor, resyncReminders } from '../reminders/sync';
import { expoApi } from '../reminders/expoApi';
import { handleWidgetLink, isLogNextLink, widgetLinkGo, type LinkOutcome, type WidgetGo } from './link';
import { onWidgetLink, takePendingGo, takePendingLink } from './linkInbox';
import { writeLastTap } from './diagnostics';

/**
 * Logs the widget's "Log next sip" link while the signed-in app is showing, and opens the screen a widget body tap asks
 * for (parn://widget/open/water or /todo) through `onGo`. Links are received by linkInbox, so none is missed.
 */
export function useWidgetLink(userId: string, onOutcome: (outcome: LinkOutcome) => void, onGo?: (go: WidgetGo) => void): void {
  const outcomeRef = useRef(onOutcome);
  const goRef = useRef(onGo);
  useEffect(() => {
    outcomeRef.current = onOutcome;
    goRef.current = onGo;
  }, [onOutcome, onGo]);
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
    const goWaiting = takePendingGo();
    if (goWaiting) goRef.current?.(goWaiting);
    return onWidgetLink((url) => {
      const go = widgetLinkGo(url);
      if (go) {
        takePendingGo();
        goRef.current?.(go);
        return;
      }
      takePendingLink();
      void run(url);
    });
  }, [userId]);
}
