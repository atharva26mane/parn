import type { Db } from './types';

export const SCHEMA_VERSION = 18;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profile (
  user_id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  age INTEGER,
  language TEXT NOT NULL DEFAULT 'en',
  wake_time TEXT,
  sleep_time TEXT,
  daily_goal_ml INTEGER NOT NULL DEFAULT 2500,
  preferred_unit TEXT NOT NULL DEFAULT 'ml',
  breakfast_time TEXT,
  lunch_time TEXT,
  dinner_time TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS water_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  drink_type TEXT NOT NULL,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_water_logs_user_logged ON water_logs (user_id, logged_at);

CREATE TABLE IF NOT EXISTS check_ins (
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  sleep_quality INTEGER,
  night_wakeups INTEGER,
  breakfast TEXT,
  energy INTEGER,
  night_water TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (user_id, day_key)
);

CREATE TABLE IF NOT EXISTS food_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  meal TEXT NOT NULL,
  late INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  fullness INTEGER,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_food_logs_user_day ON food_logs (user_id, day_key);

CREATE TABLE IF NOT EXISTS supplement_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  name TEXT NOT NULL,
  dose TEXT,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_supplement_logs_user_day ON supplement_logs (user_id, day_key);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  text TEXT NOT NULL,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notes_user_day ON notes (user_id, day_key);

CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  title TEXT NOT NULL,
  due TEXT NOT NULL,
  due_day_key TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_todos_user_due ON todos (user_id, due_day_key);

CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  meal TEXT,
  text TEXT NOT NULL,
  dose TEXT,
  use_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_presets_user_kind ON presets (user_id, kind);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_day ON activity_logs (user_id, day_key);

CREATE TABLE IF NOT EXISTS body_signals (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  signal TEXT NOT NULL,
  level INTEGER NOT NULL,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_body_signals_user_day ON body_signals (user_id, day_key);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  time TEXT NOT NULL,
  repeat TEXT NOT NULL,
  once_day_key TEXT,
  meal TEXT,
  meal_side TEXT,
  meal_gap_min INTEGER,
  alert_style TEXT,
  days TEXT,
  is_on INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders (user_id);

-- Version 10: the morning welcome's sleep record and "How I feel" answers. Both sync (server migrations 0010 and 0011);
-- a "How I feel" answer's water signals are also copied into body_signals.
CREATE TABLE IF NOT EXISTS sleep_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  bed TEXT,
  wake TEXT,
  minutes INTEGER,
  quality INTEGER CHECK (quality IS NULL OR quality BETWEEN 1 AND 5),
  skipped INTEGER NOT NULL DEFAULT 0,
  src TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sleep_logs_user_day ON sleep_logs (user_id, day_key);

CREATE TABLE IF NOT EXISTS feel_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  answers TEXT NOT NULL,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_feel_logs_user_day ON feel_logs (user_id, day_key);

-- Version 13: free-text entries with a category (Add entry's fibre, stool, symptoms, sleep lines, weight, your own categories).
-- Syncs with the server's entries table (migration 0012). Water, food, medicines and notes typed in Add entry go to their own tables.
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  cat TEXT NOT NULL,
  text TEXT NOT NULL,
  time TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_entries_user_day ON entries (user_id, day_key);

-- Version 15: medicines, habits and habit ticks (server migration 0015). Days are '1,3,5' text (NULL = every day) and
-- dose times '09:00,21:00' text; the sync engine turns them into the server's arrays. A ticked dose is a supplement log.
CREATE TABLE IF NOT EXISTS medicines (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  dose TEXT,
  times TEXT NOT NULL DEFAULT '',
  days TEXT,
  stock INTEGER,
  low INTEGER,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_medicines_user ON medicines (user_id);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  days TEXT,
  start_day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_habits_user ON habits (user_id);

CREATE TABLE IF NOT EXISTS habit_ticks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  habit_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
-- The same guard as the server: one live tick per habit a day.
CREATE UNIQUE INDEX IF NOT EXISTS idx_habit_ticks_one_per_day ON habit_ticks (user_id, habit_id, day_key) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);

-- Version 16: short notes the AI may remember (at most 20). Syncs with the server's ai_memory table (migration 0012).
CREATE TABLE IF NOT EXISTS ai_memory (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ai_memory_user ON ai_memory (user_id, created_at);

-- Version 17: favourite meals (at most 12), logged again with one tap. Syncs with the server's fav_meals (migration 0015).
CREATE TABLE IF NOT EXISTS fav_meals (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  use_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_fav_meals_user ON fav_meals (user_id, use_count);

-- Version 18: plans (big goals in small steps, at most 12). Steps are JSON text. Syncs with the server's plans (0012).
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  how TEXT NOT NULL DEFAULT '',
  due TEXT,
  steps TEXT NOT NULL DEFAULT '[]',
  done_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_plans_user ON plans (user_id, created_at);

CREATE TABLE IF NOT EXISTS sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_queue_user ON sync_queue (user_id, id);
`;

export async function migrate(db: Db): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  if ((row?.user_version ?? 0) >= SCHEMA_VERSION) return;
  await db.transaction(async (tx) => {
    await tx.exec(SCHEMA);
    // Version 3 added night_water. Older phones already have the table, so add the column once.
    const cols = await tx.all<{ name: string }>('PRAGMA table_info(check_ins)');
    if (!cols.some((c) => c.name === 'night_water')) await tx.exec('ALTER TABLE check_ins ADD COLUMN night_water TEXT');
    // Version 7 added fullness to food_logs.
    const foodCols = await tx.all<{ name: string }>('PRAGMA table_info(food_logs)');
    if (!foodCols.some((c) => c.name === 'fullness')) await tx.exec('ALTER TABLE food_logs ADD COLUMN fullness INTEGER');
    // Version 9 added to-do times and daily repeats. These stay on the phone for now (the server table has no such columns).
    const todoCols = await tx.all<{ name: string }>('PRAGMA table_info(todos)');
    if (!todoCols.some((c) => c.name === 'time')) await tx.exec('ALTER TABLE todos ADD COLUMN time TEXT');
    if (!todoCols.some((c) => c.name === 'daily_id')) await tx.exec('ALTER TABLE todos ADD COLUMN daily_id TEXT');
    // Version 11 added meal-linked reminders and the usual meal times (server migration 0013).
    const remCols = await tx.all<{ name: string }>('PRAGMA table_info(reminders)');
    for (const c of ['meal TEXT', 'meal_side TEXT', 'meal_gap_min INTEGER']) {
      if (!remCols.some((x) => x.name === c.split(' ')[0])) await tx.exec(`ALTER TABLE reminders ADD COLUMN ${c}`);
    }
    const profCols = await tx.all<{ name: string }>('PRAGMA table_info(profile)');
    for (const c of ['breakfast_time', 'lunch_time', 'dinner_time']) {
      if (!profCols.some((x) => x.name === c)) await tx.exec(`ALTER TABLE profile ADD COLUMN ${c} TEXT`);
    }
    // Version 12 added each reminder's alert style: 'call', 'normal', or NULL to follow Settings → Alerts (server migration 0014).
    if (!remCols.some((c) => c.name === 'alert_style')) await tx.exec('ALTER TABLE reminders ADD COLUMN alert_style TEXT');
    // Version 14 added each reminder's week days and its on/off switch (the server has had them since migration 0012, as days and enabled).
    if (!remCols.some((c) => c.name === 'days')) await tx.exec('ALTER TABLE reminders ADD COLUMN days TEXT');
    if (!remCols.some((c) => c.name === 'is_on')) await tx.exec('ALTER TABLE reminders ADD COLUMN is_on INTEGER NOT NULL DEFAULT 1');
    // Version 15 added which medicine and dose time a supplement log is (server migration 0015).
    const supCols = await tx.all<{ name: string }>('PRAGMA table_info(supplement_logs)');
    for (const c of ['med_id', 'dose_time']) {
      if (!supCols.some((x) => x.name === c)) await tx.exec(`ALTER TABLE supplement_logs ADD COLUMN ${c} TEXT`);
    }
    await tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
