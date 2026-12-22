// Ported from Daily Log Next tests/unit/social.test.ts (leaderboard, rpc and invite parts; Snippets are left out of Parn).
import * as rpc from '../social/rpc';
import type { RpcClient, LbRow } from '../social/rpc';
import {
  ord,
  avatarOf,
  weekDayIndex,
  weekLine,
  dayScore,
  weekScore,
  usesMeds,
  submitSig,
  myRank,
  movedUpToast,
  boardCacheKey,
  cachedRows,
  boardError,
  heroGap,
  podium,
  listRows,
  weekBars,
  defaultNick,
  shownAs,
  checkNick,
  checkGroupName,
  checkGroupCode,
  joinErrorToast,
  leaveGlobalErrorToast,
} from '../social/leaderboard';
import type { ScoreCtx } from '../social/leaderboard';
import { inviteSheet, inviteMeta, inviteJoinError } from '../social/invite';
import type { Entry } from '../storage/types';

const e = (cat: string, text: string, time = '09:00'): Entry => ({
  id: cat + text + time,
  text,
  cat,
  time,
  createdAt: 1,
});
const wt = (es: Entry[]) =>
  es.filter((x) => x.cat === 'water').reduce((s, x) => s + (+(x.text.match(/(\d+)\s*ml/) || [0, 0])[1] || 0), 0);

function fakeClient(result: { data: unknown; error: rpc.RpcError | null } = { data: null, error: null }) {
  const calls: [string, Record<string, unknown> | undefined][] = [];
  const c: RpcClient = {
    rpc(fn, args) {
      calls.push([fn, args]);
      return Promise.resolve(result);
    },
  };
  return { c, calls };
}

describe('rpc wrappers', () => {
  it('send the old argument names', async () => {
    const { c, calls } = fakeClient();
    await rpc.lbMe(c);
    await rpc.lbJoin(c, 'Ravi', true, false);
    await rpc.lbSubmit(c, '2026-12-07', 120, [60, 60], 0);
    await rpc.lbGlobal(c, '2026-12-07');
    await rpc.lbGroupBoard(c, 'g1', '2026-12-07');
    await rpc.lbCreateGroup(c, 'Hub');
    await rpc.lbJoinGroup(c, 'ABC123');
    await rpc.lbLeaveGroup(c, 'g1');
    await rpc.lbSetGlobal(c, false);
    await rpc.lbGroupPeek(c, 'ABC123');
    expect(calls).toEqual([
      ['lb_me', undefined],
      ['lb_join', { p_nick: 'Ravi', p_anon: true, p_global: false }],
      ['lb_submit', { p_week: '2026-12-07', p_points: 120, p_daily: [60, 60], p_perfect: 0 }],
      ['lb_global', { p_week: '2026-12-07' }],
      ['lb_group_board', { p_group: 'g1', p_week: '2026-12-07' }],
      ['lb_create_group', { p_name: 'Hub' }],
      ['lb_join_group', { p_code: 'ABC123' }],
      ['lb_leave_group', { p_group: 'g1' }],
      ['lb_set_global', { p_global: false }],
      ['lb_group_peek', { p_code: 'ABC123' }],
    ]);
  });
  it('pass data and error through', async () => {
    const { c } = fakeClient({ data: undefined, error: { message: 'function lb_me does not exist' } });
    const r = await rpc.lbMe(c);
    expect(r.data).toBeNull();
    expect(rpc.isMissingFn(r.error!.message)).toBe(true);
    expect(rpc.errMsg(null)).toBe('Something went wrong');
    expect(rpc.errMsg({ message: 'x' })).toBe('x');
  });
});

describe('leaderboard', () => {
  it('ordinals and avatars', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((n) => n + ord(n)).join()).toBe(
      '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,23rd,101st,111th',
    );
    expect(avatarOf({ anon: true, name: 'x' })).toEqual({ anon: true });
    const a = avatarOf({ anon: false, name: ' ravi ' });
    expect(a).toMatchObject({ anon: false, letter: 'R' });
    expect(avatarOf({ anon: false, name: 'ravi' })).toEqual(a);
  });

  it('week line', () => {
    expect(weekDayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekLine('2026-12-07')).toBe('This week. 6 days left, resets Monday');
    expect(weekLine('2026-12-12')).toBe('This week. 1 day left, resets Monday');
    expect(weekLine('2026-12-13')).toBe('This week. Last day, resets Monday');
  });

  it('day score weights the parts in use', () => {
    const data = {
      '2026-12-07': [
        e('water', 'water 2500ml'),
        e('food', 'a'),
        e('food', 'b'),
        e('food', 'c'),
        e('sleep', 'slept 23:00'),
      ],
      '2026-12-08': [e('water', 'water 1250ml'), e('food', 'a')],
    };
    const ctx: ScoreCtx = { data, todos: [], goal: 2500, waterTotal: wt };
    expect(dayScore('2026-12-07', false, ctx)).toBe(100);
    // (30*0.5 + 15*(1/3)) / 60 = 20/60
    expect(dayScore('2026-12-08', false, ctx)).toBe(33);
    // with medicines on and none logged: 100*60/75 = 80
    expect(dayScore('2026-12-07', true, ctx)).toBe(80);
    // to-dos due that day
    const ctx2: ScoreCtx = {
      ...ctx,
      todos: [
        { id: '1', text: 'a', when: 'today', due: '2026-12-08', time: '', done: true, created: 1 },
        { id: '2', text: 'b', when: 'today', due: '2026-12-08', time: '', done: false, created: 1 },
      ],
    };
    // (15 + 12.5 + 5) / 85
    expect(dayScore('2026-12-08', false, ctx2)).toBe(38);
    expect(usesMeds({ '2026-11-25': [e('medicines', 'pill')] }, '2026-12-08')).toBe(true);
    expect(usesMeds({ '2026-11-24': [e('medicines', 'pill')] }, '2026-12-08')).toBe(false);
  });

  it('week score from Monday to today', () => {
    const data = {
      '2026-12-07': [e('water', 'water 2500ml'), e('food', 'a'), e('food', 'b'), e('food', 'c'), e('sleep', 's')],
    };
    const w = weekScore('2026-12-09', { data, todos: [], goal: 2500, waterTotal: wt });
    expect(w).toEqual({ week: '2026-12-07', daily: [100, 0, 0], points: 100, perfect: 1 });
    expect(submitSig(w)).toBe('2026-12-07:100,0,0');
  });

  const row = (o: Partial<LbRow>): LbRow => ({
    rank: 1,
    name: 'A',
    anon: false,
    points: 100,
    daily: null,
    perfect: 0,
    is_me: false,
    ...o,
  });
  it('board helpers', () => {
    const rows = [
      row({ rank: 1, name: 'A', points: 300 }),
      row({ rank: 2, name: 'B', points: 250, is_me: true }),
      row({ rank: 3, name: 'C', points: 100 }),
    ];
    expect(myRank(rows)).toBe(2);
    expect(myRank(null)).toBeNull();
    expect(movedUpToast(3, 2)).toBe('You moved up to 2nd');
    expect(movedUpToast(2, 2)).toBeNull();
    expect(movedUpToast(null, 2)).toBeNull();
    expect(heroGap(rows)).toBe('51 points to pass A.');
    expect(heroGap([row({ is_me: true, points: 300 }), row({ rank: 2, points: 250 })])).toBe(
      'You are leading by 50 points. Keep it going.',
    );
    expect(heroGap([row({ is_me: true })])).toBe('You are the first one here. Invite a friend to compete.');
    expect(heroGap([row({})])).toBeNull();
    expect(podium(rows)!.map((p) => p.place)).toEqual([2, 1, 3]);
    expect(podium(rows.slice(0, 2))).toBeNull();
    expect(listRows(rows)).toEqual([]);
    expect(listRows(rows.slice(0, 2)).length).toBe(2);
    expect(weekBars([5, 50]).map((b) => b.height)).toEqual([14, 50, 14, 14, 14, 14, 14]);
    expect(weekBars(null)[0].off).toBe(true);
  });

  it('cache and errors', () => {
    expect(boardCacheKey('global', null)).toBe('global');
    expect(boardCacheKey('groups', 'x')).toBe('g:x');
    const cache = { global: { week: '2026-12-07', rows: [row({})] } };
    expect(cachedRows(cache, 'global', '2026-12-07')!.length).toBe(1);
    expect(cachedRows(cache, 'global', '2026-11-30')).toBeNull();
    expect(boardError(true, 'x')).toBe('No internet. Showing the last board you saw.');
    expect(boardError(false, 'function lb_global does not exist')).toBe(
      'Could not load the board. function lb_global does not exist (The leaderboard SQL has not been run yet.)',
    );
  });

  it('names and checks', () => {
    expect(defaultNick('  Ravi Kumar Singh the Third  ')).toBe('Ravi Kumar Singh the');
    expect(shownAs({ member: true, nickname: 'R', anonymous: true, in_global: true })).toBe('Anonymous');
    expect(shownAs({ member: false })).toBe('');
    expect(checkNick(' a ')).toBe('Nickname needs 2 to 20 letters');
    expect(checkNick('ab')).toBeNull();
    expect(checkGroupName('a')).toBe('Give the group a name');
    expect(checkGroupCode('ABCD234')).toBe('The code has 8 letters');
    expect(checkGroupCode('ABCD2345')).toBeNull();
    expect(joinErrorToast('function x does not exist')).toBe('Leaderboard SQL not run yet');
    expect(joinErrorToast(undefined)).toBe('Something went wrong');
    expect(leaveGlobalErrorToast('does not exist')).toBe('Run the new leaderboard SQL first');
  });
});

describe('invite sheet', () => {
  const peek = (o: Partial<rpc.LbPeek> = {}): rpc.LbPeek => ({
    id: 'g1',
    name: 'Hub',
    code: 'ABC123',
    members: 3,
    inviter: 'Ravi',
    joined: false,
    is_full: false,
    ...o,
  });
  const base = { code: 'ABC123', signedIn: true, approved: true, me: null, name: ' Asha Rao ' };
  it('states', () => {
    expect(inviteSheet({ ...base, signedIn: false, peek: null }).title).toBe('Sign in to see this invite');
    expect(inviteSheet({ ...base, approved: false, peek: null }).title).toBe('Waiting for approval');
    expect(
      inviteSheet({ ...base, peek: { data: null, error: { message: 'function lb_group_peek does not exist' } } }),
    ).toMatchObject({
      kind: 'error',
      text: 'The leaderboard SQL has not been updated yet.',
    });
    expect(inviteSheet({ ...base, peek: { data: null, error: {} } })).toMatchObject({ text: 'Try again in a moment.' });
    expect(inviteSheet({ ...base, peek: { data: [], error: null } })).toMatchObject({
      kind: 'invalid',
      text: 'The group code ABC123 was not found. Ask your friend for a new link.',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek({ joined: true })], error: null } })).toMatchObject({
      kind: 'joined',
      title: 'You are already in Hub',
      meta: '3 members · weekly leaderboard',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek({ is_full: true })], error: null } })).toMatchObject({
      title: 'Hub is full',
    });
    expect(inviteSheet({ ...base, peek: { data: [peek()], error: null } })).toEqual({
      kind: 'ask',
      title: 'Ravi invited you to Hub',
      meta: '3 members · weekly leaderboard',
      code: 'ABC123',
      joinAs: null,
      nickPrefill: 'Asha Rao',
    });
    expect(
      inviteSheet({
        ...base,
        me: { member: true, nickname: 'Asha', anonymous: false, in_global: true },
        peek: { data: [peek()], error: null },
      }),
    ).toMatchObject({ joinAs: 'Asha', nickPrefill: null });
    expect(inviteMeta(1)).toBe('1 member · weekly leaderboard');
    expect(inviteJoinError('offline')).toBe('Could not join. Try again');
    expect(inviteJoinError({})).toBe('Could not join');
    expect(inviteJoinError({ message: 'Group is full' })).toBe('Group is full');
  });
});
