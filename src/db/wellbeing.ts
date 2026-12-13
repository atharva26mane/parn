// The morning welcome's sleep record and "How I feel" answers, as real rows (not notes).
// Sleep records sync to the server's sleep_logs table (migration 0010) and "How I feel" rows to feel_logs (0011).
// The water signals in a "How I feel" answer (thirst, lips, urine colour, sweat, tiredness, headache) are also
// copied into body_signals in the same transaction, like Daily Log's signals, and the water plan reads both.
// A sleep record belongs to the 4 AM day you woke up on, like Daily Log. The newest row for a day wins,
// so undo simply removes the new row and the earlier answer shows again.
import { dayKey } from '../lib/day';
import { newId } from '../lib/id';
import { sleptMinutes } from '../logic/welcome';
import { planSignals, type SignalAnswers } from '../logic/trackSignal';
import { URINE_TO_PLAN } from '../logic/checkinSlots';
import type { UrineVisit } from '../logic/urine';
import type { BodySignal as PlanSignal, SignalKind } from '../plan/engine';
import { getSetting, setSetting } from './profile';
import { enqueue } from './queue';
import type { BodySignal, Db, SyncOperation } from './types';

export type SleepSrc = 'welcome' | 'add';
export type SleepRow = {
  id: string;
  user_id: string;
  day_key: string;
  bed: string | null;
  wake: string | null;
  minutes: number | null;
  quality: number | null;
  skipped: number;
  src: SleepSrc;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
/** The record as the app uses it: hours slept, quality 1 to 5, or skipped. */
export type SleepRecord = { id: string; dayKey: string; bed: string | null; wake: string | null; hours: number | null; quality: number | null; skipped: boolean; src: SleepSrc; savedAt: string };
export type SleepInput = { dayKey: string; bed?: string | null; wake?: string | null; quality?: number | null; skipped?: boolean; src: SleepSrc };

export type FeelRow = { id: string; user_id: string; day_key: string; answers: string; logged_at: string; created_at: string; updated_at: string; deleted_at: string | null };
export type FeelRecord = { id: string; dayKey: string; answers: SignalAnswers; at: Date };

export class WellbeingError extends Error {
  constructor(public readonly code: 'invalid') {
    super(code);
    this.name = 'WellbeingError';
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What the server stores: skipped is a real boolean there. */
function sleepRemote(r: SleepRow): object {
  return { ...r, skipped: r.skipped === 1 };
}

/** What the server stores: the answers as a JSON object, not text. */
function feelRemote(r: FeelRow): object {
  let answers: unknown = {};
  try {
    answers = JSON.parse(r.answers);
  } catch {
    /* a broken row is sent as no answers */
  }
  return { ...r, answers };
}

/** The plan's water signal kinds, as stored in body_signals. */
export const PLAN_SIGNAL_KINDS: readonly SignalKind[] = ['urine', 'lips', 'thirst', 'headache', 'tired', 'sweat'];

/** Copies the water signals of one "How I feel" answer into body_signals, each queued for sync. */
async function mirrorSignals(tx: Db, userId: string, feel: FeelRow, answers: SignalAnswers, now: Date): Promise<void> {
  const at = new Date(feel.logged_at);
  for (const sig of planSignals(answers, at)) {
    const row: BodySignal = { id: newId(), user_id: userId, day_key: feel.day_key, signal: sig.kind, level: sig.level, logged_at: feel.logged_at, created_at: feel.created_at, updated_at: feel.created_at, deleted_at: null };
    const cols = Object.keys(row) as (keyof BodySignal)[];
    await tx.run(`INSERT INTO body_signals (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
    await enqueue(tx, userId, 'insert', 'body_signals', row.id, row, now);
  }
}

/** The body_signals rows copied from a "How I feel" row: same time, same save moment, water kinds only. */
function mirroredOf(tx: Db, userId: string, feel: Pick<FeelRow, 'logged_at' | 'created_at'>): Promise<BodySignal[]> {
  return tx.all<BodySignal>(
    `SELECT * FROM body_signals WHERE user_id = ? AND logged_at = ? AND created_at = ? AND signal IN (${PLAN_SIGNAL_KINDS.map(() => '?').join(', ')})`,
    [userId, feel.logged_at, feel.created_at, ...PLAN_SIGNAL_KINDS],
  );
}

/** Water signals saved in body_signals since a time, as the plan reads them (synced from any phone). */
export async function listPlanSignalsSince(db: Db, userId: string, since: Date): Promise<PlanSignal[]> {
  const rows = await db.all<BodySignal>(
    `SELECT * FROM body_signals WHERE user_id = ? AND logged_at >= ? AND deleted_at IS NULL AND signal IN (${PLAN_SIGNAL_KINDS.map(() => '?').join(', ')}) ORDER BY logged_at`,
    [userId, since.toISOString(), ...PLAN_SIGNAL_KINDS],
  );
  // The plan knows headache only as yes or no.
  return rows.map((r) => ({ kind: r.signal as SignalKind, level: r.signal === 'headache' ? (r.level > 0 ? 1 : 0) : r.level, at: new Date(r.logged_at) }));
}

/**
 * Bathroom visits with their colour since `since`: urine body signals (the quick control and the widget) and
 * How I feel answers (8 shades, turned into the same 4 levels). Oldest first.
 */
export async function listUrineSince(db: Db, userId: string, since: Date): Promise<UrineVisit[]> {
  const [rows, feel] = await Promise.all([
    db.all<BodySignal>("SELECT * FROM body_signals WHERE user_id = ? AND signal = 'urine' AND logged_at >= ? AND deleted_at IS NULL", [userId, since.toISOString()]),
    listFeelSince(db, userId, since),
  ]);
  const out: UrineVisit[] = [
    ...rows.map((r) => ({ level: r.level, at: new Date(r.logged_at) })),
    ...feel.filter((f) => f.answers.urine != null).map((f) => ({ level: URINE_TO_PLAN[f.answers.urine as number] ?? 0, at: f.at })),
  ];
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

function toRecord(r: SleepRow): SleepRecord {
  return { id: r.id, dayKey: r.day_key, bed: r.bed, wake: r.wake, hours: r.minutes == null ? null : Math.round((r.minutes / 60) * 100) / 100, quality: r.quality, skipped: r.skipped === 1, src: r.src, savedAt: r.created_at };
}

/** Checks the input and works out the minutes slept. A skip keeps no times or quality. */
export function sleepRow(userId: string, input: SleepInput, now: Date, id: string = newId()): SleepRow {
  const skipped = !!input.skipped;
  const bed = skipped ? null : (input.bed ?? null);
  const wake = skipped ? null : (input.wake ?? null);
  const quality = skipped ? null : (input.quality ?? null);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dayKey)) throw new WellbeingError('invalid');
  if ((bed && !TIME.test(bed)) || (wake && !TIME.test(wake))) throw new WellbeingError('invalid');
  if (quality != null && (!Number.isInteger(quality) || quality < 1 || quality > 5)) throw new WellbeingError('invalid');
  if (!skipped && !bed && !wake && quality == null) throw new WellbeingError('invalid');
  const minutes = bed && wake && bed !== wake ? sleptMinutes(bed, wake) : null;
  const stamp = now.toISOString();
  return { id, user_id: userId, day_key: input.dayKey, bed, wake, minutes, quality, skipped: skipped ? 1 : 0, src: input.src, created_at: stamp, updated_at: stamp, deleted_at: null };
}

export async function saveSleepRecord(db: Db, userId: string, input: SleepInput, now: Date = new Date()): Promise<SleepRecord> {
  const row = sleepRow(userId, input, now);
  const cols = Object.keys(row) as (keyof SleepRow)[];
  await db.transaction(async (tx) => {
    await tx.run(`INSERT INTO sleep_logs (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
    await enqueue(tx, userId, 'insert', 'sleep_logs', row.id, sleepRemote(row), now);
  });
  return toRecord(row);
}

/** Changes an existing record (for edits from History). */
export async function updateSleepRecord(db: Db, userId: string, id: string, input: Omit<SleepInput, 'dayKey' | 'src'>, now: Date = new Date()): Promise<SleepRecord | null> {
  const old = await db.first<SleepRow>('SELECT * FROM sleep_logs WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
  if (!old) return null;
  const next = { ...sleepRow(userId, { ...input, dayKey: old.day_key, src: old.src }, now, id), created_at: old.created_at };
  await db.transaction(async (tx) => {
    await tx.run('UPDATE sleep_logs SET bed = ?, wake = ?, minutes = ?, quality = ?, skipped = ?, updated_at = ? WHERE id = ? AND user_id = ?', [next.bed, next.wake, next.minutes, next.quality, next.skipped, next.updated_at, id, userId]);
    await enqueue(tx, userId, 'update', 'sleep_logs', id, sleepRemote(next), now);
  });
  return toRecord(next);
}

/** The newest sleep record for a day, skipped ones included. */
export async function getSleepRecord(db: Db, userId: string, key: string): Promise<SleepRecord | null> {
  const r = await db.first<SleepRow>('SELECT * FROM sleep_logs WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1', [userId, key]);
  return r ? toRecord(r) : null;
}

/** The newest answered (not skipped) record before or on a day, to pre-fill the next morning. */
export async function getLastAnsweredSleep(db: Db, userId: string, beforeOrOn: string): Promise<SleepRecord | null> {
  const r = await db.first<SleepRow>('SELECT * FROM sleep_logs WHERE user_id = ? AND day_key <= ? AND skipped = 0 AND deleted_at IS NULL ORDER BY day_key DESC, created_at DESC, rowid DESC LIMIT 1', [userId, beforeOrOn]);
  return r ? toRecord(r) : null;
}

export async function addFeel(db: Db, userId: string, answers: SignalAnswers, at: Date | null, now: Date = new Date()): Promise<FeelRecord> {
  const clean: SignalAnswers = {};
  for (const [k, v] of Object.entries(answers)) {
    if (k === 'note') {
      const n = typeof v === 'string' ? v.trim() : '';
      if (n) clean.note = n;
    } else if (typeof v === 'number' && Number.isInteger(v) && v >= 0) (clean as Record<string, number>)[k] = v;
  }
  if (!Object.keys(clean).length) throw new WellbeingError('invalid');
  const when = at ?? now;
  const stamp = now.toISOString();
  const row: FeelRow = { id: newId(), user_id: userId, day_key: dayKey(when), answers: JSON.stringify(clean), logged_at: when.toISOString(), created_at: stamp, updated_at: stamp, deleted_at: null };
  const cols = Object.keys(row) as (keyof FeelRow)[];
  await db.transaction(async (tx) => {
    await tx.run(`INSERT INTO feel_logs (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
    await enqueue(tx, userId, 'insert', 'feel_logs', row.id, feelRemote(row), now);
    await mirrorSignals(tx, userId, row, clean, now);
  });
  return { id: row.id, dayKey: row.day_key, answers: clean, at: when };
}

/** "How I feel" answers logged since a time, oldest first. */
export async function listFeelSince(db: Db, userId: string, since: Date): Promise<FeelRecord[]> {
  const rows = await db.all<FeelRow>('SELECT * FROM feel_logs WHERE user_id = ? AND logged_at >= ? AND deleted_at IS NULL ORDER BY logged_at', [userId, since.toISOString()]);
  return rows.flatMap((r) => {
    try {
      return [{ id: r.id, dayKey: r.day_key, answers: JSON.parse(r.answers) as SignalAnswers, at: new Date(r.logged_at) }];
    } catch {
      return [];
    }
  });
}

export function listFeelForDay(db: Db, userId: string, key: string): Promise<FeelRow[]> {
  return db.all<FeelRow>('SELECT * FROM feel_logs WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}

/** Soft-deletes (or brings back) a sleep or "How I feel" row and queues the change. Rows are never removed. */
async function setWellbeingDeleted(db: Db, userId: string, table: 'sleep_logs' | 'feel_logs', id: string, deleted: boolean, now: Date): Promise<void> {
  const stamp = now.toISOString();
  const op: SyncOperation = deleted ? 'delete' : 'restore';
  const deletedAt = deleted ? stamp : null;
  await db.transaction(async (tx) => {
    await tx.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`, [deletedAt, stamp, id, userId]);
    if (table === 'sleep_logs') {
      const row = await tx.first<SleepRow>('SELECT * FROM sleep_logs WHERE id = ? AND user_id = ?', [id, userId]);
      if (row) await enqueue(tx, userId, op, 'sleep_logs', id, sleepRemote(row), now);
      return;
    }
    // A "How I feel" answer, and its copied water signals with it.
    const feel = await tx.first<FeelRow>('SELECT * FROM feel_logs WHERE id = ? AND user_id = ?', [id, userId]);
    if (!feel) return;
    await enqueue(tx, userId, op, 'feel_logs', id, feelRemote(feel), now);
    for (const sig of await mirroredOf(tx, userId, feel)) {
      await tx.run('UPDATE body_signals SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [deletedAt, stamp, sig.id, userId]);
      await enqueue(tx, userId, op, 'body_signals', sig.id, { ...sig, deleted_at: deletedAt, updated_at: stamp }, now);
    }
  });
}

/** Brings a deleted row back (the 5-second undo after a delete). */
export function restoreWellbeing(db: Db, userId: string, table: 'sleep_logs' | 'feel_logs', id: string, now: Date = new Date()): Promise<void> {
  return setWellbeingDeleted(db, userId, table, id, false, now);
}

/** Soft-deletes a row (used by undo and delete). */
export function removeWellbeing(db: Db, userId: string, table: 'sleep_logs' | 'feel_logs', id: string, now: Date = new Date()): Promise<void> {
  return setWellbeingDeleted(db, userId, table, id, true, now);
}

const backfillKey = (userId: string) => `wellbeing_sync_backfill:${userId}`;
const feelBackfillKey = (userId: string) => `feel_sync_backfill:${userId}`;

/**
 * Once per user on this phone: queue the sleep records and "How I feel" answers saved before they synced,
 * and copy the water signals of those answers. Safe to repeat: the server upserts by id, and copies are made only once.
 */
export async function backfillWellbeingSync(db: Db, userId: string, now: Date = new Date()): Promise<void> {
  if ((await getSetting(db, feelBackfillKey(userId))) === null) {
    // feel_logs reached the server later (0011), so it has its own once-only step.
    await db.transaction(async (tx) => {
      for (const feel of await tx.all<FeelRow>('SELECT * FROM feel_logs WHERE user_id = ? ORDER BY logged_at, rowid', [userId])) {
        await enqueue(tx, userId, 'insert', 'feel_logs', feel.id, feelRemote(feel), now);
      }
      await setSetting(tx, feelBackfillKey(userId), now.toISOString());
    });
  }
  if ((await getSetting(db, backfillKey(userId))) !== null) return;
  await db.transaction(async (tx) => {
    for (const row of await tx.all<SleepRow>('SELECT * FROM sleep_logs WHERE user_id = ? ORDER BY created_at, rowid', [userId])) {
      await enqueue(tx, userId, 'insert', 'sleep_logs', row.id, sleepRemote(row), now);
    }
    for (const feel of await tx.all<FeelRow>('SELECT * FROM feel_logs WHERE user_id = ? AND deleted_at IS NULL ORDER BY logged_at', [userId])) {
      if ((await mirroredOf(tx, userId, feel)).length) continue;
      let answers: SignalAnswers;
      try {
        answers = JSON.parse(feel.answers) as SignalAnswers;
      } catch {
        continue;
      }
      await mirrorSignals(tx, userId, feel, answers, now);
    }
    await setSetting(tx, backfillKey(userId), now.toISOString());
  });
}

/** The newest sleep record of each day in a range (for History). */
export async function listSleepBetween(db: Db, userId: string, fromKey: string, toKey: string): Promise<SleepRecord[]> {
  const rows = await db.all<SleepRow>('SELECT * FROM sleep_logs WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY day_key, created_at, rowid', [userId, fromKey, toKey]);
  const byDay = new Map<string, SleepRow>();
  for (const r of rows) byDay.set(r.day_key, r);
  return [...byDay.values()].map(toRecord);
}

export function listFeelBetween(db: Db, userId: string, fromKey: string, toKey: string): Promise<FeelRow[]> {
  return db.all<FeelRow>('SELECT * FROM feel_logs WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY logged_at', [userId, fromKey, toKey]);
}
