import { requestWidgetUpdate } from 'react-native-android-widget';
import i18n from '../i18n';
import { getDb, getSetting, logsBetween } from '../db';
import { listTodosForToday } from '../db/dailyLogs';
import { getWaterUnits } from '../db/water';
import { getSleepRecord } from '../db/wellbeing';
import { dayBoundsUtc, dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { buildPlan } from '../plan/engine';
import { homeBottleStep } from '../home/model';
import { loadBottle } from '../water/bottleStore';
import { buildSnapshot, type SnapshotBottle } from './snapshot';
import { clearSnapshot, readSnapshot, writeSnapshot } from './store';
import { safeWidget, WIDGET_NAMES, type WidgetSize } from './WaterWidget';
import { resolveView } from './state';
import { URINE_WIDGET, urineWidget } from './UrineWidget';
import { QUICK_WIDGET, SIGNALS_WIDGET, TODAY_WIDGET, quickWidget, signalsWidget, todayWidget } from './MoreWidgets';

/**
 * Redraws every widget on the home screen from the saved snapshot. Cheap; never opens the database.
 * `keepUrine`: leave the urine widget alone (it is showing a visit just logged, with Undo).
 */
export async function redrawWidgets(opts: { keepUrine?: boolean; keepQuick?: boolean; keepSignals?: boolean } = {}): Promise<void> {
  const snapshot = await readSnapshot();
  const now = new Date();
  const t = i18n.getFixedT(snapshot?.k ?? 'en');
  const view = resolveView(snapshot, now);
  const jobs = (Object.keys(WIDGET_NAMES) as WidgetSize[]).map((size) => requestWidgetUpdate({ widgetName: WIDGET_NAMES[size], renderWidget: () => safeWidget(view, size, t) }).catch(() => undefined));
  if (!opts.keepUrine) jobs.push(requestWidgetUpdate({ widgetName: URINE_WIDGET, renderWidget: () => urineWidget(!!snapshot, { kind: 'hint' }, t, snapshot?.th) }).catch(() => undefined));
  if (!opts.keepQuick) jobs.push(requestWidgetUpdate({ widgetName: QUICK_WIDGET, renderWidget: () => quickWidget(snapshot, { kind: 'hint' }, t) }).catch(() => undefined));
  if (!opts.keepSignals) jobs.push(requestWidgetUpdate({ widgetName: SIGNALS_WIDGET, renderWidget: () => signalsWidget(!!snapshot, { kind: 'hint' }, t, snapshot?.th) }).catch(() => undefined));
  jobs.push(requestWidgetUpdate({ widgetName: TODAY_WIDGET, renderWidget: () => todayWidget(snapshot, t) }).catch(() => undefined));
  await Promise.all(jobs);
}

/** Writes a fresh snapshot for this user, then redraws. Safe to call as often as needed. `theme` overrides the saved theme (it may not be saved yet). */
export async function refreshWidget(userId: string, now: Date = new Date(), theme?: string, opts: { keepUrine?: boolean; keepQuick?: boolean; keepSignals?: boolean } = {}): Promise<void> {
  const db = await getDb();
  const key = dayKey(now);
  const { settings, logs, extras } = await loadPlanInputs(db, userId, key);
  const plan = buildPlan({ now, settings, logs, extras });
  const { start, end } = dayBoundsUtc(key);
  const today = (await logsBetween(db, userId, new Date(start).getTime(), new Date(end).getTime())).map((l) => ({ loggedAt: new Date(l.logged_at), ml: l.amount_ml }));
  const stored = await getSetting(db, `language:${userId}`);
  const lang = stored === 'hi' || stored === 'mr' || stored === 'en' ? stored : i18n.language;
  const th = theme ?? (await getSetting(db, `themeName:${userId}`));
  // While a bottle is open the widget's next sip is the bottle's next step.
  const { open, loggedMl } = await loadBottle(db, userId, now.getTime());
  const step = homeBottleStep(open, loggedMl, now);
  const bottle: SnapshotBottle | null = open && step ? { at: step.at, ml: step.ml, start: open.re ? open.re.at : open.start, step: step.mark } : null;
  // The Quick and Today widgets: water sizes, to-do counts and last night's sleep (counts and hours only).
  const [units, todoRows, sleep] = await Promise.all([getWaterUnits(db, userId).catch(() => null), listTodosForToday(db, userId, key).catch(() => []), getSleepRecord(db, userId, key).catch(() => null)]);
  const todos = { done: todoRows.filter((r) => r.done).length, total: todoRows.length };
  await writeSnapshot(buildSnapshot({ userId, plan, logs: today, lang, now, theme: th, bottle, units, todos, sleepHours: sleep && !sleep.skipped ? sleep.hours : null }));
  await redrawWidgets(opts);
}

/** Signed out or session ended: remove the saved data so the widget asks to open the app. */
export async function clearWidget(): Promise<void> {
  await clearSnapshot();
  await redrawWidgets();
}
