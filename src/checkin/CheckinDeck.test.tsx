import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { saveProfile } from '../db/profile';
import { getSlots, getSnooze, markSlot } from '../home/prefs';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { CheckinDeck, type DeckRequest } from './CheckinDeck';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
jest.mock('@react-native-community/datetimepicker', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return ({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) => createElement(Pressable, { testID: 'time-picker', onPress: () => onChange({ type: 'set' }, new Date(2026, 11, 13, 9, 0)) });
});

const U = 'user-a';
const DAY = '2026-12-13';
const theme = buildTheme({ name: 'forest', dark: false });
const at = (h: number, m = 0) => jest.useFakeTimers({ now: new Date(2026, 11, 13, h, m), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
const show = (request: DeckRequest, onClosed = jest.fn()) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <CheckinDeck request={request} userId={U} onClosed={onClosed} />
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
const slow = { timeout: 3000 };

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '06:30', sleep_time: '23:00', name: 'Asha Rao' });
});
afterEach(() => jest.useRealTimers());

describe('check-in cards', () => {
  it('after waking: a face goes on by itself, Skip moves on, and Later snoozes the check-in', async () => {
    at(7);
    const onClosed = jest.fn();
    await show({ slot: null, force: true, n: 1 }, onClosed);
    expect(await screen.findByTestId('deck-card-sleep')).toBeTruthy();
    expect(screen.getByText('Swipe a card to skip it')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-face-1'));
    expect(await screen.findByTestId('deck-card-recovery', {}, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-skip'));
    expect(await screen.findByTestId('deck-card-wakeups', {}, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-later'));
    await waitFor(() => expect(onClosed).toHaveBeenCalled(), slow);
    await waitFor(async () => expect(await getSnooze(mockDb, U)).toMatchObject({ day: DAY, slot: 'wake' }));
    expect((await getSlots(mockDb, U, DAY)).done.wake).toBeFalsy();
  });

  it('before lunch: a skipped breakfast, the meal time and how you feel; Finish saves and the last card closes', async () => {
    at(12, 30);
    await markSlot(mockDb, U, DAY, 'wake');
    const onClosed = jest.fn();
    await show({ slot: null, force: false, n: 1 }, onClosed);
    expect(await screen.findByTestId('deck-card-food_breakfast')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-qty-skipped'));
    expect(await screen.findByTestId('deck-card-time_lunch', {}, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-mealtime-0'));
    expect(await screen.findByTestId('deck-card-signals', {}, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('deck-sig-fine'));
    await fireEvent.press(screen.getByTestId('deck-next'));
    expect(await screen.findByTestId('deck-card-done', {}, slow)).toBeTruthy();
    expect(screen.getByText('Noted: you skipped breakfast.')).toBeTruthy();
    await waitFor(async () => expect((await getSlots(mockDb, U, DAY)).done.lunch).toBe(true));
    await fireEvent.press(screen.getByTestId('deck-done'));
    await waitFor(() => expect(onClosed).toHaveBeenCalled(), slow);
  });

  it('closes at once when there is no check-in to show', async () => {
    at(10, 30);
    await markSlot(mockDb, U, DAY, 'wake');
    const onClosed = jest.fn();
    await show({ slot: null, force: false, n: 1 }, onClosed);
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
    expect(screen.queryByTestId('checkin-deck')).toBeNull();
  });
});
