import { dayKey } from '../lib/day';
import { cleanText, getOwnedRow, insertRow, updateRow } from './dailyCore';
import { LogError } from './logs';
import type { Db, Meal, Preset, PresetKind } from './types';

export const MAX_PRESET_CHIPS = 8;

/** Used when a food or supplement is saved or a chip is tapped: creates the preset or counts one more use. Call inside a transaction. */
export async function touchPreset(
  tx: Db,
  userId: string,
  input: { kind: PresetKind; meal?: Meal | null; text: string; dose?: string | null },
  now: Date,
): Promise<Preset> {
  const meal = input.kind === 'food' ? (input.meal ?? null) : null;
  const dose = input.dose ?? null;
  const existing = await tx.first<Preset>(
    `SELECT * FROM presets WHERE user_id = ? AND kind = ? AND COALESCE(meal, '') = ? AND LOWER(text) = LOWER(?) AND COALESCE(dose, '') = ?`,
    [userId, input.kind, meal ?? '', input.text, dose ?? ''],
  );
  const stamp = now.toISOString();
  if (!existing) {
    return insertRow<Preset>(tx, 'presets', userId, dayKey(now), { kind: input.kind, meal, text: input.text, dose, use_count: 1, last_used_at: stamp }, now);
  }
  // A removed preset that is logged again comes back, counting from 1.
  const revived = existing.deleted_at !== null;
  return updateRow<Preset>(tx, 'presets', userId, existing.id, { deleted_at: null, use_count: revived ? 1 : existing.use_count + 1, last_used_at: stamp }, now, revived ? 'restore' : 'update');
}

/** The 5-second undo of a new log also takes back its preset use: one less use, and the chip goes if that was the only one. */
export function undoPresetUse(
  db: Db,
  userId: string,
  input: { kind: PresetKind; meal?: Meal | null; text: string; dose?: string | null },
  now: Date = new Date(),
): Promise<void> {
  return db.transaction(async (tx) => {
    const meal = input.kind === 'food' ? (input.meal ?? null) : null;
    const existing = await tx.first<Preset>(
      `SELECT * FROM presets WHERE user_id = ? AND kind = ? AND COALESCE(meal, '') = ? AND LOWER(text) = LOWER(?) AND COALESCE(dose, '') = ? AND deleted_at IS NULL`,
      [userId, input.kind, meal ?? '', input.text, input.dose ?? ''],
    );
    if (!existing) return;
    if (existing.use_count <= 1) await updateRow<Preset>(tx, 'presets', userId, existing.id, { deleted_at: now.toISOString() }, now, 'delete');
    else await updateRow<Preset>(tx, 'presets', userId, existing.id, { use_count: existing.use_count - 1 }, now);
  });
}

/** Up to 8 chips, most used first, then most recent. Food chips are per meal. */
export function listPresets(db: Db, userId: string, kind: PresetKind, meal?: Meal): Promise<Preset[]> {
  if (kind === 'food' && !meal) throw new LogError('invalidMeal');
  return db.all<Preset>(
    `SELECT * FROM presets WHERE user_id = ? AND deleted_at IS NULL AND kind = ? ${kind === 'food' ? 'AND meal = ?' : ''}
     ORDER BY use_count DESC, last_used_at DESC LIMIT ${MAX_PRESET_CHIPS}`,
    kind === 'food' ? [userId, kind, meal] : [userId, kind],
  );
}

/** Long-press remove. Soft delete, so it syncs. */
export function removePreset(db: Db, userId: string, id: string, now: Date = new Date()): Promise<Preset> {
  return db.transaction(async (tx) => {
    await getOwnedRow<Preset>(tx, 'presets', userId, id);
    return updateRow<Preset>(tx, 'presets', userId, id, { deleted_at: now.toISOString() }, now, 'delete');
  });
}

export { cleanText };
