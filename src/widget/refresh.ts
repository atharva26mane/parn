import { requestWidgetUpdate } from 'react-native-android-widget';
import i18n from '../i18n';
import { getDb, getSetting, listTodosForToday, logsBetween } from '../db';
import { dayBoundsUtc, dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { buildPlan } from '../plan/engine';
import { buildSnapshot } from './snapshot';
import { clearSnapshot, readSnapshot, writeSnapshot } from './store';
import { safeWidget, WIDGET_NAMES, type WidgetSize } from './WaterWidget';
import { safeTodayWidget, TODAY_WIDGET } from './TodayWidget';
import { resolveView } from './state';

/** Redraws every widget on the home screen from the saved snapshot. Cheap; never opens the database. */
export async function redrawWidgets(): Promise<void> {
  const snapshot = await readSnapshot();
  const now = new Date();
  const t = i18n.getFixedT(snapshot?.k ?? 'en');
  const view = resolveView(snapshot, now);
  await Promise.all((Object.keys(WIDGET_NAMES) as WidgetSize[]).map((size) => requestWidgetUpdate({ widgetName: WIDGET_NAMES[size], renderWidget: () => safeWidget(view, size, t) }).catch(() => undefined)));
  await requestWidgetUpdate({ widgetName: TODAY_WIDGET, renderWidget: () => safeTodayWidget(view, t) }).catch(() => undefined);
}

/** Writes a fresh snapshot for this user, then redraws. Safe to call as often as needed. */
export async function refreshWidget(userId: string, now: Date = new Date()): Promise<void> {
  const db = await getDb();
  const key = dayKey(now);
  const { settings, logs } = await loadPlanInputs(db, userId, key);
  const plan = buildPlan({ now, settings, logs });
  const { start, end } = dayBoundsUtc(key);
  const today = (await logsBetween(db, userId, new Date(start).getTime(), new Date(end).getTime())).map((l) => ({ loggedAt: new Date(l.logged_at), ml: l.amount_ml }));
  const stored = await getSetting(db, `language:${userId}`);
  const lang = stored === 'hi' || stored === 'mr' || stored === 'en' ? stored : i18n.language;
  const todos = (await listTodosForToday(db, userId, key).catch(() => [])).map((r) => ({ title: r.title, done: r.done === 1 }));
  await writeSnapshot(buildSnapshot({ userId, plan, logs: today, lang, now, todos }));
  await redrawWidgets();
}

/** Signed out or session ended: remove the saved data so the widget asks to open the app. */
export async function clearWidget(): Promise<void> {
  await clearSnapshot();
  await redrawWidgets();
}
