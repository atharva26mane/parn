import { setAiOn } from '../ai/aiPrefs';
import type { Invoke } from '../ai/client';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { saveProfile } from '../db/profile';
import { getCheckIn, reopenCheckIn } from '../db/checkins';
import { getSleepRecord } from '../db/wellbeing';
import { todayKey } from '../checkin/logic';
import { welcomeOpen } from '../welcome/rules';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { WelcomeScreen } from './WelcomeScreen';

let mockDb: Db;
let mockPicked = new Date(2026, 11, 13, 23, 30);
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
// The system time picker: one press picks mockPicked.
jest.mock('@react-native-community/datetimepicker', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return ({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) => createElement(Pressable, { testID: 'time-picker', onPress: () => onChange({ type: 'set' }, mockPicked) });
});

const U = 'user-a';
const NOW = new Date(2026, 11, 13, 8, 0);
const theme = buildTheme({ name: 'forest', dark: false });
const show = (props: { startAt?: 1 | 2 | 3; onClose?: () => void; onSaved?: (s: unknown[], k: string) => void; invoke?: Invoke } = {}) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <WelcomeScreen visible userId={U} name="Asha Rao" startAt={props.startAt} onClose={props.onClose ?? jest.fn()} onSaved={props.onSaved} invoke={props.invoke} />
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
  mockDb = await createTestDb();
  mockPicked = new Date(2026, 11, 13, 23, 30);
  await saveProfile(mockDb, U, { wake_time: '06:30', sleep_time: '23:00' });
});
afterEach(() => jest.useRealTimers());

describe('morning welcome', () => {
  it('swaps in the AI line of the day when AI help is on', async () => {
    await setAiOn(mockDb, U, true);
    const invoke: Invoke = async () => ({ data: { text: 'Good morning. A gentle start is all you need today.' }, error: null });
    await show({ invoke });
    expect(await screen.findByText('Good morning. A gentle start is all you need today.')).toBeTruthy();
  });

  it('goes message, sleep face, night; Save keeps a sleep record, finishes the day and closes after the tick', async () => {
    const onClose = jest.fn();
    const onSaved = jest.fn();
    await show({ onClose, onSaved });
    expect(await screen.findByText(/Asha/)).toBeTruthy();
    expect(screen.queryByText(/Rao/)).toBeNull();
    await fireEvent.press(screen.getByTestId('welcome-continue'));
    expect(await screen.findByTestId('welcome-sleep')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('welcome-next'));
    expect(await screen.findByText('Your night')).toBeTruthy();
    expect(screen.getByText('06:30')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('welcome-bed'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    expect(screen.getByText('23:30')).toBeTruthy();
    expect(screen.getByText('7h')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('welcome-save'));
    expect(await screen.findByTestId('welcome-saved')).toBeTruthy();
    expect(screen.getByText('Slept okay · 7h · up at 6:30')).toBeTruthy();
    const key = todayKey(NOW);
    expect(await getSleepRecord(mockDb, U, key)).toMatchObject({ bed: '23:30', wake: '06:30', hours: 7, quality: 3, skipped: false, src: 'welcome' });
    expect(await getCheckIn(mockDb, U, key)).toMatchObject({ sleep_quality: 5, status: 'done' });
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 3000 });
    expect(onSaved).toHaveBeenCalledWith(expect.any(Array), key);
  });

  it('Skip writes a skipped day, so it is not asked again today', async () => {
    const onClose = jest.fn();
    await show({ onClose });
    await fireEvent.press(await screen.findByTestId('welcome-skip'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const key = todayKey(NOW);
    expect((await getCheckIn(mockDb, U, key))?.status).toBe('skipped');
    expect(await getSleepRecord(mockDb, U, key)).toMatchObject({ skipped: true });
  });

  it('opened from the Home card it starts at the sleep face with no Back to the message', async () => {
    await show({ startAt: 2 });
    expect(await screen.findByTestId('welcome-sleep')).toBeTruthy();
    expect(screen.queryByTestId('welcome-back2')).toBeNull();
    expect(screen.queryByTestId('welcome-hello')).toBeNull();
    await fireEvent.press(screen.getByTestId('welcome-next'));
    expect(await screen.findByTestId('welcome-back3')).toBeTruthy();
  });

  it('the same bedtime and wake time shows a dash and still saves, as in Daily Log Next', async () => {
    mockPicked = new Date(2026, 11, 13, 6, 30);
    await show({ startAt: 3 });
    await fireEvent.press(await screen.findByTestId('welcome-bed'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    expect(screen.getByText('–')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('welcome-save'));
    expect(await screen.findByText('Slept okay · up at 6:30')).toBeTruthy();
    expect(await getSleepRecord(mockDb, U, todayKey(NOW))).toMatchObject({ bed: '06:30', wake: '06:30', hours: null });
  });

  it('undo opens the day again: with the sleep gone, the welcome counts as open', async () => {
    await show({ startAt: 3 });
    await fireEvent.press(await screen.findByTestId('welcome-save'));
    await screen.findByTestId('welcome-saved');
    const key = todayKey(NOW);
    expect(welcomeOpen(await getCheckIn(mockDb, U, key), await getSleepRecord(mockDb, U, key))).toBe(false);
    await reopenCheckIn(mockDb, U, key);
    expect(await getCheckIn(mockDb, U, key)).toMatchObject({ status: 'in_progress', sleep_quality: null });
    expect(welcomeOpen(await getCheckIn(mockDb, U, key), null)).toBe(true);
  });
});
