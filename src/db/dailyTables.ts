import type { DailyTable } from './types';

/** Table-specific columns (after id, user_id, day_key and before created_at, updated_at, deleted_at). Shared by the db and sync code. */
export const DAILY_COLUMNS: Record<DailyTable, readonly string[]> = {
  food_logs: ['meal', 'late', 'text', 'logged_at'],
  supplement_logs: ['name', 'dose', 'logged_at'],
  notes: ['text', 'logged_at'],
  todos: ['title', 'due', 'due_day_key', 'done', 'done_at'],
  presets: ['kind', 'meal', 'text', 'dose', 'use_count', 'last_used_at'],
};
export const DAILY_TABLES = Object.keys(DAILY_COLUMNS) as DailyTable[];
/** Stored as 0/1 on the phone, true/false on the server. */
export const BOOLEAN_COLUMNS: ReadonlySet<string> = new Set(['late', 'done']);
/** Timestamps: normalised to UTC ISO when a server row is applied. */
export const TIME_COLUMNS: ReadonlySet<string> = new Set(['logged_at', 'done_at', 'last_used_at']);

export function isDailyTable(t: string): t is DailyTable {
  return t in DAILY_COLUMNS;
}

/** The row as the server expects it: booleans become true/false. */
export function toRemoteRow(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const c of BOOLEAN_COLUMNS) if (c in out) out[c] = out[c] === 1 || out[c] === true;
  return out;
}
