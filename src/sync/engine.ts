import { getSetting, setSetting } from '../db/profile';
import { nextQueueItem, pendingCount } from '../db/queue';
import { backfillWellbeingSync } from '../db/wellbeing';
import type { Db, SyncTable } from '../db/types';
import { formatDays, parseDays } from '../reminders/sheet';

export type RemoteRow = Record<string, unknown> & { updated_at: string };

/** What the sync engine needs from the server. Supabase implements it; tests fake it. */
export interface Remote {
  /** Insert-or-update by primary key. Must be safe to repeat. */
  upsert(table: SyncTable, row: Record<string, unknown>): Promise<void>;
  /** Rows of this user changed at or after `since` (null = everything), oldest first. */
  fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]>;
}

export type SyncResult = { ok: true } | { ok: false; error: string };

const GENERIC = ['reminders', 'body_signals', 'activity_logs', 'food_logs', 'supplement_logs', 'notes', 'todos', 'presets', 'sleep_logs', 'feel_logs', 'entries', 'medicines', 'habits', 'habit_ticks', 'ai_memory', 'fav_meals', 'plans'] as const;
type GenericTable = (typeof GENERIC)[number];
const PULL_TABLES: SyncTable[] = ['profiles', 'water_logs', 'check_ins', ...GENERIC];
// Columns copied from the server for the daily-log tables. user_id is always the signed-in user. Booleans are stored 0/1 locally,
// and JSON columns as text.
const GENERIC_COLUMNS: Record<GenericTable, { cols: string[]; bools: string[]; json?: string[] }> = {
  reminders: { cols: ['id', 'title', 'time', 'repeat', 'once_day_key', 'meal', 'meal_side', 'meal_gap_min', 'alert_style', 'days', 'is_on'], bools: ['is_on'] },
  body_signals: { cols: ['id', 'day_key', 'signal', 'level', 'logged_at'], bools: [] },
  activity_logs: { cols: ['id', 'day_key', 'kind', 'minutes', 'logged_at'], bools: [] },
  food_logs: { cols: ['id', 'day_key', 'meal', 'late', 'text', 'fullness', 'logged_at'], bools: ['late'] },
  supplement_logs: { cols: ['id', 'day_key', 'name', 'dose', 'logged_at', 'med_id', 'dose_time'], bools: [] },
  notes: { cols: ['id', 'day_key', 'text', 'logged_at'], bools: [] },
  todos: { cols: ['id', 'day_key', 'title', 'due', 'due_day_key', 'done', 'done_at', 'time', 'daily_id'], bools: ['done'] },
  presets: { cols: ['id', 'kind', 'meal', 'text', 'dose', 'use_count', 'last_used_at'], bools: [] },
  sleep_logs: { cols: ['id', 'day_key', 'bed', 'wake', 'minutes', 'quality', 'skipped', 'src'], bools: ['skipped'] },
  feel_logs: { cols: ['id', 'day_key', 'answers', 'logged_at'], bools: [], json: ['answers'] },
  entries: { cols: ['id', 'day_key', 'cat', 'text', 'time'], bools: [] },
  medicines: { cols: ['id', 'name', 'dose', 'times', 'days', 'stock', 'low', 'enabled'], bools: ['enabled'] },
  habits: { cols: ['id', 'name', 'icon', 'days', 'start_day'], bools: [] },
  habit_ticks: { cols: ['id', 'habit_id', 'day_key'], bools: [] },
  ai_memory: { cols: ['id', 'text'], bools: [] },
  fav_meals: { cols: ['id', 'text', 'use_count', 'last_used_at'], bools: [] },
  plans: { cols: ['id', 'title', 'why', 'how', 'due', 'steps', 'done_at'], bools: [], json: ['steps'] },
};
// check_ins is keyed by (user_id, day_key); user_id is always part of the lookup below.
const PK: Record<SyncTable, string> = { water_logs: 'id', profiles: 'user_id', check_ins: 'day_key', reminders: 'id', body_signals: 'id', activity_logs: 'id', food_logs: 'id', supplement_logs: 'id', notes: 'id', todos: 'id', presets: 'id', sleep_logs: 'id', feel_logs: 'id', entries: 'id', medicines: 'id', habits: 'id', habit_ticks: 'id', ai_memory: 'id', fav_meals: 'id', plans: 'id' };
const LOCAL_TABLE: Record<SyncTable, string> = { water_logs: 'water_logs', profiles: 'profile', check_ins: 'check_ins', reminders: 'reminders', body_signals: 'body_signals', activity_logs: 'activity_logs', food_logs: 'food_logs', supplement_logs: 'supplement_logs', notes: 'notes', todos: 'todos', presets: 'presets', sleep_logs: 'sleep_logs', feel_logs: 'feel_logs', entries: 'entries', medicines: 'medicines', habits: 'habits', habit_ticks: 'habit_ticks', ai_memory: 'ai_memory', fav_meals: 'fav_meals', plans: 'plans' };

/**
 * A reminder as the server keeps it (migration 0012): week days as a smallint array (empty = every day) and the switch as
 * `enabled`. On the phone they are `days` text ('1,3,5', null = every day) and `is_on` 0/1. Done here at push time, so
 * changes queued before this mapping still go up in the server's shape.
 */
export function reminderToServer(payload: Record<string, unknown>): Record<string, unknown> {
  const out = { ...payload };
  if ('is_on' in out) {
    out.enabled = !(out.is_on === 0 || out.is_on === false);
    delete out.is_on;
  }
  if ('days' in out && !Array.isArray(out.days)) out.days = parseDays(out.days as string | null);
  return out;
}

/** The server's reminder columns back to the phone's: a missing switch is on, an empty or full week is every day. */
function reminderFromServer(row: RemoteRow, c: string): unknown {
  if (c === 'is_on') {
    const on = row.enabled ?? row.is_on;
    return on == null ? 1 : on === true || on === 1 ? 1 : 0;
  }
  const days = row.days;
  if (Array.isArray(days)) return formatDays(days.map(Number));
  return days == null || days === '' ? null : formatDays(parseDays(String(days)));
}

/**
 * Medicines and habits (migration 0015) keep times and days as arrays on the server and as text on the phone. Queued
 * changes are already in the server's shape; this also turns any text left in a payload into arrays at push time.
 */
export function trackToServer(table: SyncTable, payload: Record<string, unknown>): Record<string, unknown> {
  if (table === 'plans') {
    // Steps are JSON text on the phone and a JSON array on the server; an empty goal date is no date.
    const out = { ...payload };
    if (typeof out.steps === 'string') {
      try {
        out.steps = JSON.parse(out.steps);
      } catch {
        out.steps = [];
      }
    }
    if (!Array.isArray(out.steps)) out.steps = [];
    if (out.due === '') out.due = null;
    return out;
  }
  if (table !== 'medicines' && table !== 'habits') return payload;
  const out = { ...payload };
  if ('days' in out && !Array.isArray(out.days)) out.days = parseDays(out.days as string | null);
  if (table === 'medicines') {
    if ('times' in out && !Array.isArray(out.times)) out.times = String(out.times ?? '').split(',').filter(Boolean);
    if ('enabled' in out) out.enabled = !(out.enabled === 0 || out.enabled === false);
  }
  return out;
}

/** The server's medicine and habit arrays back to the phone's text. */
function trackFromServer(row: RemoteRow, c: string): unknown {
  const v = row[c];
  if (c === 'days') return Array.isArray(v) ? formatDays(v.map(Number)) : v == null || v === '' ? null : formatDays(parseDays(String(v)));
  if (c === 'times') return Array.isArray(v) ? v.map(String).join(',') : String(v ?? '');
  if (c === 'start_day' && typeof v === 'string') return v.slice(0, 10);
  return v ?? null;
}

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
  for (;;) {
    const item = await nextQueueItem(db, userId);
    if (!item) return { ok: true };
    try {
      const payload = JSON.parse(item.payload) as Record<string, unknown>;
      await remote.upsert(item.table_name, item.table_name === 'reminders' ? reminderToServer(payload) : trackToServer(item.table_name, payload));
    } catch (e) {
      await db.run('UPDATE sync_queue SET attempts = attempts + 1 WHERE id = ?', [item.id]);
      return { ok: false, error: message(e) }; // stop: later items must not overtake this one
    }
    await db.run('DELETE FROM sync_queue WHERE id = ?', [item.id]);
  }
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

  if ((GENERIC as readonly string[]).includes(table)) {
    const { cols, bools, json = [] } = GENERIC_COLUMNS[table as GenericTable];
    const all = [...cols, 'user_id', 'created_at', 'updated_at', 'deleted_at'];
    const local = (c: string) => {
      if (table === 'reminders' && (c === 'is_on' || c === 'days')) return reminderFromServer(row, c);
      if ((table === 'medicines' || table === 'habits') && (c === 'days' || c === 'times' || c === 'start_day')) return trackFromServer(row, c);
      if (table === 'habit_ticks' && c === 'day_key' && typeof row[c] === 'string') return String(row[c]).slice(0, 10);
      if (bools.includes(c)) return row[c] === true || row[c] === 1 ? 1 : 0;
      if (json.includes(c) && row[c] != null && typeof row[c] !== 'string') return JSON.stringify(row[c]);
      return row[c] ?? null;
    };
    const values = [
      ...cols.map(local),
      userId,
      iso(row.created_at ?? row.updated_at),
      remoteUpdated,
      row.deleted_at ? iso(row.deleted_at) : null,
    ];
    const update = all.filter((c) => c !== 'id' && c !== 'user_id' && c !== 'created_at').map((c) => `${c} = excluded.${c}`).join(', ');
    await tx.run(`INSERT INTO ${localTable} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${update} WHERE ${localTable}.user_id = excluded.user_id`, values as never[]);
  } else if (table === 'water_logs') {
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
  } else if (table === 'check_ins') {
    await tx.run(
      `INSERT INTO check_ins (user_id, day_key, sleep_quality, night_wakeups, breakfast, energy, night_water, status, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, day_key) DO UPDATE SET sleep_quality = excluded.sleep_quality, night_wakeups = excluded.night_wakeups,
         breakfast = excluded.breakfast, energy = excluded.energy, night_water = excluded.night_water, status = excluded.status,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
      [
        userId,
        row.day_key,
        row.sleep_quality ?? null,
        row.night_wakeups ?? null,
        row.breakfast ?? null,
        row.energy ?? null,
        row.night_water ?? null,
        row.status,
        iso(row.created_at ?? row.updated_at),
        remoteUpdated,
        row.deleted_at ? iso(row.deleted_at) : null,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO profile (user_id, name, age, language, wake_time, sleep_time, daily_goal_ml, preferred_unit, breakfast_time, lunch_time, dinner_time, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, age = excluded.age, language = excluded.language,
         wake_time = excluded.wake_time, sleep_time = excluded.sleep_time, daily_goal_ml = excluded.daily_goal_ml,
         preferred_unit = excluded.preferred_unit, breakfast_time = excluded.breakfast_time, lunch_time = excluded.lunch_time,
         dinner_time = excluded.dinner_time, updated_at = excluded.updated_at`,
      [
        userId,
        row.name ?? null,
        row.age ?? null,
        row.language ?? 'en',
        row.wake_time ?? null,
        row.sleep_time ?? null,
        row.daily_goal_ml ?? 2500,
        row.preferred_unit ?? 'ml',
        row.breakfast_time ?? null,
        row.lunch_time ?? null,
        row.dinner_time ?? null,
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
      const since = await getSetting(db, cursorKey(userId, table));
      const rows = await remote.fetchSince(table, userId, since);
      if (rows.length === 0) {
        if (since === null) await setSetting(db, cursorKey(userId, table), new Date(0).toISOString());
        continue;
      }
      await db.transaction(async (tx) => {
        for (const row of rows) await applyRemote(tx, table, userId, row);
      });
      const newest = rows.map((r) => iso(r.updated_at)).sort().at(-1) as string;
      await setSetting(db, cursorKey(userId, table), newest);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

const inFlight = new Map<string, Promise<SyncResult>>();

/** Push then pull. Only one sync per user runs at a time. */
export function syncNow(db: Db, remote: Remote, userId: string): Promise<SyncResult> {
  const running = inFlight.get(userId);
  if (running) return running;
  const run = (async (): Promise<SyncResult> => {
    try {
      await backfillWellbeingSync(db, userId);
    } catch (e) {
      return { ok: false, error: message(e) };
    }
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
