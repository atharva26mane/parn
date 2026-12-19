// Reads what the chat needs from the phone's tables. Ui values come from the screen (Preferences).
import { getDailyGoal, getProfile, getWaterUnits, listActivityForDay, listFoodForDay, listLogsForDay, listNotesForDay, listPlanTodos, listReminders, listSupplementsForDay } from '../db';
import type { Db } from '../db/types';
import { getSleepRecord, listFeelForDay } from '../db/wellbeing';
import { shiftKey } from '../lib/water';
import type { UiSettingKey } from '../logic/ai/actions';
import { waterUnits } from '../logic/waterParse';
import { loadBottle } from '../water/bottleStore';
import { listMemory } from '../db/aiMemory';
import { listPlans, planTodos } from '../db/plans';
import { planCtx } from '../dln/plans/plans';
import { buildChatState, type ChatState, type DayRows } from './state';

async function rowsFor(db: Db, userId: string, day: string): Promise<DayRows> {
  const [water, food, meds, activity, notes, sleep, feel] = await Promise.all([
    listLogsForDay(db, userId, day),
    listFoodForDay(db, userId, day),
    listSupplementsForDay(db, userId, day),
    listActivityForDay(db, userId, day),
    listNotesForDay(db, userId, day),
    getSleepRecord(db, userId, day),
    listFeelForDay(db, userId, day),
  ]);
  return { water, food, meds, activity, notes, sleep, feel };
}

export async function loadChatState(db: Db, userId: string, today: string, ui: Record<UiSettingKey, string>, now: Date = new Date()): Promise<ChatState> {
  const yesterday = shiftKey(today, -1);
  const [todayRows, yesterdayRows, todos, reminders, profile, goalMl, units, bottle, memory, plans, planTodoRows] = await Promise.all([
    rowsFor(db, userId, today),
    rowsFor(db, userId, yesterday),
    listPlanTodos(db, userId, today),
    listReminders(db, userId),
    getProfile(db, userId),
    getDailyGoal(db, userId),
    getWaterUnits(db, userId),
    loadBottle(db, userId, now.getTime()),
    listMemory(db, userId).catch(() => []),
    listPlans(db, userId).catch(() => []),
    planTodos(db, userId).catch(() => []),
  ]);
  return buildChatState({
    today, yesterday, todayRows, yesterdayRows, todos, reminders,
    wake: profile?.wake_time ?? null,
    bed: profile?.sleep_time ?? null,
    goalMl,
    units: waterUnits({ ...units, bottle: bottle.size }),
    bottleOpen: !!bottle.open,
    name: profile?.name ?? '',
    ui,
    memory: memory.map((m) => m.text),
    plans: planCtx(plans, planTodoRows),
  });
}
