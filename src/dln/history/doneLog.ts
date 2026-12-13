// The done-to-do log: to-dos are removed 14 days after they are done, so SETTINGS.doneLog keeps {day: [todoIds]}.
// Ports `dayOfMs`, `liveTodos`, `norm`, `cleanLog`, `syncDoneLog`, `doneCount` (index.html ~10291-10323).
import { NEW_DAY_HOUR, dateToKey, getTodayKey, shiftDateKey } from '../time/day';
import { isKey } from './days';

export type DoneLog = Record<string, string[]>;

/** The smallest to-do shape the log needs. */
export interface DoneTodo {
  id?: string;
  done?: boolean;
  doneAt?: number | null;
}

/** The 4 AM day a time belongs to. */
export function dayOfMs(ms: number): string {
  return dateToKey(new Date(ms - NEW_DAY_HOUR * 3600e3));
}

function liveTodos<T extends DoneTodo>(todos: unknown): T[] {
  return Array.isArray(todos) ? (todos as T[]).filter((t) => t && t.id) : [];
}

function norm(o: DoneLog): string {
  const out: DoneLog = {};
  Object.keys(o)
    .sort()
    .forEach((x) => {
      out[x] = o[x].slice().sort();
    });
  return JSON.stringify(out);
}

/** Only day keys with arrays, and only string ids in them. */
export function cleanLog(src: unknown): DoneLog {
  const out: DoneLog = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  const s = src as Record<string, unknown>;
  Object.keys(s).forEach((k) => {
    const v = s[k];
    if (isKey(k) && Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
  });
  return out;
}

/**
 * Works out the new log. `changed` is false when the content is the same, so a plain redraw never saves or syncs.
 * Un-ticked or moved to-dos are taken out; ids no longer in the list (pruned) are kept; days older than 400 days dropped.
 */
export function syncDoneLog(
  todos: unknown,
  doneLog: unknown,
  now: Date = new Date(),
): { next: DoneLog; changed: boolean } {
  const list = liveTodos<DoneTodo>(todos);
  const live: Record<string, DoneTodo> = {};
  const next = cleanLog(doneLog);
  const before = norm(cleanLog(doneLog));
  list.forEach((t) => {
    live[t.id as string] = t;
  });
  Object.keys(next).forEach((k) => {
    next[k] = next[k].filter((id) => {
      const t = live[id];
      return !t || (t.done && t.doneAt && dayOfMs(t.doneAt) === k);
    });
  });
  list.forEach((t) => {
    if (!t.done || !t.doneAt) return;
    const k = dayOfMs(t.doneAt);
    if (!next[k]) next[k] = [];
    if (next[k].indexOf(t.id as string) < 0) next[k].push(t.id as string);
  });
  const cut = shiftDateKey(getTodayKey(now), -400);
  Object.keys(next).forEach((k) => {
    if (!next[k].length || k < cut) delete next[k];
  });
  return { next, changed: norm(next) !== before };
}

/** How many to-dos were done on day `k` (the log plus the live list, each id once). */
export function doneCount(k: string, todos: unknown, doneLog: unknown): number {
  const live: Record<string, DoneTodo> = {};
  const set: Record<string, 1> = {};
  const list = liveTodos<DoneTodo>(todos);
  list.forEach((t) => {
    live[t.id as string] = t;
  });
  const log = cleanLog(doneLog);
  (log[k] || []).forEach((id) => {
    const t = live[id];
    if (!t || (t.done && t.doneAt && dayOfMs(t.doneAt) === k)) set[id] = 1;
  });
  list.forEach((t) => {
    if (t.done && t.doneAt && dayOfMs(t.doneAt) === k) set[t.id as string] = 1;
  });
  return Object.keys(set).length;
}
