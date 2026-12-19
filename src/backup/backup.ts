// Backup file for Settings > Backup and restore, after Daily Log Next (src/lib/backup/backup.ts and weekly.ts).
// Export: every live row of this person's logs, lists and reminders, as JSON. Import merges by id: rows already on the
// phone are kept as they are and nothing is ever deleted. Imported rows are queued so they reach the account too.
import { enqueue } from '../db/queue';
import type { Db, SyncTable } from '../db/types';

export const BACKUP_APP = 'parn';
export const BACKUP_VERSION = 1;

/** The tables a backup holds, with how each row is found and how it goes to the server. The profile stays as it is. */
export const BACKUP_TABLES = ['water_logs', 'check_ins', 'food_logs', 'supplement_logs', 'notes', 'todos', 'presets', 'activity_logs', 'body_signals', 'reminders', 'sleep_logs', 'feel_logs', 'entries', 'medicines', 'habits', 'habit_ticks', 'ai_memory', 'fav_meals', 'plans'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];
type Row = Record<string, unknown>;

export type BackupFile = { app: typeof BACKUP_APP; version: number; exportedAt: string; userId: string; tables: Partial<Record<BackupTable, Row[]>> };

const keyOf = (table: BackupTable): string => (table === 'check_ins' ? 'day_key' : 'id');

/** Phone 0/1 and JSON text into the server's shape, the same as each table's own save does. Reminders, medicines and habits are changed at push time. */
function toServer(table: BackupTable, row: Row): Row {
  const out = { ...row };
  const bool = (k: string) => {
    if (k in out) out[k] = out[k] === 1 || out[k] === true;
  };
  if (table === 'food_logs') bool('late');
  if (table === 'todos') bool('done');
  if (table === 'sleep_logs') bool('skipped');
  if (table === 'feel_logs' && typeof out.answers === 'string') {
    try {
      out.answers = JSON.parse(out.answers);
    } catch {
      out.answers = {};
    }
  }
  return out;
}

export async function buildBackup(db: Db, userId: string, now: Date = new Date()): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {};
  for (const table of BACKUP_TABLES) {
    const rows = await db.all<Row>(`SELECT * FROM ${table} WHERE user_id = ? AND deleted_at IS NULL`, [userId]);
    if (rows.length) tables[table] = rows;
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), userId, tables };
}

export const backupText = (file: BackupFile): string => JSON.stringify(file, null, 2);
export const backupFileName = (dayKey: string): string => `parn-backup-${dayKey}.json`;
export const rowCount = (file: BackupFile): number => Object.values(file.tables).reduce((n, rows) => n + (rows?.length ?? 0), 0);

export type BackupProblem = 'bad' | 'otherApp' | 'newer' | 'otherAccount';
export class BackupReadError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

/** Reads a file's text. Throws BackupReadError when it is not a Parn backup this version can read, or belongs to someone else. */
export function readBackup(text: string, userId: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupReadError('bad');
  }
  const p = parsed as Partial<BackupFile> | null;
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new BackupReadError('bad');
  if (p.app !== BACKUP_APP) throw new BackupReadError('otherApp');
  if (typeof p.version !== 'number' || p.version > BACKUP_VERSION) throw new BackupReadError('newer');
  if (p.userId !== userId) throw new BackupReadError('otherAccount');
  if (!p.tables || typeof p.tables !== 'object' || Array.isArray(p.tables)) throw new BackupReadError('bad');
  const tables: BackupFile['tables'] = {};
  for (const table of BACKUP_TABLES) {
    const rows = (p.tables as Record<string, unknown>)[table];
    if (Array.isArray(rows)) tables[table] = rows.filter((r): r is Row => !!r && typeof r === 'object' && !Array.isArray(r));
  }
  return { app: BACKUP_APP, version: p.version, exportedAt: String(p.exportedAt ?? ''), userId, tables };
}

export type ImportResult = { added: number; kept: number };

/**
 * Adds the file's rows that are not on the phone yet. A row already here (even one deleted since) is left alone, so a later
 * change is never undone. Only columns this phone knows are copied; a row that does not fit (a missing field, a second tick
 * for the same habit and day) is skipped. Each added row is queued for the account in the same transaction.
 */
export async function importBackup(db: Db, userId: string, file: BackupFile, now: Date = new Date()): Promise<ImportResult> {
  let added = 0;
  let kept = 0;
  await db.transaction(async (tx) => {
    for (const table of BACKUP_TABLES) {
      const rows = file.tables[table];
      if (!rows?.length) continue;
      const cols = (await tx.all<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);
      const key = keyOf(table);
      for (const raw of rows) {
        const id = raw[key];
        if (typeof id !== 'string' || !id || raw.deleted_at) {
          kept++;
          continue;
        }
        const found = await tx.first(`SELECT 1 AS x FROM ${table} WHERE user_id = ? AND ${key} = ?`, [userId, id]);
        if (found) {
          kept++;
          continue;
        }
        const row: Row = {};
        for (const c of cols) if (c in raw) row[c] = raw[c];
        row.user_id = userId;
        row.deleted_at = null;
        const names = Object.keys(row);
        try {
          await tx.run(`INSERT OR IGNORE INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, names.map((n) => row[n] as unknown));
        } catch {
          kept++;
          continue;
        }
        const done = await tx.first<{ n: number }>('SELECT changes() AS n');
        if (!done?.n) {
          kept++;
          continue;
        }
        await enqueue(tx, userId, 'insert', table as SyncTable, id, toServer(table, row), now);
        added++;
      }
    }
  });
  return { added, kept };
}

// ---------- weekly backups on this phone (Daily Log Next weekly.ts) ----------

export const WEEKLY_KEEP = 4;
export const WEEK_DAYS = 7;
export const WEEKLY_PREFIX = 'parn-weekly-';
export type BackupInfo = { name: string; size?: number };

export const weeklyName = (dayKey: string): string => `${WEEKLY_PREFIX}${dayKey}.json`;
export const isWeeklyName = (n: string): boolean => /^parn-weekly-\d{4}-\d{2}-\d{2}\.json$/.test(n);
export const weeklyDay = (n: string): string => n.slice(WEEKLY_PREFIX.length, WEEKLY_PREFIX.length + 10);

/** Newest first, weekly files only. */
export function sortBackups(list: readonly BackupInfo[]): BackupInfo[] {
  return list.filter((b) => isWeeklyName(b.name)).sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
}

const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

/** Due when there is none yet or the newest is 7 days old or more. With nothing logged, nothing is due. */
export function backupDue(list: readonly BackupInfo[], today: string, hasData: boolean): boolean {
  if (!hasData) return false;
  const top = sortBackups(list)[0];
  return !top || dayNumber(today) - dayNumber(weeklyDay(top.name)) >= WEEK_DAYS;
}

/** Files past the newest 4, to remove. */
export const toPrune = (list: readonly BackupInfo[], keep: number = WEEKLY_KEEP): string[] => sortBackups(list).slice(keep).map((b) => b.name);

/** "12 KB" */
export function backupSize(bytes: number | undefined): string {
  if (!bytes || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
