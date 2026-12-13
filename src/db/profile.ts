import { enqueue } from './queue';
import type { Db, Profile } from './types';

export type ProfileChanges = Partial<Omit<Profile, 'user_id' | 'created_at' | 'updated_at'>>;

export function getProfile(db: Db, userId: string): Promise<Profile | null> {
  return db.first<Profile>('SELECT * FROM profile WHERE user_id = ?', [userId]);
}

/** Creates the profile with defaults if missing, then applies changes. Queued for sync. */
export async function saveProfile(
  db: Db,
  userId: string,
  changes: ProfileChanges = {},
  now: Date = new Date(),
): Promise<Profile> {
  return db.transaction(async (tx) => {
    const stamp = now.toISOString();
    const current = await tx.first<Profile>('SELECT * FROM profile WHERE user_id = ?', [userId]);
    const base: Profile = current ?? {
      user_id: userId,
      name: null,
      age: null,
      language: 'en',
      wake_time: null,
      sleep_time: null,
      daily_goal_ml: 2500,
      preferred_unit: 'ml',
      breakfast_time: null,
      lunch_time: null,
      dinner_time: null,
      created_at: stamp,
      updated_at: stamp,
    };
    const next: Profile = { ...base, ...changes, updated_at: stamp };
    if (!Number.isInteger(next.daily_goal_ml) || next.daily_goal_ml <= 0) throw new RangeError('invalid goal');
    for (const k of ['breakfast_time', 'lunch_time', 'dinner_time'] as const) {
      const v = next[k] ?? null;
      if (v !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new RangeError('invalid meal time');
      next[k] = v;
    }
    await tx.run(
      `INSERT INTO profile (user_id, name, age, language, wake_time, sleep_time, daily_goal_ml, preferred_unit, breakfast_time, lunch_time, dinner_time, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, age = excluded.age, language = excluded.language,
         wake_time = excluded.wake_time, sleep_time = excluded.sleep_time, daily_goal_ml = excluded.daily_goal_ml,
         preferred_unit = excluded.preferred_unit, breakfast_time = excluded.breakfast_time, lunch_time = excluded.lunch_time,
         dinner_time = excluded.dinner_time, updated_at = excluded.updated_at`,
      [
        next.user_id,
        next.name,
        next.age,
        next.language,
        next.wake_time,
        next.sleep_time,
        next.daily_goal_ml,
        next.preferred_unit,
        next.breakfast_time,
        next.lunch_time,
        next.dinner_time,
        next.created_at,
        next.updated_at,
      ],
    );
    await enqueue(tx, userId, current ? 'update' : 'insert', 'profiles', userId, next, now);
    return next;
  });
}

// Settings are local key/value pairs and are not synced. Per-user keys use a `:<userId>` suffix.
export async function getSetting(db: Db, key: string): Promise<string | null> {
  const row = await db.first<{ value: string | null }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
    key,
    value,
  ]);
}
