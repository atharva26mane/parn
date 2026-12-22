// The friends leaderboard for Parn (Daily Log Next features/friends/lbStore.ts). The rules come from
// src/dln/social; this file reads Parn's data, keeps the last board on the phone and talks to the lb_* functions
// of migration 0016. Every call takes the user from the signed-in session on the server (auth.uid()).
import type { Db } from '../db/types';
import { getSetting, setSetting } from '../db/profile';
import { getDailyGoal } from '../db/water';
import { loadDiary } from '../db/diary';
import { getWaterTotal } from '../dln/history/water';
import type { Todo } from '../dln/storage/types';
import { mondayOf, shiftDateKey } from '../dln/time/day';
import {
  boardCacheKey,
  cachedRows,
  myRank,
  submitSig,
  weekScore,
  type LbCache,
  type ScoreCtx,
  type WeekScore,
} from '../dln/social/leaderboard';
import {
  isMissingFn,
  lbCreateGroup,
  lbGlobal,
  lbGroupBoard,
  lbGroupPeek,
  lbJoin,
  lbJoinGroup,
  lbLeave,
  lbLeaveGroup,
  lbMe,
  lbMyGroups,
  lbSetGlobal,
  lbSubmit,
  type LbGroup,
  type LbMe,
  type LbPeek,
  type LbRow,
  type RpcClient,
} from '../dln/social/rpc';

export type { LbGroup, LbMe, LbPeek, LbRow, RpcClient };

const meKey = (u: string) => `lb.me:${u}`;
const cacheKey = (u: string) => `lb.cache:${u}`;
const sigKey = (u: string) => `lb.sig:${u}`;

async function readJson<T>(db: Db, key: string): Promise<T | null> {
  try {
    return JSON.parse((await getSetting(db, key)) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
const writeJson = (db: Db, key: string, v: unknown) => setSetting(db, key, JSON.stringify(v));

/** What the server said about me last time (works offline). */
export async function cachedMe(db: Db, userId: string): Promise<LbMe> {
  return (await readJson<LbMe>(db, meKey(userId))) ?? { member: false };
}
export async function cachedBoards(db: Db, userId: string): Promise<LbCache> {
  return (await readJson<LbCache>(db, cacheKey(userId))) ?? {};
}

/** This week's score from Parn's records: Monday to today, medicines counted only if any were logged in 14 days. */
export async function myWeekScore(db: Db, userId: string, today: string): Promise<WeekScore> {
  const monday = mondayOf(today);
  const from = shiftDateKey(today, -13) < monday ? shiftDateKey(today, -13) : monday;
  const [data, goal, rows] = await Promise.all([
    loadDiary(db, userId, from, today),
    getDailyGoal(db, userId),
    db.all<{ id: string; title: string; due_day_key: string; done: number }>(
      'SELECT id, title, due_day_key, done FROM todos WHERE user_id = ? AND deleted_at IS NULL AND due_day_key >= ? AND due_day_key <= ?',
      [userId, monday, today],
    ),
  ]);
  const todos: Todo[] = rows.map((r) => ({ id: r.id, text: r.title, when: 'today', due: r.due_day_key, time: '', done: !!r.done, created: 0 }));
  const ctx: ScoreCtx = { data, todos, goal, waterTotal: getWaterTotal };
  return weekScore(today, ctx);
}

export type LbResult<T> = { ok: true; data: T } | { ok: false; error: string; missing: boolean };
function fail<T>(message: string | undefined): LbResult<T> {
  return { ok: false, error: message || '', missing: isMissingFn(message) };
}
async function guard<T>(run: () => Promise<{ data: T | null; error: { message?: string } | null }>): Promise<LbResult<T | null>> {
  try {
    const r = await run();
    return r.error ? fail(r.error.message) : { ok: true, data: r.data };
  } catch (e) {
    return fail((e as { message?: string } | null)?.message ?? 'offline');
  }
}

export async function loadMe(c: RpcClient, db: Db, userId: string): Promise<LbMe> {
  const r = await guard(() => lbMe(c));
  if (r.ok && r.data) {
    await writeJson(db, meKey(userId), r.data);
    return r.data;
  }
  return cachedMe(db, userId);
}

/** Sends this week's score when it changed since the last send. Does nothing for people not on the board. */
export async function submitScore(c: RpcClient, db: Db, userId: string, today: string, me: LbMe): Promise<boolean> {
  if (!me.member) return false;
  const w = await myWeekScore(db, userId, today);
  const sig = submitSig(w);
  if ((await getSetting(db, sigKey(userId))) === sig) return false;
  const r = await guard(() => lbSubmit(c, w.week, w.points, w.daily, w.perfect));
  if (!r.ok) return false;
  await setSetting(db, sigKey(userId), sig);
  return true;
}

export type BoardLoad = { rows: LbRow[] | null; fromCache: boolean; error: string | null; missing: boolean; movedUpTo: number | null };

/** The board for a tab: last week's cache is never shown; my score goes up first, then the board comes down. */
export async function loadBoard(c: RpcClient, db: Db, userId: string, today: string, me: LbMe, tab: 'global' | 'groups', gid: string | null): Promise<BoardLoad> {
  const week = mondayOf(today);
  const key = boardCacheKey(tab, gid);
  const cache = await cachedBoards(db, userId);
  const old = cachedRows(cache, key, week);
  await submitScore(c, db, userId, today, me);
  const r = tab === 'global' ? await guard(() => lbGlobal(c, week)) : await guard(() => lbGroupBoard(c, gid as string, week));
  if (!r.ok) return { rows: old, fromCache: !!old, error: r.error, missing: r.missing, movedUpTo: null };
  const rows = r.data ?? [];
  cache[key] = { week, rows };
  await writeJson(db, cacheKey(userId), cache);
  const before = myRank(old);
  const now = myRank(rows);
  return { rows, fromCache: false, error: null, missing: false, movedUpTo: before && now && now < before ? now : null };
}

export async function loadGroups(c: RpcClient): Promise<LbGroup[]> {
  const r = await guard(() => lbMyGroups(c));
  return r.ok ? r.data ?? [] : [];
}

export async function join(c: RpcClient, db: Db, userId: string, nick: string, anon: boolean, global: boolean): Promise<LbResult<LbMe>> {
  const r = await guard(() => lbJoin(c, nick.trim(), anon, global));
  if (!r.ok) return r;
  await setSetting(db, sigKey(userId), '');
  const me: LbMe = { member: true, nickname: nick.trim(), anonymous: anon, in_global: global };
  await writeJson(db, meKey(userId), me);
  return { ok: true, data: me };
}

/** Leaves the leaderboard and every group; the server deletes my rows. */
export async function leave(c: RpcClient, db: Db, userId: string): Promise<LbResult<null>> {
  const r = await guard(() => lbLeave(c));
  if (!r.ok) return r;
  await writeJson(db, meKey(userId), { member: false });
  await writeJson(db, cacheKey(userId), {});
  await setSetting(db, sigKey(userId), '');
  return { ok: true, data: null };
}

export async function setGlobal(c: RpcClient, db: Db, userId: string, me: LbMe, on: boolean): Promise<LbResult<LbMe>> {
  const r = await guard(() => lbSetGlobal(c, on));
  if (!r.ok) return r;
  const next: LbMe = me.member ? { ...me, in_global: on } : me;
  await writeJson(db, meKey(userId), next);
  return { ok: true, data: next };
}

const firstGroup = (r: LbResult<LbGroup[] | null>): LbResult<LbGroup> =>
  !r.ok ? r : r.data && r.data[0] ? { ok: true, data: r.data[0] } : fail('Something went wrong');

export const createGroup = async (c: RpcClient, name: string) => firstGroup(await guard(() => lbCreateGroup(c, name.trim())));
export const joinGroup = async (c: RpcClient, code: string) => firstGroup(await guard(() => lbJoinGroup(c, cleanCode(code))));
export const leaveGroup = (c: RpcClient, gid: string) => guard(() => lbLeaveGroup(c, gid));
export async function peekGroup(c: RpcClient, code: string): Promise<LbResult<LbPeek | null>> {
  const r = await guard(() => lbGroupPeek(c, cleanCode(code)));
  return r.ok ? { ok: true, data: r.data?.[0] ?? null } : r;
}

/** Invite codes: capitals and digits only, as typed or pasted ("abcd-2345" -> "ABCD2345"). */
export function cleanCode(s: string): string {
  return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}
