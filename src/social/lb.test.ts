import { createTestDb } from '../db/testDb';
import { addTodo, setTodoDone } from '../db/dailyLogs';
import type { RpcClient } from '../dln/social/rpc';
import { cachedMe, cleanCode, join, leave, loadBoard, myWeekScore, submitScore } from './lb';

type Call = [string, Record<string, unknown> | undefined];
function fakeClient(answers: Record<string, { data: unknown; error: { message: string } | null }> = {}) {
  const calls: Call[] = [];
  const c: RpcClient = {
    rpc(fn, args) {
      calls.push([fn, args]);
      return Promise.resolve(answers[fn] ?? { data: null, error: null });
    },
  };
  return { c, calls };
}

const U = 'u1';
// Friday 18 Dec 2026, so the week is Monday 14 Dec to today.
const TODAY = '2026-12-18';
const at = (key: string, hhmm: string) => new Date(`${key}T${hhmm}:00+05:30`).toISOString();

async function seed() {
  const db = await createTestDb();
  await db.run("INSERT INTO water_logs (id, user_id, drink_type, amount_ml, logged_at, created_at, updated_at) VALUES ('w1', ?, 'water', 2500, ?, 't', 't')", [U, at('2026-12-14', '10:00')]);
  const t = await addTodo(db, U, { title: 'Call home', due: 'today', id: 't1' }, new Date(at(TODAY, '15:00')));
  await setTodoDone(db, U, t.id, true, new Date(at(TODAY, '16:00')));
  return db;
}

describe('leaderboard store', () => {
  it('scores the week from Parn data: Monday to today, one score a day', async () => {
    const db = await seed();
    const w = await myWeekScore(db, U, TODAY);
    expect(w.week).toBe('2026-12-14');
    expect(w.daily).toHaveLength(5);
    // Monday: water goal met; no to-dos or medicines, so water 30 of 60 (water, food, sleep) -> 50.
    expect(w.daily[0]).toBe(50);
    // Friday: one to-do due and done -> 25 of 85 (water, to-dos, food, sleep) -> 29.
    expect(w.daily[4]).toBe(29);
    expect(w.points).toBe(w.daily.reduce((a, b) => a + b, 0));
  });

  it('sends the score only for members and only when it changed', async () => {
    const db = await seed();
    const { c, calls } = fakeClient();
    expect(await submitScore(c, db, U, TODAY, { member: false })).toBe(false);
    const me = { member: true as const, nickname: 'Asha', anonymous: false, in_global: true };
    expect(await submitScore(c, db, U, TODAY, me)).toBe(true);
    expect(await submitScore(c, db, U, TODAY, me)).toBe(false);
    expect(calls.map((x) => x[0])).toEqual(['lb_submit']);
    expect(calls[0][1]).toMatchObject({ p_week: '2026-12-14' });
  });

  it('keeps the board for this week, shows it offline and notices a move up', async () => {
    const db = await seed();
    const me = { member: true as const, nickname: 'Asha', anonymous: false, in_global: true };
    const row = (rank: number, is_me = false) => ({ rank, name: is_me ? 'Asha' : 'Ravi', anon: false, points: 100 - rank, daily: null, perfect: 0, is_me });
    const first = fakeClient({ lb_global: { data: [row(1), row(2, true)], error: null } });
    const a = await loadBoard(first.c, db, U, TODAY, me, 'global', null);
    expect(a.rows).toHaveLength(2);
    const up = fakeClient({ lb_global: { data: [row(1, true), row(2)], error: null } });
    const b = await loadBoard(up.c, db, U, TODAY, me, 'global', null);
    expect(b.movedUpTo).toBe(1);
    const off = fakeClient({ lb_global: { data: null, error: { message: 'Failed to fetch' } } });
    const c2 = await loadBoard(off.c, db, U, TODAY, me, 'global', null);
    expect(c2.fromCache).toBe(true);
    expect(c2.rows?.[0].is_me).toBe(true);
    // Next week the old board is not shown.
    const d = await loadBoard(off.c, db, U, '2026-12-21', me, 'global', null);
    expect(d.rows).toBeNull();
    expect(d.error).toBe('Failed to fetch');
  });

  it('joins and leaves, keeping what the server said on the phone', async () => {
    const db = await createTestDb();
    const { c, calls } = fakeClient();
    const r = await join(c, db, U, '  Asha ', true, false);
    expect(r.ok).toBe(true);
    expect(calls[0]).toEqual(['lb_join', { p_nick: 'Asha', p_anon: true, p_global: false }]);
    expect(await cachedMe(db, U)).toEqual({ member: true, nickname: 'Asha', anonymous: true, in_global: false });
    await leave(c, db, U);
    expect(await cachedMe(db, U)).toEqual({ member: false });
  });

  it('says when the leaderboard SQL is missing', async () => {
    const db = await createTestDb();
    const { c } = fakeClient({ lb_join: { data: null, error: { message: 'Could not find the function public.lb_join' } } });
    const r = await join(c, db, U, 'Asha', false, true);
    expect(r).toMatchObject({ ok: false, missing: true });
  });

  it('cleans pasted invite codes', () => {
    expect(cleanCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(cleanCode('ABCD2345XYZ')).toBe('ABCD2345');
  });
});
