import { registerWidgetTaskHandler, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import i18n from '../i18n';
import { refreshWidget } from './refresh';
import { resyncReminders } from '../reminders/sync';
import { representationFor } from './representation';
import { readSnapshot } from './store';
import { logUrineFromWidget, undoUrineFromWidget } from './urineAction';
import { URINE_LOG, URINE_UNDO, URINE_UNDO_MS, URINE_WIDGET, urineWidget, type UrineNote } from './UrineWidget';
import { fallbackWidget, safeWidget, type Representation, type WidgetSize } from './WaterWidget';
import { NEXT_SIP_WIDGET, nextSipWidget } from './NextSipWidget';
import { TIMELINE_WIDGET, timelineWidget } from './TimelineWidget';
import { logSipFromWidget, undoSipFromWidget } from './sipAction';
import { SIP_LOG, SIP_UNDO, SIP_UNDO_MS, type SipNote } from './sipNote';
import { setSipNote, sipNoteFor } from './sipNotes';
import { resolveView } from './state';
import { syncWidgetTick } from './tick';
import type { WidgetSnapshot } from './snapshot';
import { QUICK_LOG, QUICK_UNDO, QUICK_WIDGET, SIGNAL_LOG, SIGNAL_UNDO, SIGNALS_WIDGET, WIDGET_UNDO_MS, quickWidget, signalsWidget, type QuickNote, type SignalNote } from './MoreWidgets';
import { logQuickFromWidget, logSignalFromWidget, undoQuickFromWidget, undoSignalFromWidget } from './moreActions';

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

/** Quick water: a tap on an amount logs it right here, then shows "Logged" with Undo for 5 seconds. */
let quickUndoable: string | null = null;
export async function quickTask({ widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  const snap = await readSnapshot().catch(() => null);
  const t = i18n.getFixedT(snap?.k ?? 'en');
  const draw = (note: QuickNote) => renderWidget(quickWidget(snap, note, t));
  if (widgetAction !== 'WIDGET_CLICK') return draw({ kind: 'hint' });
  if (clickAction === QUICK_LOG) {
    try {
      const r = await logQuickFromWidget(clickActionData?.ml);
      if (!r) return draw({ kind: snap ? 'failed' : 'hint' });
      quickUndoable = r.id;
      draw({ kind: 'logged', id: r.id, ml: r.ml, at: r.at, undo: true });
      await Promise.race([Promise.all([refreshWidget(r.userId, new Date(), undefined, { keepQuick: true }).catch(() => undefined), resyncReminders(r.userId).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
      await timeout(Math.max(0, r.at + WIDGET_UNDO_MS - Date.now()));
      if (quickUndoable === r.id) draw({ kind: 'logged', id: r.id, ml: r.ml, at: r.at, undo: false });
    } catch {
      draw({ kind: 'failed' });
    }
    return;
  }
  if (clickAction === QUICK_UNDO) {
    const ok = await undoQuickFromWidget(clickActionData?.id, clickActionData?.at).catch(() => false);
    if (ok) {
      quickUndoable = null;
      draw({ kind: 'removed' });
      if (snap) await Promise.race([Promise.all([refreshWidget(snap.u, new Date(), undefined, { keepQuick: true }).catch(() => undefined), resyncReminders(snap.u).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
    }
  }
}

/** Body signals: a tap logs urine colour, lips or sweat right here; the plan and reminders follow it. Undo for 5 seconds. */
let signalUndoable: string | null = null;
export async function signalsTask({ widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  const snap = await readSnapshot().catch(() => null);
  const t = i18n.getFixedT(snap?.k ?? 'en');
  const draw = (note: SignalNote) => renderWidget(signalsWidget(!!snap, note, t, snap?.th));
  if (widgetAction !== 'WIDGET_CLICK') return draw({ kind: 'hint' });
  if (clickAction === SIGNAL_LOG) {
    try {
      const r = await logSignalFromWidget(clickActionData?.signal, clickActionData?.level);
      if (!r) return draw({ kind: snap ? 'failed' : 'hint' });
      signalUndoable = r.id;
      draw({ kind: 'logged', id: r.id, signal: r.signal, level: r.level, at: r.at, undo: true });
      await Promise.race([Promise.all([refreshWidget(r.userId, new Date(), undefined, { keepSignals: true }).catch(() => undefined), resyncReminders(r.userId).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
      await timeout(Math.max(0, r.at + WIDGET_UNDO_MS - Date.now()));
      if (signalUndoable === r.id) draw({ kind: 'logged', id: r.id, signal: r.signal, level: r.level, at: r.at, undo: false });
    } catch {
      draw({ kind: 'failed' });
    }
    return;
  }
  if (clickAction === SIGNAL_UNDO) {
    const ok = await undoSignalFromWidget(clickActionData?.id, clickActionData?.at).catch(() => false);
    if (ok) {
      signalUndoable = null;
      draw({ kind: 'removed' });
      if (snap) await Promise.race([Promise.all([refreshWidget(snap.u, new Date(), undefined, { keepSignals: true }).catch(() => undefined), resyncReminders(snap.u).catch(() => undefined)]), timeout(REFRESH_LIMIT_MS)]);
    }
  }
}

type SipRender = (snap: WidgetSnapshot | null, note: SipNote, t: ReturnType<typeof i18n.getFixedT>, info: WidgetTaskHandlerProps['widgetInfo']) => Representation;

const WATER_SIZE: Record<string, WidgetSize> = { ParnWaterSmall: 'small', ParnWaterMedium: 'medium', ParnWaterLarge: 'large' };

/** The widgets with a "Drank X ml" button, and how each one draws. */
const SIP_WIDGETS: Record<string, SipRender> = {
  [NEXT_SIP_WIDGET]: (snap, note, t) => nextSipWidget(snap, note, t),
  [TIMELINE_WIDGET]: (snap, note, t, info) => timelineWidget(snap, note, t, info.width, new Date(), info.height),
  ...Object.fromEntries(Object.entries(WATER_SIZE).map(([name, size]) => [name, ((snap, note, t) => safeWidget(resolveView(snap, new Date()), size, t, note)) as SipRender])),
};

/**
 * Next sip, Timeline and the water widgets. "Drank X ml" logs the next sip right here without opening the app (the
 * notification Done button's code), +100 and +250 on the Timeline log like Quick water; each shows "Logged" with Undo
 * for 5 seconds. Every other moment draws from the saved snapshot first, then brings the numbers up to date.
 */
export async function sipTask(props: WidgetTaskHandlerProps, render: SipRender): Promise<void> {
  const { widgetInfo, widgetAction, clickAction, clickActionData, renderWidget } = props;
  const id = widgetInfo.widgetId;
  const draw = async (note?: SipNote) => {
    if (note) setSipNote(id, note);
    const snap = await readSnapshot().catch(() => null);
    const t = i18n.getFixedT(snap?.k ?? 'en');
    try {
      renderWidget(render(snap, sipNoteFor(id), t, widgetInfo));
    } catch {
      renderWidget(fallbackWidget(t('widget.stale'), t));
    }
  };
  const settle = (userId: string, resync: boolean) =>
    Promise.race([Promise.all([refreshWidget(userId).catch(() => undefined), resync ? resyncReminders(userId).catch(() => undefined) : undefined]), timeout(REFRESH_LIMIT_MS)]);
  const logged = async (userId: string, note: Extract<SipNote, { kind: 'logged' }>, resync: boolean) => {
    await draw(note);
    await settle(userId, resync);
    // After the 5 seconds, the same line without Undo (unless Undo or another tap came first).
    await timeout(Math.max(0, note.at + SIP_UNDO_MS - Date.now()));
    await draw();
  };
  if (widgetAction !== 'WIDGET_CLICK') {
    await draw();
    if (widgetAction === 'WIDGET_ADDED' || widgetAction === 'WIDGET_UPDATE') {
      const snap = await readSnapshot().catch(() => null);
      if (snap) {
        await settle(snap.u, false);
        await draw();
      }
    }
    return;
  }
  try {
    if (clickAction === SIP_LOG) {
      const r = await logSipFromWidget(clickActionData);
      if (r.kind === 'logged') return await logged(r.logged.userId, { kind: 'logged', id: r.logged.id, ml: r.logged.ml, at: r.logged.at, key: r.logged.key, undo: true }, false);
      await draw({ kind: 'notice', reason: r.reason });
      const snap = await readSnapshot().catch(() => null);
      if (snap) {
        await settle(snap.u, false);
        await draw();
      }
      return;
    }
    if (clickAction === QUICK_LOG) {
      const r = await logQuickFromWidget(clickActionData?.ml);
      if (!r) return await draw({ kind: 'failed' });
      return await logged(r.userId, { kind: 'logged', id: r.id, ml: r.ml, at: r.at, key: '', undo: true }, true);
    }
    if (clickAction === SIP_UNDO || clickAction === QUICK_UNDO) {
      const ok = clickAction === SIP_UNDO ? await undoSipFromWidget(clickActionData?.id, clickActionData?.at, clickActionData?.key) : await undoQuickFromWidget(clickActionData?.id, clickActionData?.at);
      if (!ok) return await draw();
      await draw({ kind: 'removed' });
      const snap = await readSnapshot().catch(() => null);
      if (snap) await settle(snap.u, clickAction === QUICK_UNDO);
      return;
    }
    await draw();
  } catch {
    await draw({ kind: 'failed' });
  }
}

// Runs when a widget is added, resized or updated (about every 30 minutes, or about every 15 with the tick), even if
// the app is closed. Every button logs right here; only a tap on a widget's body opens the app (link.ts).
// It draws first, from the saved snapshot only, so the widget is never blank; slower work (database) comes after.
async function handler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  if (widgetAction === 'WIDGET_DELETED') return syncWidgetTick();
  if (widgetAction === 'WIDGET_ADDED') await syncWidgetTick();
  const sip = SIP_WIDGETS[widgetInfo.widgetName];
  if (sip) return sipTask(props, sip);
  if (widgetInfo.widgetName === URINE_WIDGET) return urineTask(props);
  if (widgetInfo.widgetName === QUICK_WIDGET) return quickTask(props);
  if (widgetInfo.widgetName === SIGNALS_WIDGET) return signalsTask(props);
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
