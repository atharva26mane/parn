// Leaderboard logic. Ports the pure parts of the leaderboard block (old index.html ~7778-8003):
// scoring (`usesMeds`, `dayScore`, `weekScore`), week helpers (`weekKey`, `idx`, `weekLine`), `ord`, `hash`,
// colours, `hero` gap text, `podium` order, `list` start, `bars`, `myRank`, cache rules, validation and
// the messages/toasts. RPC calls are in ./rpc.ts; drawing stays in Phase 4.
import { C } from '../design/jsPalette';
import type { AllData, Entry, Todo } from '../storage/types';
import { getTodayKey, keyToDate, mondayOf, shiftDateKey } from '../time/day';
import { isMissingFn, type LbMe, type LbRow } from './rpc';

export const LB_SUBMIT_DEBOUNCE_MS = 6000;
export const LB_SUBMIT_EVERY_MS = 120000;
export const LB_FIRST_LOAD_MS = 4000;
export const LB_PERFECT_DAY = 90;

export const AVATAR_COLORS: readonly string[] = [
  C.c_3f7d58,
  C.c_2f6f8f,
  C.c_8a5a9e,
  C.c_a8623a,
  C.c_4f6f2f,
  C.c_9a4a5a,
  C.c_2f7d7a,
  C.c_7a6a2a,
];
export const ANON_COLOR = C.c_6b6c70;

/** English ordinal suffix: 1 -> 'st', 11 -> 'th', 22 -> 'nd' (old `ord`). */
export function ord(n: number): string {
  const v = n % 100;
  const S = ['th', 'st', 'nd', 'rd'];
  return S[(v - 20) % 10] || S[v] || 'th';
}

/** String hash (old `hash`, 31-based, absolute value). */
export function nameHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function avatarColor(name: string): string {
  return AVATAR_COLORS[nameHash(name) % AVATAR_COLORS.length];
}

/** Avatar for a board row: anonymous rows get the ghost, others a letter on a colour from the name. */
export function avatarOf(
  r: Pick<LbRow, 'anon' | 'name'>,
): { anon: true } | { anon: false; letter: string; color: string } {
  if (r.anon) return { anon: true };
  const nm = (r.name || '?').trim();
  return { anon: false, letter: nm.charAt(0).toUpperCase(), color: avatarColor(nm) };
}

/** Day of week index with Monday = 0 (old `idx`). */
export function weekDayIndex(todayKey: string): number {
  return (keyToDate(todayKey).getDay() + 6) % 7;
}

/** Monday key of this week (old `weekKey`). */
export function lbWeekKey(todayKey: string): string {
  return mondayOf(todayKey);
}

/** "This week. 3 days left, resets Monday" (old `weekLine`). */
export function weekLine(todayKey: string): string {
  const l = 6 - weekDayIndex(todayKey);
  return (
    'This week. ' + (l === 0 ? 'Last day, resets Monday' : l + (l === 1 ? ' day' : ' days') + ' left, resets Monday')
  );
}

// ---------- scoring ----------

export interface ScoreCtx {
  data: AllData;
  todos: readonly Todo[] | undefined;
  /** WATER_TARGET_ML */
  goal: number;
  /** getWaterTotal(entries) from the water port. */
  waterTotal: (entries: Entry[]) => number;
}

const dayEntries = (data: AllData, k: string): Entry[] => (Array.isArray(data[k]) ? data[k] : []);

/** Medicines count only if any were logged in the last 14 days (today included). */
export function usesMeds(data: AllData, todayKey: string): boolean {
  for (let i = 0; i < 14; i++)
    if (dayEntries(data, shiftDateKey(todayKey, -i)).some((e) => e.cat === 'medicines')) return true;
  return false;
}

/** Day score out of 100. Parts not used are left out and the rest weighted to 100 (old `dayScore`). */
export function dayScore(k: string, meds: boolean, ctx: ScoreCtx): number {
  const e = dayEntries(ctx.data, k);
  const parts: [number, number][] = [];
  parts.push([30, Math.min(1, ctx.waterTotal(e) / Math.max(1, ctx.goal))]);
  const td = (ctx.todos || []).filter((x) => x && x.due === k);
  if (td.length) parts.push([25, td.filter((x) => x.done).length / td.length]);
  parts.push([15, Math.min(1, e.filter((x) => x.cat === 'food').length / 3)]);
  parts.push([15, e.some((x) => x.cat === 'sleep') ? 1 : 0]);
  if (meds) parts.push([15, e.some((x) => x.cat === 'medicines') ? 1 : 0]);
  let w = 0;
  let v = 0;
  parts.forEach((p) => {
    w += p[0];
    v += p[0] * p[1];
  });
  return Math.round((100 * v) / w);
}

export interface WeekScore {
  week: string;
  daily: number[];
  points: number;
  perfect: number;
}

/** Scores from Monday to today (old `weekScore`, also `window.__lbWeekScore`). */
export function weekScore(todayKey: string, ctx: ScoreCtx): WeekScore {
  const wk = lbWeekKey(todayKey);
  const meds = usesMeds(ctx.data, todayKey);
  const daily: number[] = [];
  const n = weekDayIndex(todayKey);
  for (let i = 0; i <= n; i++) daily.push(dayScore(shiftDateKey(wk, i), meds, ctx));
  const points = daily.reduce((a, b) => a + b, 0);
  return { week: wk, daily, points, perfect: daily.filter((d) => d >= LB_PERFECT_DAY).length };
}

/** Upload signature; the score is sent only when it changed (old `submitNow`). */
export function submitSig(w: WeekScore): string {
  return w.week + ':' + w.daily.join(',');
}

export function weekScoreNow(now: Date, ctx: ScoreCtx): WeekScore {
  return weekScore(getTodayKey(now), ctx);
}

// ---------- board ----------

export function myRank(rows: readonly LbRow[] | null | undefined): number | null {
  const m = (rows || []).filter((r) => r.is_me)[0];
  return m ? m.rank : null;
}

/** Toast when my rank went up after a reload, else null. */
export function movedUpToast(prev: number | null, now: number | null): string | null {
  return prev && now && now < prev ? 'You moved up to ' + now + ord(now) : null;
}
export const MOVED_UP_BUZZ: readonly number[] = [12, 40, 12];

/** Cache key: 'global' or 'g:<groupId>'. */
export function boardCacheKey(tab: 'global' | 'groups', gid: string | null): string {
  return tab === 'global' ? 'global' : 'g:' + gid;
}

export type LbCache = Record<string, { week: string; rows: LbRow[] } | undefined>;

/** Cached rows are used only for the current week. */
export function cachedRows(cache: LbCache | null, key: string, week: string): LbRow[] | null {
  const c = cache && cache[key];
  return c && c.week === week ? c.rows : null;
}

/** Error line under the board (old `loadBoard` catch). */
export function boardError(hadRows: boolean, message: string | undefined): string {
  if (hadRows) return 'No internet. Showing the last board you saw.';
  return (
    'Could not load the board. ' +
    (message || '') +
    (/function|does not exist|schema/i.test(message || '') ? ' (The leaderboard SQL has not been run yet.)' : '')
  );
}
export const SIGN_IN_TO_SEE_BOARD = 'Sign in to see the board.';
export const EMPTY_GLOBAL = 'Nobody on the global board yet. Be the first.';
export const EMPTY_GROUP = 'Nobody has scored yet this week.';

/** Hero line: "N points to pass X." / "You are leading by N points. Keep it going." (old `hero`). */
export function heroGap(rows: readonly LbRow[]): string | null {
  const me = rows.filter((r) => r.is_me)[0];
  if (!me) return null;
  const i = rows.indexOf(me);
  const above = i > 0 ? rows[i - 1] : null;
  const below = rows[i + 1] || null;
  if (me.rank === 1 && rows.length > 1)
    return 'You are leading by ' + Math.max(0, me.points - (below ? below.points : 0)) + ' points. Keep it going.';
  if (me.rank === 1) return 'You are the first one here. Invite a friend to compete.';
  // As in the old code, `above` is assumed to exist when my rank is not 1.
  const a = above as LbRow;
  return Math.max(1, a.points - me.points + 1) + ' points to pass ' + a.name + '.';
}

/** Podium (3+ people): order 2nd, 1st, 3rd with bar heights. */
export function podium(rows: readonly LbRow[]): { row: LbRow; place: 1 | 2 | 3; height: number }[] | null {
  if (rows.length < 3) return null;
  const H = { 1: 96, 2: 72, 3: 56 } as const;
  return [
    { row: rows[1], place: 2, height: H[2] },
    { row: rows[0], place: 1, height: H[1] },
    { row: rows[2], place: 3, height: H[3] },
  ];
}

/** Rows under the podium (all rows when fewer than 3). */
export function listRows(rows: readonly LbRow[]): LbRow[] {
  return rows.slice(rows.length >= 3 ? 3 : 0);
}

/** Seven mini bars: off days are 14% high, others max(14, score)% (old `bars` / hero spark). */
export function weekBars(
  daily: readonly (number | undefined)[] | null | undefined,
): { off: boolean; height: number }[] {
  const out: { off: boolean; height: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const v = daily && daily[i] !== undefined ? (daily[i] as number) : null;
    out.push({ off: v === null, height: v === null ? 14 : Math.max(14, v) });
  }
  return out;
}
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

/** How points work table. */
export const HOW_POINTS: readonly (readonly [string, number])[] = [
  ['Water goal', 30],
  ['To-dos due that day', 25],
  ['Food logged (3 meals)', 15],
  ['Sleep logged', 15],
  ['Medicines logged', 15],
];

// ---------- profile and groups ----------

/** Default nickname in the join form: your name, max 20 letters. */
export function defaultNick(name: string | undefined): string {
  return (name || '').trim().slice(0, 20);
}

/** "Shown as X" name. */
export function shownAs(me: LbMe): string {
  return me.member ? (me.anonymous ? 'Anonymous' : me.nickname) : '';
}

export const NICK_TOO_SHORT = 'Nickname needs 2 to 20 letters';
export const GROUP_NAME_TOO_SHORT = 'Give the group a name';
/** Parn's invite codes have 8 characters (Daily Log Next: 6). */
export const LB_CODE_LENGTH = 8;
export const CODE_TOO_SHORT = 'The code has 8 letters';

/** null when fine, else the toast. */
export function checkNick(nick: string): string | null {
  return nick.trim().length < 2 ? NICK_TOO_SHORT : null;
}
export function checkGroupName(name: string): string | null {
  return name.trim().length < 2 ? GROUP_NAME_TOO_SHORT : null;
}
/** Leaderboard join-with-code: needs 8 characters in Parn. */
export function checkGroupCode(code: string): string | null {
  return code.trim().length < LB_CODE_LENGTH ? CODE_TOO_SHORT : null;
}

/** Toast after a failed lb_join. */
export function joinErrorToast(message: string | undefined): string {
  return isMissingFn(message) ? 'Leaderboard SQL not run yet' : message || 'Something went wrong';
}
/** Toast after a failed lb_set_global(false). */
export function leaveGlobalErrorToast(message: string | undefined): string {
  return isMissingFn(message) ? 'Run the new leaderboard SQL first' : message || 'Something went wrong';
}

export const LB_TOASTS = {
  joined: 'You are on the leaderboard',
  left: 'You left the leaderboard',
  leftGlobal: 'You left the global board. Groups are not changed',
  onGlobal: 'You are on the global board',
  groupCreated: 'Group created. Share the code',
  joinedGroup: 'Joined the group',
  leftGroup: 'Left the group',
  tapAgain: 'Tap again',
} as const;

/** Two-tap confirm on "Leave global board" resets after 3 s. */
export const LB_SURE_RESET_MS = 3000;
