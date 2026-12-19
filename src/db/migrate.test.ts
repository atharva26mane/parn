import { migrate, SCHEMA_VERSION } from './schema';
import { createTestDb } from './testDb';

// The schema that phones on Parn 1 (schema version 2) have. Kept here so the upgrade is tested against it.
const V2_SCHEMA = `
CREATE TABLE IF NOT EXISTS profile (
  user_id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  age INTEGER,
  language TEXT NOT NULL DEFAULT 'en',
  wake_time TEXT,
  sleep_time TEXT,
  daily_goal_ml INTEGER NOT NULL DEFAULT 2500,
  preferred_unit TEXT NOT NULL DEFAULT 'ml',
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
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (user_id, day_key)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);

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

describe('migrate from schema version 2', () => {
  it('keeps every water log, check-in, profile and setting, and adds the new tables', async () => {
    const db = await createTestDb(false);
    await db.exec(V2_SCHEMA);
    await db.exec('PRAGMA user_version = 2');
    await db.run("INSERT INTO profile (user_id, name, language, daily_goal_ml, preferred_unit, created_at, updated_at) VALUES ('u', 'Asha', 'en', 2500, 'ml', 't', 't')");
    await db.run("INSERT INTO water_logs (id, user_id, drink_type, amount_ml, logged_at, created_at, updated_at) VALUES ('w1', 'u', 'water', 250, '2026-12-12T03:00:00Z', 't', 't')");
    await db.run("INSERT INTO check_ins (user_id, day_key, sleep_quality, status, created_at, updated_at) VALUES ('u', '2026-12-12', 7, 'done', 't', 't')");
    await db.run("INSERT INTO settings (key, value) VALUES ('theme', 'dark')");
    await db.run("INSERT INTO sync_queue (user_id, operation, table_name, row_id, payload, created_at) VALUES ('u', 'insert', 'water_logs', 'w1', '{}', 't')");

    await migrate(db);
    await migrate(db); // running twice changes nothing

    expect(await db.first<{ user_version: number }>('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
    expect(await db.all('SELECT id, amount_ml FROM water_logs')).toEqual([{ id: 'w1', amount_ml: 250 }]);
    expect(await db.first<{ sleep_quality: number; night_water: string | null }>('SELECT sleep_quality, night_water FROM check_ins')).toEqual({ sleep_quality: 7, night_water: null });
    expect(await db.first<{ name: string }>('SELECT name FROM profile')).toEqual({ name: 'Asha' });
    expect(await db.first<{ value: string }>("SELECT value FROM settings WHERE key = 'theme'")).toEqual({ value: 'dark' });
    expect((await db.all('SELECT id FROM sync_queue')).length).toBe(1);
    const todoCols = (await db.all<{ name: string }>('PRAGMA table_info(todos)')).map((c) => c.name);
    expect(todoCols).toEqual(expect.arrayContaining(['title', 'due_day_key', 'time', 'daily_id']));
    for (const t of ['food_logs', 'supplement_logs', 'notes', 'presets', 'activity_logs', 'body_signals', 'reminders']) {
      expect(await db.first(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [t])).toEqual({ name: t });
    }
  });
});

describe('migrate from schema version 10', () => {
  it('keeps old reminders and the profile, and adds empty meal fields, an empty alert style, every day and on', async () => {
    const db = await createTestDb(false);
    await db.exec(V2_SCHEMA);
    // Version 10 phones have the reminders table without the meal columns or the alert style.
    await db.exec(`CREATE TABLE reminders (
      id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, title TEXT NOT NULL, time TEXT NOT NULL, repeat TEXT NOT NULL,
      once_day_key TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)`);
    await db.exec('PRAGMA user_version = 10');
    await db.run("INSERT INTO profile (user_id, name, language, wake_time, daily_goal_ml, preferred_unit, created_at, updated_at) VALUES ('u', 'Asha', 'en', '06:30', 2500, 'ml', 't', 't')");
    await db.run("INSERT INTO reminders (id, user_id, title, time, repeat, once_day_key, created_at, updated_at) VALUES ('r1', 'u', 'Vitamin D', '09:00', 'daily', NULL, 't', 't'), ('r2', 'u', 'Call', '16:30', 'once', '2026-12-14', 't', 't')");

    await migrate(db);
    await migrate(db);

    expect(await db.first<{ user_version: number }>('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
    expect(SCHEMA_VERSION).toBe(18);
    // Version 18 adds plans.
    expect(await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'plans'")).toEqual([{ name: 'plans' }]);
    // Version 17 adds favourite meals.
    expect(await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'fav_meals'")).toEqual([{ name: 'fav_meals' }]);
    // Version 16 adds the AI's memory notes; old data stays as it was.
    expect(await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'ai_memory'")).toEqual([{ name: 'ai_memory' }]);
    // Version 13 adds the entries table.
    expect(await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'entries'")).toEqual([{ name: 'entries' }]);
    expect(await db.all('SELECT id, title, time, repeat, once_day_key, meal, meal_side, meal_gap_min, alert_style, days, is_on FROM reminders ORDER BY id')).toEqual([
      { id: 'r1', title: 'Vitamin D', time: '09:00', repeat: 'daily', once_day_key: null, meal: null, meal_side: null, meal_gap_min: null, alert_style: null, days: null, is_on: 1 },
      { id: 'r2', title: 'Call', time: '16:30', repeat: 'once', once_day_key: '2026-12-14', meal: null, meal_side: null, meal_gap_min: null, alert_style: null, days: null, is_on: 1 },
    ]);
    expect(await db.first('SELECT name, wake_time, breakfast_time, lunch_time, dinner_time FROM profile')).toEqual({ name: 'Asha', wake_time: '06:30', breakfast_time: null, lunch_time: null, dinner_time: null });
  });
});

describe('migrate from schema version 14', () => {
  it('keeps supplement logs, adds empty medicine fields and the new tables, and allows one live tick per habit a day', async () => {
    const db = await createTestDb(false);
    await db.exec(V2_SCHEMA);
    await db.exec(`CREATE TABLE supplement_logs (
      id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, day_key TEXT NOT NULL, name TEXT NOT NULL, dose TEXT,
      logged_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)`);
    await db.exec('PRAGMA user_version = 14');
    await db.run("INSERT INTO supplement_logs (id, user_id, day_key, name, dose, logged_at, created_at, updated_at) VALUES ('s1', 'u', '2026-12-13', 'Iron', '1 tablet', 't', 't', 't')");

    await migrate(db);
    await migrate(db);

    expect(await db.all('SELECT id, name, dose, med_id, dose_time FROM supplement_logs')).toEqual([{ id: 's1', name: 'Iron', dose: '1 tablet', med_id: null, dose_time: null }]);
    const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('medicines', 'habits', 'habit_ticks') ORDER BY name");
    expect(tables.map((t) => t.name)).toEqual(['habit_ticks', 'habits', 'medicines']);
    await db.run("INSERT INTO habit_ticks (id, user_id, habit_id, day_key, created_at, updated_at) VALUES ('t1', 'u', 'h', '2026-12-14', 't', 't')");
    await expect(db.run("INSERT INTO habit_ticks (id, user_id, habit_id, day_key, created_at, updated_at) VALUES ('t2', 'u', 'h', '2026-12-14', 't', 't')")).rejects.toThrow();
    await db.run("UPDATE habit_ticks SET deleted_at = 't' WHERE id = 't1'");
    await db.run("INSERT INTO habit_ticks (id, user_id, habit_id, day_key, created_at, updated_at) VALUES ('t2', 'u', 'h', '2026-12-14', 't', 't')");
  });
});
