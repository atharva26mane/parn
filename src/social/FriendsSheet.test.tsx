import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import type { RpcClient } from '../dln/social/rpc';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { FriendsSheet } from './FriendsSheet';
import { FriendsCard } from './FriendsCard';
import { inviteLink, joinCodeOf } from './inviteLink';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
let mockDb: Db;
jest.mock('../db', () => ({ getDb: async () => mockDb }));

const TODAY = '2026-12-18';
const row = (rank: number, name: string, is_me = false, points = 300 - rank * 40) => ({ rank, name, anon: false, points, daily: [60, 60], perfect: 0, is_me });

function server() {
  const calls: string[] = [];
  let member = false;
  const groups: { id: string; name: string; code: string; members: number }[] = [];
  const c: RpcClient = {
    rpc(fn, args) {
      calls.push(fn);
      const ok = (data: unknown) => Promise.resolve({ data, error: null });
      switch (fn) {
        case 'lb_me':
          return ok(member ? { member: true, nickname: 'Asha', anonymous: false, in_global: true } : { member: false });
        case 'lb_join':
          member = true;
          return ok(null);
        case 'lb_global':
          return ok([row(1, 'Ravi'), row(2, 'Asha', true), row(3, 'Meena'), row(4, 'Dev')]);
        case 'lb_my_groups':
          return ok(groups);
        case 'lb_create_group':
          groups.push({ id: 'g1', name: String(args?.p_name), code: 'ABCD2345', members: 1 });
          return ok([groups[0]]);
        case 'lb_group_board':
          return ok([row(1, 'Asha', true)]);
        default:
          return ok(null);
      }
    },
  };
  return { c, calls };
}

const wrap = (node: React.ReactNode) => (
  <GestureHandlerRootView>
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>{node}</ToastProvider>
      </ThemeProvider>
    </MotionProvider>
  </GestureHandlerRootView>
);

beforeEach(async () => {
  mockDb = await createTestDb();
});

it('joins with a nickname, then shows my place, the gap, the top three and the rest', async () => {
  const { c, calls } = server();
  await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} />));
  await fireEvent.changeText(await screen.findByTestId('friends-nick'), 'A');
  await fireEvent.press(screen.getByTestId('friends-save'));
  expect(await screen.findByText('Nickname needs 2 to 20 letters')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('friends-nick'), 'Asha');
  await fireEvent.press(screen.getByTestId('friends-save'));
  expect(await screen.findByTestId('friends-hero')).toBeTruthy();
  expect(calls).toEqual(expect.arrayContaining(['lb_join', 'lb_submit', 'lb_global']));
  expect(screen.getByLabelText('Number 2')).toBeTruthy();
  expect(screen.getByText('nd')).toBeTruthy();
  expect(screen.getByText('41 points to pass Ravi.')).toBeTruthy();
  expect(screen.getByTestId('friends-podium')).toBeTruthy();
  expect(screen.getByText('Asha (you)')).toBeTruthy();
  expect(screen.getByText('Leaderboard')).toBeTruthy();
  expect(screen.getByText('Dev')).toBeTruthy();
  expect(screen.getByText('Shown as Asha on the global board.')).toBeTruthy();
});

it('makes a group and shares its code', async () => {
  const { c } = server();
  await c.rpc('lb_join', {});
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} />));
  await fireEvent.press(await screen.findByText('Groups'));
  expect(await screen.findByText('Your own league')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('friends-no-groups-new'));
  await fireEvent.changeText(screen.getByTestId('friends-group-name'), 'Hub');
  await fireEvent.press(screen.getByTestId('friends-group-name-go'));
  expect(await screen.findByText('1 person · code ABCD2345')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('friends-invite'));
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('ABCD2345') });
  share.mockRestore();
});

it('asks for a second tap before leaving the global board', async () => {
  const { c, calls } = server();
  await c.rpc('lb_join', {});
  await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} />));
  await fireEvent.press(await screen.findByText('Leave global board'));
  expect(calls).not.toContain('lb_set_global');
  await fireEvent.press(screen.getByText('Tap again'));
  await waitFor(() => expect(calls).toContain('lb_set_global'));
  expect(await screen.findByText('Shown as Asha. Hidden from the global board.')).toBeTruthy();
});

it('the Home line shows my points, then my place from the kept board, and opens the board', async () => {
  const onOpen = jest.fn();
  const first = await render(wrap(<FriendsCard userId="u1" today={TODAY} onOpen={onOpen} />));
  expect(await screen.findByText(/points this week$/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-friends'));
  expect(onOpen).toHaveBeenCalled();
  first.unmount();
  await new Promise((r) => setTimeout(r, 50));
  const { c } = server();
  await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} />));
  await fireEvent.changeText(await screen.findByTestId('friends-nick'), 'Asha');
  await fireEvent.press(screen.getByTestId('friends-save'));
  await screen.findByTestId('friends-hero');
  await render(wrap(<FriendsCard userId="u1" today={TODAY} onOpen={onOpen} />));
  expect(await screen.findByText(/points this week · 2nd$/)).toBeTruthy();
  expect(screen.getByLabelText(/^Friends leaderboard: \d+ points this week, 2nd$/)).toBeTruthy();
});

describe('invites', () => {
  it('reads the code from an invite link only', () => {
    expect(joinCodeOf('parn://join?code=abcd2345')).toBe('ABCD2345');
    expect(joinCodeOf('parn://join/ABCD-2345')).toBe('ABCD2345');
    expect(joinCodeOf('parn://join?code=ABC')).toBeNull();
    expect(joinCodeOf('parn://widget/open')).toBeNull();
    expect(joinCodeOf('https://example.com/join?code=ABCD2345')).toBeNull();
    expect(inviteLink('abcd-2345')).toBe('parn://join?code=ABCD2345');
  });

  it('someone new joins only the invited group, with a nickname', async () => {
    const calls: [string, Record<string, unknown> | undefined][] = [];
    let member = false;
    const c: RpcClient = {
      rpc(fn, args) {
        calls.push([fn, args]);
        const ok = (data: unknown) => Promise.resolve({ data, error: null });
        if (fn === 'lb_me') return ok(member ? { member: true, nickname: 'Asha', anonymous: false, in_global: false } : { member: false });
        if (fn === 'lb_group_peek') return ok([{ id: 'g1', name: 'Hub', code: 'ABCD2345', members: 3, inviter: 'Ravi', joined: false, is_full: false }]);
        if (fn === 'lb_join') { member = true; return ok(null); }
        if (fn === 'lb_join_group') return ok([{ id: 'g1', name: 'Hub', code: 'ABCD2345', members: 4 }]);
        if (fn === 'lb_my_groups') return ok(member ? [{ id: 'g1', name: 'Hub', code: 'ABCD2345', members: 4 }] : []);
        if (fn === 'lb_group_board') return ok([row(1, 'Asha', true)]);
        return ok(null);
      },
    };
    await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} joinCode="ABCD2345" />));
    expect(await screen.findByText('Ravi invited you to Hub')).toBeTruthy();
    expect(screen.getByText('3 members · weekly leaderboard')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('friends-invite-nick'), 'Asha');
    await fireEvent.press(screen.getByTestId('friends-invite-join'));
    expect(await screen.findByText('4 people · code ABCD2345')).toBeTruthy();
    expect(calls.find((x) => x[0] === 'lb_join')?.[1]).toEqual({ p_nick: 'Asha', p_anon: false, p_global: false });
    expect(calls.map((x) => x[0])).toContain('lb_join_group');
  });

  it('a bad code says so and offers Not now', async () => {
    const c: RpcClient = { rpc: (fn) => Promise.resolve({ data: fn === 'lb_me' ? { member: false } : [], error: null }) };
    await render(wrap(<FriendsSheet visible onClose={jest.fn()} userId="u1" today={TODAY} client={c} joinCode="ZZZZ9999" />));
    expect(await screen.findByText('The code ZZZZ9999 was not found. Ask your friend for a new link.')).toBeTruthy();
    expect(screen.queryByTestId('friends-invite-join')).toBeNull();
    await fireEvent.press(screen.getByTestId('friends-invite-skip'));
    expect(await screen.findByTestId('friends-join')).toBeTruthy();
  });
});
