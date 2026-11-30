import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import i18n from '../i18n';
import { refreshWidget } from './refresh';
import { representationFor } from './representation';
import { readSnapshot } from './store';
import { fallbackWidget } from './WaterWidget';

const REFRESH_LIMIT_MS = 15_000;

const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Runs when a widget is added, resized or updated (about every 30 minutes), even if the app is closed.
// The "Log next sip" button does not run here: it opens the app (link.ts).
// It draws first, from the saved snapshot only, so the widget is never blank; slower work (database) comes after.
async function handler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  const draw = async () => {
    try {
      renderWidget(await representationFor(widgetInfo.widgetName));
    } catch {
      const t = i18n.getFixedT('en');
      renderWidget(fallbackWidget(t('widget.stale'), t));
    }
  };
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
