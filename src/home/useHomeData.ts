// Everything Home shows, read from the phone's database. Reloads when Home comes back into view,
// when the day changes, when anything is logged, and every 30 seconds for the clock.
import { routineAndContext } from '../checkin/deckData';
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  dayTotalsBetween, getCheckIn, getDailyGoal, getDb, getProfile, getWaterUnits, listActivityForDay, listFoodForDay, listLogsForDay,
  listBodySignalsForDay, listNotesForDay, listReminders, listSupplementsForDay, listTodosForToday,
  type ActivityLog, type BodySignal, type CustomReminder, type FoodLog, type Note, type SupplementLog, type TodoRow, type WaterLog,
} from '../db';
import { todayKey } from '../checkin/logic';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, type WaterUnits } from '../lib/water';
import { loadPlan } from '../lib/planData';
import { reportSyncError } from '../lib/syncReport';
import { onWaterChanged } from '../lib/waterEvents';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { weekKeys } from '../logic/history';
import type { Routine, SlotState } from '../logic/checkinSlots';
import type { Plan } from '../plan';
import type { ReasonCode } from '../plan/reason';
import { getSlots, lineOfDay } from './prefs';
import { getSleepRecord, listFeelForDay, type FeelRow, type SleepRecord } from '../db/wellbeing';
import { loadMealCtx } from '../reminders/mealCtx';
import { mealToday } from '../reminders/custom';
import { firesOn, reminderOn } from '../reminders/sheet';
import type { MealReason } from '../reminders/mealLink';
import { loadBottle, type BottleData } from '../water/bottleStore';
import { welcomeOpen } from '../welcome/rules';
import { ensureDailyTodos } from './todoStore';
import { loadDiary } from '../db/diary';
import { sleepHours } from '../dln/insights/trends';

export type HomeData = {
  ready: boolean;
  total: number;
  goal: number;
  units: WaterUnits;
  water: WaterLog[];
  food: FoodLog[];
  meds: SupplementLog[];
  activity: ActivityLog[];
  notes: Note[];
  todos: TodoRow[];
  reminders: (CustomReminder & { why?: MealReason | null })[];
  week: Record<string, number>;
  plan: Plan | null;
  reason: ReasonCode;
  status: SyncStatus;
  routine: { wake: string | null; bed: string | null };
  /** what Home's check-in card needs: the full routine, whether check-ins are on, and what was answered or eaten */
  checkin: CheckinBase | null;
  slots: SlotState;
  line: number;
  sleep: SleepRecord | null;
  /** Today's morning welcome is not answered or skipped yet (Home's "Log last night's sleep" card after 12:00). */
  welcomeOpen: boolean;
  feel: FeelRow[];
  /** Urine visits logged today (the quick colour log and the widget). */
  urine: BodySignal[];
  bottle: BottleData;
  /** Hours slept from today's sleep lines ("slept 11pm, woke 6:30"), the Today strip's fallback (DLN sleepHours); null when none. */
  lineSleep: number | null;
};

export type CheckinBase = { routine: Routine; slots: SlotState; enabled: boolean; welcomeAnswered: boolean; eaten: Record<'breakfast' | 'lunch' | 'dinner', boolean> };

const EMPTY: HomeData = {
  ready: false, total: 0, goal: DEFAULT_GOAL_ML, units: { ...DEFAULT_UNITS }, water: [], food: [], meds: [], activity: [], notes: [],
  todos: [], reminders: [], week: {}, plan: null, reason: 'onSchedule', status: { pending: 0, lastSyncAt: null },
  routine: { wake: null, bed: null }, checkin: null, slots: { done: {} }, line: 0, sleep: null, welcomeOpen: false, feel: [], urine: [],
  bottle: { size: 0, open: null, last: null, loggedMl: 0 }, lineSleep: null,
};

export function useHomeData(userId: string, today: string, lineCount: number): { data: HomeData; now: Date; reload: () => Promise<void> } {
  const [data, setData] = useState<HomeData>(EMPTY);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    // Every-day to-dos get today's copy before the list is read (the To-do sheet's "Every day"); a new copy with a time
    // gets its alert through the usual day-changed resync.
    if (await ensureDailyTodos(db, userId, today, current).catch(() => false)) emitDayChanged();
    const keys = weekKeys(today);
    const [week, goal, units, water, food, meds, activity, notes, todos, reminders, status, bundle, profile, slots, line, sleep, feel, bottle, signals, welcome, diary] = await Promise.all([
      dayTotalsBetween(db, userId, keys[0], keys[6]),
      getDailyGoal(db, userId),
      getWaterUnits(db, userId),
      listLogsForDay(db, userId, today),
      listFoodForDay(db, userId, today),
      listSupplementsForDay(db, userId, today),
      listActivityForDay(db, userId, today),
      listNotesForDay(db, userId, today),
      listTodosForToday(db, userId, today),
      listReminders(db, userId),
      getSyncStatus(db, userId),
      loadPlan(db, userId, current, today),
      getProfile(db, userId),
      getSlots(db, userId, today),
      lineCount > 0 ? lineOfDay(db, userId, today, lineCount) : Promise.resolve(0),
      getSleepRecord(db, userId, today),
      listFeelForDay(db, userId, today),
      loadBottle(db, userId, current.getTime()),
      listBodySignalsForDay(db, userId, today),
      getCheckIn(db, userId, todayKey(current)),
      loadDiary(db, userId, today, today).catch(() => ({})),
    ]);
    const slept = sleepHours(diary, today);
    const base = await routineAndContext(userId, current);
    const checkin: CheckinBase = { routine: base.routine, slots: base.slots, enabled: base.enabled, welcomeAnswered: base.ctx.welcomeAnswered, eaten: { breakfast: base.ctx.eaten('breakfast'), lunch: base.ctx.eaten('lunch'), dinner: base.ctx.eaten('dinner') } };
    // Meal-linked reminders follow today's logged meals. Switched-off reminders, and ones whose days skip today, are left out.
    const meal = (await loadMealCtx(db, userId, current)).ctx;
    const withWhy = reminders.filter((r) => r.repeat === 'once' ? reminderOn(r) : firesOn(r, current)).map((r) => ({ ...r, why: mealToday(r, meal, current) }));
    setData({
      ready: true, total: water.reduce((s, l) => s + l.amount_ml, 0), goal, units, water: [...water].reverse(), food, meds, activity, notes, todos, reminders: withWhy,
      week: { ...week, [today]: water.reduce((s, l) => s + l.amount_ml, 0) }, plan: bundle.plan, reason: bundle.reason, status,
      routine: { wake: profile?.wake_time ?? null, bed: profile?.sleep_time ?? null }, checkin, slots, line, sleep, welcomeOpen: welcomeOpen(welcome, sleep), feel, bottle,
      urine: signals.filter((x) => x.signal === 'urine'),
      lineSleep: Number.isFinite(slept) && slept > 0 ? slept : null,
    });
    setNow(current);
  }, [userId, today, lineCount]);

  const sync = useCallback(async () => {
    const db = await getDb();
    const result = await syncNow(db, supabaseRemote, userId);
    if (!result.ok) reportSyncError(result.error);
    await reload();
  }, [reload, userId]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  useEffect(() => onWaterChanged(() => void sync()), [sync]);
  useEffect(() => onDayChanged(() => void sync()), [sync]);
  useEffect(() => { void Promise.resolve().then(sync); }, [sync]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  return { data, now, reload };
}
