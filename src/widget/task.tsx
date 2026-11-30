import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import i18n from '../i18n';
import { getDb } from '../db';
import { logWater } from '../lib/waterActions';
import { contentFor, resyncReminders } from '../reminders/sync';
import { expoApi } from '../reminders/expoApi';
import { logNextSip } from './logNext';
import { refreshWidget } from './refresh';
import { representationFor } from './representation';
import { readSnapshot } from './store';
import { ACTION_LOG_NEXT, fallbackWidget } from './WaterWidget';

const REFRESH_LIMIT_MS = 15_000;

const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Runs when a widget is added, resized, updated (about every 30 minutes) or tapped, even if the app is closed.
// It draws first, from the saved snapshot only, so the widget is never blank; slower work (database) comes after.
async function handler({ widgetInfo, widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  const draw = async () => {
    try {
      renderWidget(await representationFor(widgetInfo.widgetName));
    } catch {
      const t = i18n.getFixedT('en');
      renderWidget(fallbackWidget(t('widget.stale'), t));
    }
  };
  if (widgetAction === 'WIDGET_CLICK' && clickAction === ACTION_LOG_NEXT) {
    try {
      const snapshot = await readSnapshot();
      const db = await getDb();
      const logged = await logNextSip(snapshot, { db, api: expoApi, logWater, resync: (u) => resyncReminders(u), dismiss: async () => undefined, content: contentFor, now: () => new Date() });
      if (logged && snapshot) await refreshWidget(snapshot.u);
    } catch {
      // The tap is lost only if the database cannot open; the widget keeps its last numbers.
    }
    await draw();
    return;
  }
  await draw();
  if (widgetAction === 'WIDGET_ADDED' || widgetAction === 'WIDGET_UPDATE') {
    // Bring the numbers up to date without opening the app. A slow or failing database never blocks the first draw.
    const snapshot = await readSnapshot().catch(() => null);
    if (snapshot) {
      await Promise.race([refreshWidget(snapshot.u).catch(() => undefined), timeout(REFRESH_LIMIT_MS)]);
      await draw();
    }
  }
}

registerWidgetTaskHandler(handler);
