// To-do tick sparkle and the end-of-day cheer. Ports `todayOpen` and the rule in the capture click handler of
// block "home-hero" (index.html ~13249-13267). The sparkle/cheer drawing itself is UI (Phase 4).
import { getTodayKey } from '../time/day';
import type { TodoItem } from './todos';

export const CHEER_TEXT = 'All done for today. Nicely done.';
export const CHEER_MS = 2600;
export const CHEER_BUZZ = [12, 60, 18] as const;

/** Open to-dos due today or earlier. */
export function todayOpen(todos: readonly TodoItem[] | undefined, now: Date): number {
  const k = getTodayKey(now);
  return (todos || []).filter((t) => t && !t.done && t.due && t.due <= k).length;
}

/**
 * What a tick gives: `sparkle` when the to-do went from open to done; `cheer` when it also closed the last open one.
 * `before` / `after` are the to-do lists before and after the tick.
 */
export function tickEffects(
  id: string,
  before: readonly TodoItem[],
  after: readonly TodoItem[],
  now: Date,
): { sparkle: boolean; cheer: boolean } {
  const t0 = before.filter((t) => t && String(t.id) === String(id))[0];
  if (!t0 || t0.done) return { sparkle: false, cheer: false };
  const t1 = after.filter((t) => t && String(t.id) === String(id))[0];
  if (!t1 || !t1.done) return { sparkle: false, cheer: false };
  const b = todayOpen(before, now);
  const l = todayOpen(after, now);
  return { sparkle: true, cheer: b > 0 && l === 0 };
}
