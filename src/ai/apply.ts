// Applies a change the user tapped Apply on, and returns how to take it back (the 5-second undo).
// parnCheck first refuses what Parn cannot do yet, so no card is shown for it.
import { deleteEntry, deleteLog, editEntry, editLog, editReminder, editTodo, getProfile, moveEntry, restoreEntry, restoreLog, saveProfile, saveWaterUnits, type Db, type Meal } from '../db';
import type { WaterUnits as SavedUnits } from '../lib/water';
import { removeWellbeing, restoreWellbeing } from '../db/wellbeing';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import type { Planned, UiSettingKey } from '../logic/ai/actions';
import { extractWaterMl } from '../logic/waterParse';
import { emitRemindersChanged } from '../reminders/events';
import { saveBottleSize } from '../water/bottleStore';
import { atOf, type ChatLog, type ChatState } from './state';

export type UiSetters = { setUi: (key: UiSettingKey, value: string) => void };
export type Undo = () => Promise<void>;

const TABLE_OF = { food_logs: 'food_logs', supplement_logs: 'supplement_logs', activity_logs: 'activity_logs', notes: 'notes' } as const;

async function editLogRow(db: Db, userId: string, log: ChatLog, to: { text: string; time: string }, from: { text: string; time: string }): Promise<Undo> {
  const textChanged = to.text !== from.text;
  const timeChanged = to.time !== from.time;
  const run = async (v: { text: string; time: string }) => {
    if (log.table === 'water_logs') {
      await editLog(db, userId, log.id, { amountMl: extractWaterMl(v.text), loggedAt: atOf(log.day, v.time) });
      emitWaterChanged();
      return;
    }
    if (log.table === 'sleep_logs' || log.table === 'feel_logs') return;
    if (textChanged && log.table === 'food_logs') {
      const meal = log.text.split(':')[0] as Meal;
      const words = v.text.startsWith(`${meal}: `) ? v.text.slice(meal.length + 2) : v.text;
      await editEntry(db, userId, log.id, { table: 'food_logs', meal, text: words });
    } else if (textChanged && log.table === 'notes') await editEntry(db, userId, log.id, { table: 'notes', text: v.text });
    if (timeChanged) await moveEntry(db, userId, TABLE_OF[log.table], log.id, atOf(log.day, v.time));
    emitDayChanged();
  };
  await run(to);
  return () => run(from);
}

async function setDeleted(db: Db, userId: string, log: ChatLog, deleted: boolean): Promise<void> {
  if (log.table === 'water_logs') {
    await (deleted ? deleteLog : restoreLog)(db, userId, log.id);
    emitWaterChanged();
  } else if (log.table === 'sleep_logs' || log.table === 'feel_logs') {
    await (deleted ? removeWellbeing : restoreWellbeing)(db, userId, log.table, log.id);
    emitWaterChanged();
    emitDayChanged();
  } else {
    await (deleted ? deleteEntry : restoreEntry)(db, userId, log.table, log.id);
    emitDayChanged();
  }
}

const TEXT_SIZE: Record<string, string> = { normal: 'normal', large: 'large', xlarge: 'extraLarge' };

/** Applies one planned change. Throws if the row is gone or the value is refused by the table. */
export async function applyChange(db: Db, userId: string, p: Planned, s: ChatState, ui: UiSetters): Promise<Undo> {
  const a = p.args;
  const b = p.before;
  const n = p.after;
  switch (p.action) {
    case 'log_edit': {
      const log = s.logs.find((l) => l.id === a.id);
      if (!log) throw new Error('notFound');
      const from = { text: log.text, time: log.time };
      return editLogRow(db, userId, log, { text: (n.text as string) ?? log.text, time: (n.time as string) ?? log.time }, from);
    }
    case 'log_delete': {
      const log = s.logs.find((l) => l.id === a.id);
      if (!log) throw new Error('notFound');
      await setDeleted(db, userId, log, true);
      return () => setDeleted(db, userId, log, false);
    }
    case 'todo_edit': {
      const id = String(a.id);
      const to = { ...('text' in n ? { title: String(n.text) } : {}), ...('when' in n ? { due: n.when as 'today' } : {}) };
      const back = { ...('text' in b ? { title: String(b.text) } : {}), ...('when' in b ? { due: b.when as 'today' } : {}) };
      await editTodo(db, userId, id, to);
      emitDayChanged();
      return async () => { await editTodo(db, userId, id, back); emitDayChanged(); };
    }
    case 'todo_delete':
    case 'reminder_delete': {
      const table = p.action === 'todo_delete' ? 'todos' : 'reminders';
      const id = String(a.id);
      const done = () => (table === 'todos' ? emitDayChanged() : emitRemindersChanged());
      await deleteEntry(db, userId, table, id);
      done();
      return async () => { await restoreEntry(db, userId, table, id); done(); };
    }
    case 'reminder_edit': {
      const id = String(a.id);
      const cur = s.reminders.find((r) => r.id === id);
      if (!cur) throw new Error('notFound');
      const to = { ...('label' in n ? { title: String(n.label) } : {}), ...('time' in n ? { time: String(n.time) } : {}), ...('days' in n ? { repeat: 'daily' as const } : {}) };
      await editReminder(db, userId, id, to);
      emitRemindersChanged();
      return async () => { await editReminder(db, userId, id, { title: cur.title, time: cur.time, repeat: cur.repeat }); emitRemindersChanged(); };
    }
    case 'set_times': {
      const prof = await getProfile(db, userId);
      const old = { wake_time: prof?.wake_time ?? null, sleep_time: prof?.sleep_time ?? null };
      await saveProfile(db, userId, { ...('wake' in n ? { wake_time: String(n.wake) } : {}), ...('bed' in n ? { sleep_time: String(n.bed) } : {}) });
      emitWaterChanged();
      return async () => { await saveProfile(db, userId, old); emitWaterChanged(); };
    }
    case 'set_water_goal': {
      await saveProfile(db, userId, { daily_goal_ml: Number(n.goalMl) });
      emitWaterChanged();
      return async () => { await saveProfile(db, userId, { daily_goal_ml: Number(b.goalMl) }); emitWaterChanged(); };
    }
    case 'setting_set': {
      const [key] = Object.keys(n);
      if (key === 'mode' || key === 'vibration') {
        ui.setUi(key, String(n[key]));
        return async () => ui.setUi(key, String(b[key]));
      }
      if (key === 'text_size') {
        ui.setUi('text_size', TEXT_SIZE[String(n[key])]);
        return async () => ui.setUi('text_size', TEXT_SIZE[String(b[key])]);
      }
      if (key === 'name') {
        await saveProfile(db, userId, { name: String(n.name) });
        return async () => { await saveProfile(db, userId, { name: (b.name as string) || null }); };
      }
      if (key === 'bottle') {
        await saveBottleSize(db, userId, Number(n.bottle), null);
        emitWaterChanged();
        return async () => { if (b.bottle) await saveBottleSize(db, userId, Number(b.bottle), null); emitWaterChanged(); };
      }
      // glass, cup or katori size
      const units: SavedUnits = { glass: s.snapshot.units.glass, cup: s.snapshot.units.cup, katori: s.snapshot.units.katori };
      await saveWaterUnits(db, userId, { ...units, [key]: Number(n[key]) });
      emitWaterChanged();
      return async () => { await saveWaterUnits(db, userId, units); emitWaterChanged(); };
    }
    default:
      throw new Error('notInParn');
  }
}
