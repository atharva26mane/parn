import { getSetting, setSetting } from '../db/profile';
import { BOOLEAN_COLUMNS, DAILY_COLUMNS, DAILY_TABLES, TIME_COLUMNS, isDailyTable } from '../db/dailyTables';
import { nextQueueItemExcluding, pendingCount } from '../db/queue';
import type { DailyTable, Db, SyncTable } from '../db/types';

export type RemoteRow = Record<string, unknown> & { updated_at: string };

/** What the sync engine needs from the server. Supabase implements it; tests fake it. */
export interface Remote {
  /** Insert-or-update by primary key. Must be safe to repeat. */
  upsert(table: SyncTable, row: Record<string, unknown>): Promise<void>;
  /** Rows of this user changed at or after `since` (null = everything), oldest first. */
  fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]>;
}

export type SyncResult = { ok: true } | { ok: false; error: string };

const CORE_TABLES: SyncTable[] = ['profiles', 'water_logs', 'check_ins'];
const PULL_TABLES: SyncTable[] = [...CORE_TABLES, ...DAILY_TABLES];
// check_ins is keyed by (user_id, day_key); user_id is always part of the lookup below.
const PK: Record<SyncTable, string> = { water_logs: 'id', profiles: 'user_id', check_ins: 'day_key', food_logs: 'id', supplement_logs: 'id', notes: 'id', todos: 'id', presets: 'id' };
const LOCAL_TABLE: Record<SyncTable, string> = { water_logs: 'water_logs', profiles: 'profile', check_ins: 'check_ins', food_logs: 'food_logs', supplement_logs: 'supplement_logs', notes: 'notes', todos: 'todos', presets: 'presets' };
// The daily-log tables may not exist on the server yet (migration 0003 not run). They never block water, profile or check-in sync.
const isOptional = (table: string): boolean => isDailyTable(table);

const lastSyncKey = (userId: string) => `last_sync_at:${userId}`;
const cursorKey = (userId: string, table: SyncTable) => `pull_cursor:${table}:${userId}`;

function message(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'unknown error';
}

/** Server timestamps look like `...+00:00`; normalise so string comparison is safe. */
function iso(value: unknown): string {
  return new Date(String(value)).toISOString();
}

/** Push queued changes in order. An item leaves the queue only after the server accepted it. */
export async function pushPending(db: Db, remote: Remote, userId: string): Promise<SyncResult> {
  // Tables whose push failed quietly this run. Their changes stay queued (in order) and are retried next sync.
  const skipped: string[] = [];
  for (;;) {
    const item = await nextQueueItemExcluding(db, userId, skipped);
    if (!item) return { ok: true };
    try {
      await remote.upsert(item.table_name, JSON.parse(item.payload) as Record<string, unknown>);
    } catch (e) {
      await db.run('UPDATE sync_queue SET attempts = attempts + 1 WHERE id = ?', [item.id]);
      if (isOptional(item.table_name)) {
        skipped.push(item.table_name);
        continue; // quiet: no error shown, water and the rest keep syncing
      }
      return { ok: false, error: message(e) }; // stop: later items must not overtake this one
    }
    await db.run('DELETE FROM sync_queue WHERE id = ?', [item.id]);
  }
}

async function applyDaily(tx: Db, table: DailyTable, userId: string, row: RemoteRow, remoteUpdated: string): Promise<void> {
  const cols = DAILY_COLUMNS[table];
  const value = (c: string): unknown => {
    const v = row[c];
    if (v === undefined || v === null) return null;
    if (BOOLEAN_COLUMNS.has(c)) return v === true || v === 1 ? 1 : 0;
    if (TIME_COLUMNS.has(c)) return iso(v);
    return v;
  };
  const all = ['id', 'user_id', 'day_key', ...cols, 'created_at', 'updated_at', 'deleted_at'];
  const params = [row.id, userId, row.day_key, ...cols.map(value), iso(row.created_at ?? row.updated_at), remoteUpdated, row.deleted_at ? iso(row.deleted_at) : null];
  const update = [...cols, 'day_key', 'updated_at', 'deleted_at'].map((c) => `${c} = excluded.${c}`).join(', ');
  await tx.run(
    `INSERT INTO ${table} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})
     ON CONFLICT(id) DO UPDATE SET ${update} WHERE ${table}.user_id = excluded.user_id`,
    params,
  );
}

async function applyRemote(tx: Db, table: SyncTable, userId: string, row: RemoteRow): Promise<void> {
  const remoteUpdated = iso(row.updated_at);
  const pk = PK[table];
  const localTable = LOCAL_TABLE[table];
  const local = await tx.first<{ updated_at: string }>(`SELECT updated_at FROM ${localTable} WHERE ${pk} = ? AND user_id = ?`, [
    row[pk],
    userId,
  ]);
  if (local && iso(local.updated_at) >= remoteUpdated) return; // local is newer or equal: last change wins

  if (table === 'water_logs') {
    await tx.run(
      `INSERT INTO water_logs (id, user_id, drink_type, amount_ml, logged_at, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET drink_type = excluded.drink_type, amount_ml = excluded.amount_ml,
         logged_at = excluded.logged_at, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
       WHERE water_logs.user_id = excluded.user_id`,
      [
        row.id,
        userId,
        row.drink_type,
        row.amount_ml,
        iso(row.logged_at),
        iso(row.created_at),
        remoteUpdated,
        row.deleted_at ? iso(row.deleted_at) : null,
      ],
    );
  } else if (isDailyTable(table)) {
    await applyDaily(tx, table, userId, row, remoteUpdated);
  } else if (table === 'check_ins') {
    await tx.run(
      `INSERT INTO check_ins (user_id, day_key, sleep_quality, night_wakeups, breakfast, energy, status, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, day_key) DO UPDATE SET sleep_quality = excluded.sleep_quality, night_wakeups = excluded.night_wakeups,
         breakfast = excluded.breakfast, energy = excluded.energy, status = excluded.status,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
      [
        userId,
        row.day_key,
        row.sleep_quality ?? null,
        row.night_wakeups ?? null,
        row.breakfast ?? null,
        row.energy ?? null,
        row.status,
        iso(row.created_at ?? row.updated_at),
        remoteUpdated,
        row.deleted_at ? iso(row.deleted_at) : null,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO profile (user_id, name, age, language, wake_time, sleep_time, daily_goal_ml, preferred_unit, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, age = excluded.age, language = excluded.language,
         wake_time = excluded.wake_time, sleep_time = excluded.sleep_time, daily_goal_ml = excluded.daily_goal_ml,
         preferred_unit = excluded.preferred_unit, updated_at = excluded.updated_at`,
      [
        userId,
        row.name ?? null,
        row.age ?? null,
        row.language ?? 'en',
        row.wake_time ?? null,
        row.sleep_time ?? null,
        row.daily_goal_ml ?? 2500,
        row.preferred_unit ?? 'ml',
        iso(row.created_at ?? row.updated_at),
        remoteUpdated,
      ],
    );
  }
}

/** Pull this user's rows changed since the last pull. Applied rows are not re-queued. */
export async function pull(db: Db, remote: Remote, userId: string): Promise<SyncResult> {
  try {
    for (const table of PULL_TABLES) {
      try {
        await pullTable(db, remote, userId, table);
      } catch (e) {
        if (!isOptional(table)) throw e;
        // Daily-log table missing or unreachable: leave its cursor alone, try again next sync.
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

async function pullTable(db: Db, remote: Remote, userId: string, table: SyncTable): Promise<void> {
  const since = await getSetting(db, cursorKey(userId, table));
  const rows = await remote.fetchSince(table, userId, since);
  if (rows.length === 0) {
    if (since === null) await setSetting(db, cursorKey(userId, table), new Date(0).toISOString());
    return;
  }
  await db.transaction(async (tx) => {
    for (const row of rows) await applyRemote(tx, table, userId, row);
  });
  const newest = rows.map((r) => iso(r.updated_at)).sort().at(-1) as string;
  await setSetting(db, cursorKey(userId, table), newest);
}

const inFlight = new Map<string, Promise<SyncResult>>();

/** Push then pull. Only one sync per user runs at a time. */
export function syncNow(db: Db, remote: Remote, userId: string): Promise<SyncResult> {
  const running = inFlight.get(userId);
  if (running) return running;
  const run = (async (): Promise<SyncResult> => {
    const pushed = await pushPending(db, remote, userId);
    if (!pushed.ok) return pushed;
    const pulled = await pull(db, remote, userId);
    if (!pulled.ok) return pulled;
    await setSetting(db, lastSyncKey(userId), new Date().toISOString());
    return { ok: true };
  })().finally(() => inFlight.delete(userId));
  inFlight.set(userId, run);
  return run;
}

/** First sign-in of this user on this phone: pull before any screen shows. No-op afterwards. */
export async function restoreIfNeeded(db: Db, remote: Remote, userId: string): Promise<SyncResult> {
  const done = await getSetting(db, cursorKey(userId, 'water_logs'));
  if (done !== null) return { ok: true };
  const pulled = await pull(db, remote, userId);
  if (pulled.ok) await setSetting(db, lastSyncKey(userId), new Date().toISOString());
  return pulled;
}

export type SyncStatus = { pending: number; lastSyncAt: string | null };

export async function getSyncStatus(db: Db, userId: string): Promise<SyncStatus> {
  return { pending: await pendingCount(db, userId), lastSyncAt: await getSetting(db, lastSyncKey(userId)) };
}
