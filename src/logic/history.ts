// History: the 30-day edit limit, best and worst day, week and month ranges, search,
// badges, streak and the weekly summary. Ported from Daily Log; all words live in i18n.
import { dateToKey, dayDiff, keyToDate, pad2, shiftKey, weekday } from './dates';

export const EDIT_DAYS = 30;
export const SEARCH_MAX = 200;
export const COMEBACK_QUIET_DAYS = 3;
export const STREAK_BADGE_DAYS = 7;

export function isKey(k: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(k);
}

/** Today and the 30 days before it can be changed. */
export function canEdit(key: string, today: string): boolean {
  if (!isKey(key)) return false;
  const d = dayDiff(key, today);
  return d >= 0 && d <= EDIT_DAYS;
}

/** What one day looks like, for scoring and badges. */
export type DayStats = { key: string; ml: number; entries: number; todosDone: number };

export type ScoredDay = DayStats & { score: number; met: boolean };

/** Water (50 if the goal is met, else up to 39) + logs (2 each, up to 30) + to-dos done (5 each, up to 20). */
export function scoreDay(d: DayStats, goalMl: number): ScoredDay {
  const met = goalMl > 0 && d.ml >= goalMl;
  const w = met ? 50 : goalMl > 0 ? Math.floor((40 * d.ml) / goalMl) : 0;
  const l = Math.min(30, 2 * d.entries);
  const t = Math.min(20, 5 * d.todosDone);
  return { ...d, score: w + l + t, met };
}

export type BestWorst = { days: ScoredDay[]; best: ScoredDay | null; worst: ScoredDay | null; enough: boolean };

/** Best and worst of the days that have logs. Today counts only when asked (the weekly summary). Needs 2 days. */
export function bestWorst(days: DayStats[], goalMl: number, today: string, includeToday = false): BestWorst {
  const scored = days
    .filter((d) => (d.key < today || (includeToday && d.key === today)) && d.entries > 0)
    .map((d) => scoreDay(d, goalMl));
  if (scored.length < 2) return { days: scored, best: null, worst: null, enough: false };
  const best = scored.slice().sort((a, b) => b.score - a.score || b.ml - a.ml || (a.key < b.key ? 1 : -1))[0];
  const worst = scored.slice().sort((a, b) => a.score - b.score || a.ml - b.ml || (a.key < b.key ? -1 : 1))[0];
  return { days: scored, best, worst, enough: true };
}

/** Monday to Sunday of this week (off 0), last week (-1) and so on. */
export function weekKeys(today: string, off = 0): string[] {
  const mon = shiftKey(today, -((weekday(today) + 6) % 7) + off * 7);
  return Array.from({ length: 7 }, (_, i) => shiftKey(mon, i));
}

export function monthKeys(year: number, month0: number): string[] {
  const n = new Date(year, month0 + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${year}-${pad2(month0 + 1)}-${pad2(i + 1)}`);
}

export type RangeKind = 'week' | 'lastweek' | 'month' | 'lastmonth';

export function rangeKeys(kind: RangeKind, today: string): string[] {
  if (kind === 'week') return weekKeys(today, 0);
  if (kind === 'lastweek') return weekKeys(today, -1);
  const t = keyToDate(today);
  if (kind === 'month') return monthKeys(t.getFullYear(), t.getMonth());
  const p = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  return monthKeys(p.getFullYear(), p.getMonth());
}

/** Minutes since 4 AM, so a 1 AM log sorts after a 10 PM one. */
export function sortMinutes(hhmm: string | null | undefined, dayHour = 4): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return ((((Number.isNaN(h) ? 0 : h) - dayHour + 24) % 24) * 60) + (Number.isNaN(m) ? 0 : m);
}

export type SearchEntry = { id: string; cat: string; text: string; time: string | null; createdAt: number };
export type SearchHit = { key: string; entry: SearchEntry };
export type SearchQuery = { q?: string; cat?: string; from?: string; to?: string };

/** Every word must appear. Newest day first, later time first. At most 200 results. */
export function searchEntries(byDay: Record<string, SearchEntry[]>, query: SearchQuery): SearchHit[] {
  const words = String(query.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  let { from, to } = query;
  if (from && to && from > to) [from, to] = [to, from];
  const out: SearchHit[] = [];
  for (const key of Object.keys(byDay)) {
    if (!isKey(key) || (from && key < from) || (to && key > to)) continue;
    for (const e of byDay[key] ?? []) {
      if (!e || typeof e.text !== 'string') continue;
      if (query.cat && e.cat !== query.cat) continue;
      const hay = e.text.toLowerCase();
      if (words.every((w) => hay.includes(w))) out.push({ key, entry: e });
    }
  }
  out.sort((a, b) =>
    a.key === b.key
      ? sortMinutes(b.entry.time) - sortMinutes(a.entry.time) || b.entry.createdAt - a.entry.createdAt
      : a.key < b.key
        ? 1
        : -1,
  );
  return out.slice(0, SEARCH_MAX);
}

/** Days in a row with the water goal met. Today only counts once met. */
export function waterStreak(
  totals: Record<string, number>,
  goalMl: number,
  fromKey: string,
  today: string,
): { current: number; best: number } {
  const met = (k: string) => (totals[k] ?? 0) >= goalMl;
  let current = 0;
  let k = met(today) ? today : shiftKey(today, -1);
  while (k >= fromKey && met(k)) {
    current++;
    k = shiftKey(k, -1);
  }
  let best = 0;
  let run = 0;
  for (let d = fromKey; d <= today; d = shiftKey(d, 1)) {
    run = met(d) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

export type BadgeId = 'first' | 'streak7' | 'comeback';
export type Badge = { id: BadgeId; at: string; count: number };

/** Badges earned from the days so far. `at` is the first day each was earned. */
export function computeBadges(days: DayStats[], goalMl: number): Badge[] {
  const logged = days.filter((d) => d.entries > 0).map((d) => d.key).sort();
  const out: Badge[] = [];
  if (!logged.length) return out;
  out.push({ id: 'first', at: logged[0], count: 1 });
  const met = new Set(days.filter((d) => d.ml >= goalMl && goalMl > 0).map((d) => d.key));
  const metSorted = [...met].sort();
  let run = 0;
  let prev = '';
  for (const k of metSorted) {
    run = prev && dayDiff(prev, k) === 1 ? run + 1 : 1;
    prev = k;
    if (run >= STREAK_BADGE_DAYS) {
      out.push({ id: 'streak7', at: k, count: 1 });
      break;
    }
  }
  let comeAt = '';
  let comeN = 0;
  for (let i = 1; i < logged.length; i++) {
    if (dayDiff(logged[i - 1], logged[i]) - 1 >= COMEBACK_QUIET_DAYS) {
      if (!comeAt) comeAt = logged[i];
      comeN++;
    }
  }
  if (comeN) out.push({ id: 'comeback', at: comeAt, count: comeN });
  return out;
}

/** Joins badges from two places (this phone and the server), keeping the earliest day and the larger count. */
export function mergeBadges(a: Badge[], b: Badge[]): Badge[] {
  const map = new Map<BadgeId, Badge>();
  for (const x of [...a, ...b]) {
    const old = map.get(x.id);
    map.set(x.id, old ? { id: x.id, at: old.at < x.at ? old.at : x.at, count: Math.max(old.count, x.count) } : x);
  }
  const order: BadgeId[] = ['first', 'streak7', 'comeback'];
  return order.filter((id) => map.has(id)).map((id) => map.get(id) as Badge);
}

export type WeeklySummary = {
  keys: string[];
  averageMl: number;
  goalDays: number;
  loggedDays: number;
  todosDone: number;
  best: ScoredDay | null;
  badges: Badge[];
};

/**
 * This week's summary (Monday to Sunday). The average counts only days since the first log
 * and up to today, so a new user's empty days do not pull it down.
 */
export function weeklySummary(
  days: DayStats[],
  goalMl: number,
  today: string,
  firstLogKey: string | null,
  badges: Badge[],
  /** 0 this week, -1 last week. */
  off = 0,
): WeeklySummary {
  const keys = weekKeys(today, off);
  const byKey = new Map(days.map((d) => [d.key, d]));
  const counted = keys.filter((k) => k <= today && (!firstLogKey || k >= firstLogKey));
  const stats = keys.map((k) => byKey.get(k) ?? { key: k, ml: 0, entries: 0, todosDone: 0 });
  const totalMl = counted.reduce((s, k) => s + (byKey.get(k)?.ml ?? 0), 0);
  return {
    keys,
    averageMl: counted.length ? Math.round(totalMl / counted.length) : 0,
    goalDays: stats.filter((d) => d.key <= today && goalMl > 0 && d.ml >= goalMl).length,
    loggedDays: stats.filter((d) => d.key <= today && d.entries > 0).length,
    todosDone: stats.reduce((s, d) => s + (d.key <= today ? d.todosDone : 0), 0),
    best: bestWorst(stats, goalMl, today, true).best,
    badges: badges.filter((b) => b.at >= keys[0] && b.at <= keys[6]),
  };
}

/** The weekly summary shows from Sunday 6 PM until the Monday 4 AM day change. */
export function weeklyDue(now: Date, today: string, shownFor: string | null): boolean {
  if (weekday(today) !== 0 || shownFor === today) return false;
  const h = now.getHours();
  return dateToKey(now) === today ? h >= 18 : h < 4;
}

/** The done-to-do log: which to-dos were done on which day, so pruned to-dos still count. */
export type DoneLog = Record<string, string[]>;
type DoneTodo = { id: string; done: boolean; doneAt?: number };

export function syncDoneLog(log: DoneLog, todos: DoneTodo[], dayOf: (ms: number) => string, today: string): DoneLog {
  const live = new Map(todos.map((t) => [t.id, t]));
  const next: DoneLog = {};
  for (const [k, ids] of Object.entries(log)) {
    if (!isKey(k)) continue;
    next[k] = ids.filter((id) => {
      const t = live.get(id);
      return !t || (t.done && !!t.doneAt && dayOf(t.doneAt) === k);
    });
  }
  for (const t of todos) {
    if (!t.done || !t.doneAt) continue;
    const k = dayOf(t.doneAt);
    next[k] = next[k] ?? [];
    if (!next[k].includes(t.id)) next[k].push(t.id);
  }
  const cut = shiftKey(today, -400);
  for (const k of Object.keys(next)) if (!next[k].length || k < cut) delete next[k];
  return next;
}

export function doneCount(log: DoneLog, todos: DoneTodo[], dayOf: (ms: number) => string, key: string): number {
  const live = new Map(todos.map((t) => [t.id, t]));
  const set = new Set<string>();
  for (const id of log[key] ?? []) {
    const t = live.get(id);
    if (!t || (t.done && t.doneAt && dayOf(t.doneAt) === key)) set.add(id);
  }
  for (const t of todos) if (t.done && t.doneAt && dayOf(t.doneAt) === key) set.add(t.id);
  return set.size;
}
