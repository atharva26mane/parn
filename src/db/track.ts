// Medicines and habits on the phone (server migration 0015). Every write and its sync queue entry go in one transaction.
// Queue payloads are already in the server's shape: arrays for times and days, a boolean for enabled.
import { dayKey } from '../lib/day';
import { newId } from '../lib/id';
import { stableId } from '../lib/stableId';
import { formatDays, parseDays } from '../reminders/sheet';
import { cleanTime, doseKey, stockAfter, type Med } from '../dln/track/meds';
import { isHabitIcon, type Habit, type HabitIcon } from '../dln/track/habits';
import { enqueue } from './queue';
import type { Db, HabitRow, HabitTick, MedicineRow, SupplementLog } from './types';

/** Times text '09:00,21:00' to a sorted list of clean times. */
export function parseTimes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return [...new Set(String(raw).split(',').map(cleanTime).filter(Boolean))].sort();
}

export function medFromRow(r: MedicineRow): Med {
  return { id: r.id, name: r.name, dose: r.dose ?? '', times: parseTimes(r.times), days: parseDays(r.days), stock: r.stock ?? null, low: r.low ?? null, on: r.enabled !== 0 };
}

export function habitFromRow(r: HabitRow): Habit {
  return { id: r.id, name: r.name, icon: (isHabitIcon(r.icon) ? r.icon : 'star') as HabitIcon, days: parseDays(r.days), created: r.start_day };
}

function medToServer(r: MedicineRow): object {
  return { ...r, times: parseTimes(r.times), days: parseDays(r.days), enabled: r.enabled !== 0 };
}
function habitToServer(r: HabitRow): object {
  return { ...r, days: parseDays(r.days) };
}

// ---------- medicines ----------

export function listMedRows(db: Db, userId: string): Promise<MedicineRow[]> {
  return db.all<MedicineRow>('SELECT * FROM medicines WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at, id', [userId]);
}

export async function listMeds(db: Db, userId: string): Promise<Med[]> {
  return (await listMedRows(db, userId)).map(medFromRow);
}

export type MedInput = { id?: string; name: string; dose: string; times: string[]; days: number[]; stock: number | null; low: number | null };

/** Add a new medicine or change one. Returns its id. */
export async function saveMed(db: Db, userId: string, input: MedInput, now: Date = new Date()): Promise<string> {
  const stamp = now.toISOString();
  return db.transaction(async (tx) => {
    const found = input.id ? await tx.first<MedicineRow>('SELECT * FROM medicines WHERE id = ? AND user_id = ?', [input.id, userId]) : null;
    const row: MedicineRow = {
      id: found?.id ?? newId(),
      user_id: userId,
      name: input.name.trim(),
      dose: input.dose.trim() || null,
      times: parseTimes(input.times.join(',')).join(','),
      days: formatDays(input.days),
      stock: input.stock,
      low: input.low,
      enabled: found?.enabled ?? 1,
      created_at: found?.created_at ?? stamp,
      updated_at: stamp,
      deleted_at: null,
    };
    if (found) {
      await tx.run('UPDATE medicines SET name = ?, dose = ?, times = ?, days = ?, stock = ?, low = ?, updated_at = ?, deleted_at = NULL WHERE id = ? AND user_id = ?', [row.name, row.dose, row.times, row.days, row.stock, row.low, stamp, row.id, userId]);
    } else {
      await tx.run('INSERT INTO medicines (id, user_id, name, dose, times, days, stock, low, enabled, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)', [row.id, userId, row.name, row.dose, row.times, row.days, row.stock, row.low, row.enabled, stamp, stamp]);
    }
    await enqueue(tx, userId, found ? 'update' : 'insert', 'medicines', row.id, medToServer(row), now);
    return row.id;
  });
}

/** Soft delete. Doses already ticked stay in the day's log. */
export async function deleteMed(db: Db, userId: string, id: string, now: Date = new Date()): Promise<void> {
  const stamp = now.toISOString();
  await db.transaction(async (tx) => {
    const found = await tx.first<MedicineRow>('SELECT * FROM medicines WHERE id = ? AND user_id = ?', [id, userId]);
    if (!found) return;
    const next = { ...found, updated_at: stamp, deleted_at: stamp };
    await tx.run('UPDATE medicines SET updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [stamp, stamp, id, userId]);
    await enqueue(tx, userId, 'delete', 'medicines', id, medToServer(next), now);
  });
}

/** The dose keys ("<med id>@<HH:MM>") ticked on that day. */
export async function takenDoses(db: Db, userId: string, day: string): Promise<Set<string>> {
  const rows = await db.all<{ med_id: string; dose_time: string }>('SELECT med_id, dose_time FROM supplement_logs WHERE user_id = ? AND day_key = ? AND med_id IS NOT NULL AND dose_time IS NOT NULL AND deleted_at IS NULL', [userId, day]);
  return new Set(rows.map((r) => doseKey(r.med_id, r.dose_time)));
}

/** The id of a dose's log: the same on every phone, so one dose is one row. */
export function doseLogId(medId: string, day: string, time: string): string {
  return stableId(`dose:${medId}:${day}:${time}`);
}

/**
 * Tick or untick one dose of today. A tick adds a normal supplement log ("Vitamin D, 1 tablet") and takes one from the
 * stock (never below 0); an untick removes that log and puts one back. Returns whether it is now taken and the new stock.
 */
export async function toggleDose(db: Db, userId: string, medId: string, time: string, now: Date = new Date()): Promise<{ taken: boolean; stock: number | null }> {
  const stamp = now.toISOString();
  const day = dayKey(now);
  return db.transaction(async (tx) => {
    const med = await tx.first<MedicineRow>('SELECT * FROM medicines WHERE id = ? AND user_id = ?', [medId, userId]);
    if (!med) throw new Error('notFound');
    const id = doseLogId(medId, day, time);
    const log = await tx.first<SupplementLog>('SELECT * FROM supplement_logs WHERE id = ? AND user_id = ?', [id, userId]);
    const taken = !log || log.deleted_at != null;
    const m = medFromRow(med);
    if (!log) {
      const row: SupplementLog = { id, user_id: userId, day_key: day, name: m.name, dose: m.dose || null, logged_at: stamp, med_id: medId, dose_time: time, created_at: stamp, updated_at: stamp, deleted_at: null };
      await tx.run('INSERT INTO supplement_logs (id, user_id, day_key, name, dose, logged_at, med_id, dose_time, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)', [id, userId, day, row.name, row.dose, stamp, medId, time, stamp, stamp]);
      await enqueue(tx, userId, 'insert', 'supplement_logs', id, row, now);
    } else {
      const next: SupplementLog = taken ? { ...log, name: m.name, dose: m.dose || null, logged_at: stamp, updated_at: stamp, deleted_at: null } : { ...log, updated_at: stamp, deleted_at: stamp };
      await tx.run('UPDATE supplement_logs SET name = ?, dose = ?, logged_at = ?, updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [next.name, next.dose, next.logged_at, stamp, next.deleted_at, id, userId]);
      await enqueue(tx, userId, taken ? 'restore' : 'delete', 'supplement_logs', id, next, now);
    }
    const stock = stockAfter(med.stock, taken);
    if (stock !== med.stock) {
      const next = { ...med, stock, updated_at: stamp };
      await tx.run('UPDATE medicines SET stock = ?, updated_at = ? WHERE id = ? AND user_id = ?', [stock, stamp, medId, userId]);
      await enqueue(tx, userId, 'update', 'medicines', medId, medToServer(next), now);
    }
    return { taken, stock };
  });
}

// ---------- habits ----------

export async function listHabits(db: Db, userId: string): Promise<Habit[]> {
  const rows = await db.all<HabitRow>('SELECT * FROM habits WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at, id', [userId]);
  return rows.map(habitFromRow);
}

export type HabitInput = { id?: string; name: string; icon: HabitIcon; days: number[] };

export async function saveHabit(db: Db, userId: string, input: HabitInput, now: Date = new Date()): Promise<string> {
  const stamp = now.toISOString();
  return db.transaction(async (tx) => {
    const found = input.id ? await tx.first<HabitRow>('SELECT * FROM habits WHERE id = ? AND user_id = ?', [input.id, userId]) : null;
    const row: HabitRow = {
      id: found?.id ?? newId(),
      user_id: userId,
      name: input.name.trim(),
      icon: input.icon,
      days: formatDays(input.days),
      start_day: found?.start_day ?? dayKey(now),
      created_at: found?.created_at ?? stamp,
      updated_at: stamp,
      deleted_at: null,
    };
    if (found) {
      await tx.run('UPDATE habits SET name = ?, icon = ?, days = ?, updated_at = ?, deleted_at = NULL WHERE id = ? AND user_id = ?', [row.name, row.icon, row.days, stamp, row.id, userId]);
    } else {
      await tx.run('INSERT INTO habits (id, user_id, name, icon, days, start_day, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)', [row.id, userId, row.name, row.icon, row.days, row.start_day, stamp, stamp]);
    }
    await enqueue(tx, userId, found ? 'update' : 'insert', 'habits', row.id, habitToServer(row), now);
    return row.id;
  });
}

/** Soft delete a habit and its ticks (as Daily Log Next's habitRemove). */
export async function deleteHabit(db: Db, userId: string, id: string, now: Date = new Date()): Promise<void> {
  const stamp = now.toISOString();
  await db.transaction(async (tx) => {
    const found = await tx.first<HabitRow>('SELECT * FROM habits WHERE id = ? AND user_id = ?', [id, userId]);
    if (!found) return;
    await tx.run('UPDATE habits SET updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [stamp, stamp, id, userId]);
    await enqueue(tx, userId, 'delete', 'habits', id, habitToServer({ ...found, updated_at: stamp, deleted_at: stamp }), now);
    const ticks = await tx.all<HabitTick>('SELECT * FROM habit_ticks WHERE user_id = ? AND habit_id = ? AND deleted_at IS NULL', [userId, id]);
    for (const t of ticks) {
      await tx.run('UPDATE habit_ticks SET updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [stamp, stamp, t.id, userId]);
      await enqueue(tx, userId, 'delete', 'habit_ticks', t.id, { ...t, updated_at: stamp, deleted_at: stamp }, now);
    }
  });
}

/** Live ticks from one day to another (both included), for streaks and the day's card. */
export function habitTicksBetween(db: Db, userId: string, from: string, to: string): Promise<Pick<HabitTick, 'habit_id' | 'day_key'>[]> {
  return db.all('SELECT habit_id, day_key FROM habit_ticks WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL', [userId, from, to]);
}

/** The id of a habit's tick on a day: the same on every phone, so a day has one tick row at most. */
export function tickId(habitId: string, day: string): string {
  return stableId(`tick:${habitId}:${day}`);
}

/** Tick or untick a habit on a day. An untick keeps the row with deleted_at set; a new tick brings it back. */
export async function toggleHabit(db: Db, userId: string, habitId: string, day: string, now: Date = new Date()): Promise<boolean> {
  const stamp = now.toISOString();
  return db.transaction(async (tx) => {
    // Done already (with any id): untick it.
    const live = await tx.first<HabitTick>('SELECT * FROM habit_ticks WHERE user_id = ? AND habit_id = ? AND day_key = ? AND deleted_at IS NULL', [userId, habitId, day]);
    if (live) {
      await tx.run('UPDATE habit_ticks SET updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [stamp, stamp, live.id, userId]);
      await enqueue(tx, userId, 'delete', 'habit_ticks', live.id, { ...live, updated_at: stamp, deleted_at: stamp }, now);
      return false;
    }
    const id = tickId(habitId, day);
    const old = await tx.first<HabitTick>('SELECT * FROM habit_ticks WHERE id = ? AND user_id = ?', [id, userId]);
    if (old) {
      const next: HabitTick = { ...old, updated_at: stamp, deleted_at: null };
      await tx.run('UPDATE habit_ticks SET updated_at = ?, deleted_at = NULL WHERE id = ? AND user_id = ?', [stamp, id, userId]);
      await enqueue(tx, userId, 'restore', 'habit_ticks', id, next, now);
      return true;
    }
    const row: HabitTick = { id, user_id: userId, habit_id: habitId, day_key: day, created_at: stamp, updated_at: stamp, deleted_at: null };
    await tx.run('INSERT INTO habit_ticks (id, user_id, habit_id, day_key, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)', [id, userId, habitId, day, stamp, stamp]);
    await enqueue(tx, userId, 'insert', 'habit_ticks', id, row, now);
    return true;
  });
}
