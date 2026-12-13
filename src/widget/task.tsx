import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import i18n from '../i18n';
import { refreshWidget } from './refresh';
import { resyncReminders } from '../reminders/sync';
import { representationFor } from './representation';
import { readSnapshot } from './store';
import { logUrineFromWidget, undoUrineFromWidget } from './urineAction';
import { URINE_LOG, URINE_UNDO, URINE_UNDO_MS, URINE_WIDGET, urineWidget, type UrineNote } from './UrineWidget';
import { fallbackWidget } from './WaterWidget';

const REFRESH_LIMIT_MS = 15_000;

const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The visit the urine widget shows Undo for. An Undo tap clears it, so the later redraw does not bring "Logged" back. */
let undoable: string | null = null;

/**
 * The urine widget: a tap on a colour logs a visit right here, without opening the app, then shows "Logged" with
 * Undo for 5 seconds. The water widget and the plan follow the new visit.
 */
export async function urineTask({ widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  const snap = await readSnapshot().catch(() => null);
  const t = i18n.getFixedT(snap?.k ?? 'en');
  const draw = (note: UrineNote) => renderWidget(urineWidget(!!snap, note, t, snap?.th));
  if (widgetAction !== 'WIDGET_CLICK') return draw({ kind: 'hint' });
  if (clickAction === URINE_LOG) {
    try {
      const r = await logUrineFromWidget(clickActionData?.level);
      if (!r) return draw({ kind: snap ? 'failed' : 'hint' });
      undoable = r.id;
      draw({ kind: 'logged', id: r.id, level: r.level, at: r.at, undo: true });
      // The water widget and the step reminders follow the plan, which the new visit may have moved.
      await Promise.race([Promise.all([refreshWidget(r.userId, new Date(), undefined, { keepUrine: true }).catch(() => undefined), resyncReminders(r.userId).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
      await timeout(Math.max(0, r.at + URINE_UNDO_MS - Date.now()));
      if (undoable === r.id) draw({ kind: 'logged', id: r.id, level: r.level, at: r.at, undo: false });
    } catch {
      draw({ kind: 'failed' });
    }
    return;
  }
  if (clickAction === URINE_UNDO) {
    const ok = await undoUrineFromWidget(clickActionData?.id, clickActionData?.at).catch(() => false);
    if (ok) {
      undoable = null;
      draw({ kind: 'removed' });
      if (snap) await Promise.race([Promise.all([refreshWidget(snap.u, new Date(), undefined, { keepUrine: true }).catch(() => undefined), resyncReminders(snap.u).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
    }
  }
}

// Runs when a widget is added, resized or updated (about every 30 minutes), even if the app is closed.
// The water widget's "Log next sip" button does not run here: it opens the app (link.ts).
// It draws first, from the saved snapshot only, so the widget is never blank; slower work (database) comes after.
async function handler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetInfo.widgetName === URINE_WIDGET) return urineTask(props);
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
