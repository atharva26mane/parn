// Add entry, as in Daily Log Next's EntrySheet: one typed line, a category and a time.
// Daily Log Next keeps every line in one list; Parn saves each into the record that fits, so the water total,
// meal reminders and the plan keep working, and keeps the other kinds as category lines (the entries table).
import type { RecentLine } from '../db/dailyLogs';
import type { Meal } from '../db/types';
import { mealFor, type SaveOp } from '../home/cardSave';
import { parseWaterAmount, type WaterUnits } from '../logic/waterParse';

export type AgainItem = { text: string; cat: string; n: number; recent: number };

/** Daily Log Next's againList: the most used lines of the last 30 days that have any, top 6, by count then by recency. */
export function againList(lines: RecentLine[], onlyCat?: string | null): AgainItem[] {
  const days = [...new Set(lines.map((l) => l.day_key))].sort().reverse().slice(0, 30);
  const rank = new Map(days.map((k, i) => [k, i]));
  const counts = new Map<string, AgainItem>();
  for (const l of lines) {
    const di = rank.get(l.day_key);
    const text = (l.text || '').trim();
    if (di === undefined || !text || (onlyCat && l.cat !== onlyCat)) continue;
    const id = `${l.cat}|${text.toLowerCase()}`;
    const item = counts.get(id) ?? { text, cat: l.cat, n: 0, recent: di };
    item.n++;
    item.recent = Math.min(item.recent, di);
    counts.set(id, item);
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.recent - b.recent).slice(0, 6);
}

/** The time box's first value: now, as HH:MM. */
export function nowHHMM(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * What to save for a line at `at` (null = now). Water needs an amount it can read; anything else always saves.
 * `meal` keeps the meal a check-in card asked for (Food for lunch); else the words or the time pick it.
 */
export function entryOp(cat: string, text: string, at: Date | null, now: Date, units: WaterUnits, meal?: Meal): { op: SaveOp } | { error: 'waterAmount' } {
  const line = text.trim();
  switch (cat) {
    case 'water': {
      const w = parseWaterAmount(line, units);
      if (!w.ok) return { error: 'waterAmount' };
      return { op: { table: 'water', ml: w.ml, at } };
    }
    case 'food':
      return { op: { table: 'food', meal: meal ?? mealFor(line, at ?? now), text: line, at } };
    case 'medicines':
      return { op: { table: 'supplement', name: line, at } };
    case 'notes':
      return { op: { table: 'note', text: line, at } };
    default:
      return { op: { table: 'entry', cat, text: line, at } };
  }
}
