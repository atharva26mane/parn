import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import i18n from '../i18n';
import { getDb } from '../db';
import { logWater } from '../lib/waterActions';
import { contentFor, resyncReminders } from '../reminders/sync';
import { expoApi } from '../reminders/expoApi';
import { logNextSip } from './logNext';
import { refreshWidget } from './refresh';
import { resolveView } from './state';
import { readSnapshot } from './store';
import { ACTION_LOG_NEXT, renderWaterWidget, type WidgetSize } from './WaterWidget';

const SIZE_BY_NAME: Record<string, WidgetSize> = { ParnWaterSmall: 'small', ParnWaterMedium: 'medium', ParnWaterLarge: 'large' };

// Runs when a widget is added, updated (about every 30 minutes) or tapped, even if the app is closed.
async function handler({ widgetInfo, widgetAction, clickAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetAction === 'WIDGET_CLICK' && clickAction === ACTION_LOG_NEXT) {
    const snapshot = await readSnapshot();
    try {
      const db = await getDb();
      const logged = await logNextSip(snapshot, { db, api: expoApi, logWater, resync: (u) => resyncReminders(u), dismiss: async () => undefined, content: contentFor, now: () => new Date() });
      if (logged && snapshot) await refreshWidget(snapshot.u);
    } catch {
      // The tap is lost only if the database cannot open; the widget keeps its last numbers.
    }
  } else if (widgetAction === 'WIDGET_UPDATE') {
    // Periodic tick: rebuild the snapshot when the app has been used before, so the plan moves on without opening the app.
    const snapshot = await readSnapshot();
    if (snapshot) await refreshWidget(snapshot.u).catch(() => undefined);
  }
  const snapshot = await readSnapshot();
  renderWidget(renderWaterWidget(resolveView(snapshot, new Date()), SIZE_BY_NAME[widgetInfo.widgetName] ?? 'small', i18n.getFixedT(snapshot?.k ?? 'en')));
}

registerWidgetTaskHandler(handler);
