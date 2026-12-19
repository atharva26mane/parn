// Writes what saveOp planned, and takes it back again for the 5-second undo.
import { addActivity, addEntry, addFood, addNote, addReminder, addSupplement, addTodo, deleteEntry, getDb, type DailyLogTable } from '../db';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { logWater, removeWater } from '../lib/waterActions';
import { emitRemindersChanged } from '../reminders/events';
import { addFeel, removeWellbeing, saveSleepRecord } from '../db/wellbeing';
import type { SaveOp } from './cardSave';
import type { Db } from '../db/types';
import { addMemory, deleteMemory } from '../db/aiMemory';
import { flushTodos, listPlans, savePlans, todoCollector } from '../db/plans';
import { planAdd } from '../dln/plans/plans';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { buildPlan } from '../plan/engine';
import { finishBottle, loadBottle, planRate, restToLog, saveOpen, startBottleNow, undoBottle } from '../water/bottleStore';

/** `undo`: how to take back a step that is not one row (the bottle). */
export type Saved = { table: DailyLogTable | 'water_logs' | 'sleep_logs' | 'feel_logs' | 'step'; id: string; undo?: () => Promise<void> };

export async function saveOps(userId: string, ops: SaveOp[], now: Date = new Date()): Promise<Saved[]> {
  const db = await getDb();
  const out: Saved[] = [];
  for (const op of ops) {
    const loggedAt = 'at' in op && op.at ? op.at : undefined;
    if (op.table === 'water') {
      const r = await logWater(userId, op.ml, loggedAt);
      out.push({ table: 'water_logs', id: r.log.id });
    } else if (op.table === 'food') out.push({ table: 'food_logs', id: (await addFood(db, userId, { meal: op.meal, text: op.text, loggedAt }, now)).id });
    else if (op.table === 'supplement') out.push({ table: 'supplement_logs', id: (await addSupplement(db, userId, { name: op.name, dose: op.dose, loggedAt }, now)).id });
    else if (op.table === 'activity') out.push({ table: 'activity_logs', id: (await addActivity(db, userId, { kind: op.kind, minutes: op.minutes, loggedAt }, now)).id });
    else if (op.table === 'sleep') out.push({ table: 'sleep_logs', id: (await saveSleepRecord(db, userId, op, now)).id });
    else if (op.table === 'feel') out.push({ table: 'feel_logs', id: (await addFeel(db, userId, op.answers, op.at, now)).id });
    else if (op.table === 'note') out.push({ table: 'notes', id: (await addNote(db, userId, { text: op.text, loggedAt }, now)).id });
    else if (op.table === 'entry') out.push({ table: 'entries', id: (await addEntry(db, userId, { cat: op.cat, text: op.text, at: loggedAt }, now)).id });
    else if (op.table === 'bottle') {
      const b = await bottleStep(db, userId, op, now);
      if (b) out.push(b);
    } else if (op.table === 'memory') {
      const ids = await addMemory(db, userId, op.notes, now);
      if (ids.length) out.push({ table: 'step', id: `memory:${ids.join(',')}`, undo: async () => { for (const id of ids) await deleteMemory(db, userId, id); } });
    } else if (op.table === 'plan') {
      // Daily Log Next's planAdd: a new plan, or the one it replaces; steps due today or tomorrow become to-dos.
      const before = await listPlans(db, userId);
      const todo = todoCollector(now);
      const r = planAdd(before, op.plan, { now, todoAdd: todo.add });
      if (r) {
        await flushTodos(db, userId, todo.pending, now);
        await savePlans(db, userId, r.plans, now);
        const made = todo.pending.map((p) => p.id);
        out.push({ table: 'step', id: `plan:${r.plan.id}`, undo: async () => {
          await savePlans(db, userId, before);
          for (const id of made) await deleteEntry(db, userId, 'todos', id);
        } });
      }
    } else if (op.table === 'todo') out.push({ table: 'todos', id: (await addTodo(db, userId, { title: op.title, due: op.due }, now)).id });
    else out.push({ table: 'reminders', id: (await addReminder(db, userId, { title: op.title, time: op.time, repeat: op.repeat, link: op.link ?? null }, now)).id });
  }
  announce(out);
  return out;
}

export async function undoSaved(userId: string, saved: Saved[]): Promise<void> {
  const db = await getDb();
  for (const s of [...saved].reverse()) {
    if (s.undo) await s.undo();
    else if (s.table === 'water_logs') await removeWater(userId, s.id);
    else if (s.table === 'sleep_logs' || s.table === 'feel_logs') await removeWellbeing(db, userId, s.table, s.id);
    else if (s.table !== 'step') await deleteEntry(db, userId, s.table, s.id);
  }
  announce(saved);
}

/**
 * The bottle from the chat. Start: opens a bottle of the saved size at the plan's pace. Finish: logs only what is
 * still missing from the open bottle (Daily Log Next PR 40: never twice), spread from its start to now.
 */
async function bottleStep(db: Db, userId: string, op: Extract<SaveOp, { table: 'bottle' }>, now: Date): Promise<Saved | null> {
  const b = await loadBottle(db, userId, now.getTime());
  if (op.act === 'start') {
    if (b.open || !op.size) return null;
    const key = dayKey(now);
    const { settings, logs, extras } = await loadPlanInputs(db, userId, key);
    const plan = buildPlan({ now, settings, logs, extras });
    const open = await startBottleNow(db, userId, op.size, now.getTime(), planRate(plan.goalMl, plan.consumedMl, plan.cutoffAt, now.getTime()));
    emitWaterChanged();
    emitRemindersChanged();
    return { table: 'step', id: `start:${open.start}`, undo: async () => { const cur = await loadBottle(db, userId, open.start); if (cur.open?.start === open.start) await saveOpen(db, userId, null); emitWaterChanged(); emitRemindersChanged(); } };
  }
  const open = b.open;
  const start = open ? open.start : now.getTime() - 90 * 60_000;
  const rest = await restToLog(db, userId, open, op.ml, now.getTime());
  const last = await finishBottle(db, userId, { ml: rest, startMs: start, endMs: now.getTime(), day: dayKey(now), now });
  emitWaterChanged();
  emitRemindersChanged();
  return { table: 'step', id: `finish:${start}`, undo: async () => { if (last) await undoBottle(db, userId, last); if (open) await saveOpen(db, userId, open); emitWaterChanged(); emitRemindersChanged(); } };
}

function announce(saved: Saved[]) {
  if (saved.some((s) => s.table !== 'water_logs')) emitDayChanged();
  // Sleep and How I feel change the water plan, so the plan views refresh too.
  if (saved.some((s) => s.table === 'sleep_logs' || s.table === 'feel_logs')) emitWaterChanged();
  if (saved.some((s) => s.table === 'reminders')) emitRemindersChanged();
}
