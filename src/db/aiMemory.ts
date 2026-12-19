// What the AI remembers: short facts the person told the chat about their routine (Daily Log Next ai/memory.ts).
// At most 20, 4 to 80 letters, no health conditions, money, passwords or ID numbers. Synced with the server's
// ai_memory table (migration 0012). Every note can be read and deleted in Settings → AI → What the AI remembers.
import { newId } from '../lib/id';
import { enqueue } from './queue';
import type { Db } from './types';

/** Facts that are never kept. */
export const MEM_BAD = /diagnos|disease|cancer|diabet|\bhiv\b|depress|anxiety|suicid|password|\botp\b|aadhaar|passport|card number|salary|loan|debt|pregnan|therapy|medication for/i;
export const MEM_MAX = 20;
export const MEM_MIN_LEN = 4;
export const MEM_MAX_LEN = 80;

export type MemoryRow = { id: string; user_id: string; text: string; created_at: string; updated_at: string; deleted_at: string | null };
export type MemoryNote = { id: string; text: string };

/** A note as it would be kept: trimmed, one space between words, at most 80 letters; null when it may not be kept. */
export function cleanNote(v: unknown): string | null {
  const x = String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, MEM_MAX_LEN);
  if (x.length < MEM_MIN_LEN || MEM_BAD.test(x)) return null;
  return x;
}

/** Which of these notes are new: cleaned, not kept already (any case), no repeats. */
export function newNotes(kept: string[], arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set(kept.map((k) => k.toLowerCase()));
  const out: string[] = [];
  for (const v of arr) {
    const x = cleanNote(v);
    if (!x || seen.has(x.toLowerCase())) continue;
    seen.add(x.toLowerCase());
    out.push(x);
  }
  return out;
}

export async function listMemory(db: Db, userId: string): Promise<MemoryNote[]> {
  const rows = await db.all<MemoryRow>('SELECT * FROM ai_memory WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid', [userId]);
  return rows.map((r) => ({ id: r.id, text: r.text }));
}

async function setDeleted(db: Db, userId: string, id: string, deleted: boolean, now: Date): Promise<void> {
  const stamp = now.toISOString();
  await db.transaction(async (tx) => {
    const row = await tx.first<MemoryRow>('SELECT * FROM ai_memory WHERE user_id = ? AND id = ?', [userId, id]);
    if (!row) return;
    const next = { ...row, deleted_at: deleted ? stamp : null, updated_at: stamp };
    await tx.run('UPDATE ai_memory SET deleted_at = ?, updated_at = ? WHERE user_id = ? AND id = ?', [next.deleted_at, stamp, userId, id]);
    await enqueue(tx, userId, deleted ? 'delete' : 'restore', 'ai_memory', id, next, now);
  });
}

/** Keeps new notes. When there are more than 20, the oldest go first. Returns the ids added (for undo). */
export async function addMemory(db: Db, userId: string, notes: unknown, now: Date = new Date()): Promise<string[]> {
  const kept = await listMemory(db, userId);
  const fresh = newNotes(kept.map((k) => k.text), notes);
  const stamp = now.toISOString();
  const ids: string[] = [];
  for (const text of fresh) {
    const row: MemoryRow = { id: newId(), user_id: userId, text, created_at: stamp, updated_at: stamp, deleted_at: null };
    await db.transaction(async (tx) => {
      await tx.run('INSERT INTO ai_memory (id, user_id, text, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)', [row.id, row.user_id, row.text, row.created_at, row.updated_at, null]);
      await enqueue(tx, userId, 'insert', 'ai_memory', row.id, row, now);
    });
    ids.push(row.id);
  }
  const all = await listMemory(db, userId);
  for (const old of all.slice(0, Math.max(0, all.length - MEM_MAX))) await setDeleted(db, userId, old.id, true, now);
  return ids;
}

export const deleteMemory = (db: Db, userId: string, id: string, now: Date = new Date()) => setDeleted(db, userId, id, true, now);
export const restoreMemory = (db: Db, userId: string, id: string, now: Date = new Date()) => setDeleted(db, userId, id, false, now);

/** The line for the AI: what the person told it before. Empty when there is nothing. */
export function memoryContext(notes: MemoryNote[]): string {
  return notes.length ? `WHAT THE USER TOLD YOU BEFORE (use it, do not repeat it back): ${notes.map((n) => n.text).join('; ')}.` : '';
}
