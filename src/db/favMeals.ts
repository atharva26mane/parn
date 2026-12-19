// Favourite meals (Daily Log Next lib/track/favs.ts): save a meal once, log it again with one tap, most used first.
// At most 12; when the list is full, the least used (then the oldest) goes. Synced with the server's fav_meals table
// (migration 0015). Logging one adds a normal food log.
import { newId } from '../lib/id';
import { enqueue } from './queue';
import type { Db } from './types';

export const FAV_MAX = 12;
export const FAV_MAX_LEN = 500;

export type FavRow = { id: string; user_id: string; text: string; use_count: number; last_used_at: string | null; created_at: string; updated_at: string; deleted_at: string | null };
export type FavMeal = { id: string; text: string; n: number };

const clean = (text: string) => text.trim().replace(/\s+/g, ' ').slice(0, FAV_MAX_LEN);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function rows(db: Db, userId: string): Promise<FavRow[]> {
  return db.all<FavRow>(
    'SELECT * FROM fav_meals WHERE user_id = ? AND deleted_at IS NULL ORDER BY use_count DESC, COALESCE(last_used_at, created_at) DESC, rowid DESC',
    [userId],
  );
}

/** Most used first, then the latest. */
export async function listFavs(db: Db, userId: string): Promise<FavMeal[]> {
  return (await rows(db, userId)).map((r) => ({ id: r.id, text: r.text, n: r.use_count }));
}

export async function findFav(db: Db, userId: string, text: string): Promise<FavMeal | null> {
  return (await listFavs(db, userId)).find((f) => same(f.text, text)) ?? null;
}

async function write(db: Db, userId: string, row: FavRow, op: 'insert' | 'update' | 'delete', now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    if (op === 'insert') {
      await tx.run('INSERT INTO fav_meals (id, user_id, text, use_count, last_used_at, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [row.id, row.user_id, row.text, row.use_count, row.last_used_at, row.created_at, row.updated_at, row.deleted_at]);
    } else {
      await tx.run('UPDATE fav_meals SET use_count = ?, last_used_at = ?, updated_at = ?, deleted_at = ? WHERE id = ? AND user_id = ?', [row.use_count, row.last_used_at, row.updated_at, row.deleted_at, row.id, userId]);
    }
    await enqueue(tx, userId, op, 'fav_meals', row.id, row, now);
  });
}

/** Saves a meal (never twice). When the list is full, the least used, then the oldest, goes. Returns its id. */
export async function addFav(db: Db, userId: string, text: string, now: Date = new Date()): Promise<string | null> {
  const t = clean(text);
  if (!t) return null;
  const found = await findFav(db, userId, t);
  if (found) return found.id;
  const stamp = now.toISOString();
  const row: FavRow = { id: newId(), user_id: userId, text: t, use_count: 0, last_used_at: null, created_at: stamp, updated_at: stamp, deleted_at: null };
  await write(db, userId, row, 'insert', now);
  const all = await rows(db, userId);
  if (all.length > FAV_MAX) {
    const drop = all.filter((r) => r.id !== row.id).sort((a, b) => a.use_count - b.use_count || (a.last_used_at ?? a.created_at).localeCompare(b.last_used_at ?? b.created_at))[0];
    await write(db, userId, { ...drop, deleted_at: stamp, updated_at: stamp }, 'delete', now);
  }
  return row.id;
}

export async function removeFav(db: Db, userId: string, id: string, now: Date = new Date()): Promise<void> {
  const row = await db.first<FavRow>('SELECT * FROM fav_meals WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
  if (!row) return;
  const stamp = now.toISOString();
  await write(db, userId, { ...row, deleted_at: stamp, updated_at: stamp }, 'delete', now);
}

/** One more use of a favourite. */
export async function favUsed(db: Db, userId: string, id: string, now: Date = new Date()): Promise<void> {
  const row = await db.first<FavRow>('SELECT * FROM fav_meals WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
  if (!row) return;
  const stamp = now.toISOString();
  await write(db, userId, { ...row, use_count: row.use_count + 1, last_used_at: stamp, updated_at: stamp }, 'update', now);
}
