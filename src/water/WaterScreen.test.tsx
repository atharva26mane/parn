import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { listLogsForDay } from '../db/logs';
import { listBodySignalsForDay } from '../db/dailyLogs';
import { saveProfile } from '../db/profile';
import { dayKey } from '../lib/day';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { WaterScreen } from './WaterScreen';
import { ToastProvider } from '../components/kit';
import { loadBottle, saveBottleSize, startBottleNow } from './bottleStore';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-w';
const theme = buildTheme({ name: 'forest', dark: false });
const show = (props: Partial<React.ComponentProps<typeof WaterScreen>> = {}, look = theme) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={look}>
          <ToastProvider><WaterScreen userId={U} onTrackSignal={jest.fn()} {...props} /></ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
const todayMl = async () => (await listLogsForDay(mockDb, U, dayKey(new Date()))).reduce((s, l) => s + l.amount_ml, 0);

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '00:05', sleep_time: '23:55' });
});

afterEach(() => jest.useRealTimers());

describe('water screen', () => {
  it('shows the tank, the plan, the bottle and how you feel', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('water-tank')).toBeTruthy());
    expect(screen.getByTestId('water-plan')).toBeTruthy();
    expect(screen.getByTestId('water-bottle')).toBeTruthy();
    expect(screen.getByTestId('water-signals')).toBeTruthy();
    expect(screen.getByText(/not medical advice/)).toBeTruthy();
  });

  it('logs a quick amount and offers undo', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('water-quick-250')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('water-quick-250'));
    await waitFor(async () => expect(await todayMl()).toBe(250));
    await waitFor(() => expect(screen.getByText('Undo')).toBeTruthy());
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(async () => expect(await todayMl()).toBe(0));
  });

  it('pours by dragging up on the tank', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('water-tank')).toBeTruthy());
    await fireEvent(screen.getByTestId('water-tank'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 250 } } });
    await act(async () => {
      fireGestureHandler(getByGestureTestId('water-pour'), [{ translationY: 0 }, { translationY: -100 }, { translationY: -100 }]);
    });
    await waitFor(async () => expect(await todayMl()).toBe(500));
  });

  it('sets up a bottle, starts it and logs it when finished', async () => {
    // Midday, so a run late in the evening (the 2 hours before bed have no bottle steps) does not fail.
    jest.useFakeTimers({ now: new Date().setHours(12, 0, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    await show();
    await waitFor(() => expect(screen.getByTestId('bottle-setup')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('bottle-setup'));
    await waitFor(() => expect(screen.getByTestId('bottle-size-500')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('bottle-size-500'));
    await fireEvent.press(screen.getByTestId('bottle-size-save'));
    await waitFor(async () => expect((await loadBottle(mockDb, U, Date.now())).open?.size).toBe(500));
    await waitFor(() => expect(screen.getByTestId('bottle-done')).toBeTruthy());

    await fireEvent.press(screen.getAllByTestId('bottle-finish')[0]);
    await waitFor(() => expect(screen.getByTestId('bottle-log')).toBeTruthy());
    const from = new Date(Math.max(Date.now() - 30 * 60000, new Date().setHours(0, 1, 0, 0)));
    const hhmm = `${String(from.getHours()).padStart(2, '0')}:${String(from.getMinutes()).padStart(2, '0')}`;
    await fireEvent.changeText(screen.getByTestId('bottle-from'), hhmm);
    await fireEvent.press(screen.getByTestId('bottle-part-50'));
    await fireEvent.press(screen.getByTestId('bottle-log'));
    await waitFor(async () => expect(await todayMl()).toBe(250));
    expect((await loadBottle(mockDb, U, Date.now())).open).toBeNull();
  });

  it('with a bottle open, its step logs water, the plan shows no next sip of its own, and Finish logs only the rest', async () => {
    // Only the clock is fixed (midday), so the 2 hours before bed never leave the bottle without steps.
    jest.useFakeTimers({ now: new Date().setHours(12, 0, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    await saveBottleSize(mockDb, U, 500, null);
    // Started a few minutes ago (never before today), so the finish times are in order.
    await startBottleNow(mockDb, U, 500, Math.max(Date.now() - 5 * 60000, new Date().setHours(0, 1, 0, 0)), 0);
    await show();
    await waitFor(() => expect(screen.getByTestId('bottle-done')).toBeTruthy());
    expect(screen.queryByTestId('water-drank')).toBeNull();
    expect(screen.getByText('Your bottle plan is on. Follow its steps on the bottle card.')).toBeTruthy();
    expect(screen.getByText(/Drink to mark 1 by/)).toBeTruthy();
    expect(screen.getByTestId('water-bottle-steps')).toBeTruthy();
    expect(screen.getAllByText('Your bottle steps').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('water-coming-up')).toBeNull();
    await fireEvent.press(screen.getByTestId('bottle-done'));
    await waitFor(async () => expect(await todayMl()).toBeGreaterThan(0));
    const first = await todayMl();
    expect((await loadBottle(mockDb, U, Date.now())).loggedMl).toBe(first);

    await fireEvent.press(screen.getAllByTestId('bottle-finish')[0]);
    await waitFor(() => expect(screen.getByTestId('bottle-log')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('bottle-log'));
    await waitFor(async () => expect(await todayMl()).toBe(500));
    expect((await loadBottle(mockDb, U, Date.now())).open).toBeNull();
  });

  it('logs a urine visit with one tap on its colour, and Undo takes it back', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('urine-scale')).toBeTruthy());
    expect(screen.getByLabelText('Log urine: Dark')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('urine-log-2'));
    const urine = async () => (await listBodySignalsForDay(mockDb, U, dayKey(new Date()))).filter((x) => x.signal === 'urine');
    await waitFor(async () => expect((await urine()).map((x) => x.level)).toEqual([2]));
    await waitFor(() => expect(screen.getByText('Logged dark urine')).toBeTruthy());
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(async () => expect(await urine()).toEqual([]));
  });

  it('shows what is left, the time since the last drink, the plan card and the day bar', async () => {
    jest.useFakeTimers({ now: new Date().setHours(12, 0, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    await show();
    await waitFor(() => expect(screen.getByText('No water logged yet today')).toBeTruthy());
    expect(screen.getByText("Today's water")).toBeTruthy();
    expect(screen.getByText('2500 ml to go of 2500')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('water-quick-250'));
    await waitFor(() => expect(screen.getByText('2250 ml to go of 2500')).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/^Since last water 00:00:0\d$/)).toBeTruthy());
    expect(screen.getByText('Water plan')).toBeTruthy();
    expect(screen.getByText('250 / 2,500 ml')).toBeTruthy();
    expect(screen.getByTestId('water-day-bar')).toBeTruthy();
    expect(screen.getByText(/^Log \d+ ml$/)).toBeTruthy();
    jest.useRealTimers();
  });

  it('keeps the week of shells on the Water tab outside Forest, and a shell opens its day', async () => {
    const onOpenDay = jest.fn();
    await show({ onOpenDay }, buildTheme({ name: 'volcano', dark: false }));
    await waitFor(() => expect(screen.getByTestId('water-shore')).toBeTruthy());
    const today = dayKey(new Date());
    await fireEvent.press(screen.getByTestId(`water-shell-${today}`));
    expect(onOpenDay).toHaveBeenCalledWith(today);
  });

  it('shows the water walk with its full day; in Forest the shells live on Home', async () => {
    jest.useFakeTimers({ now: new Date().setHours(12, 0, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    await saveProfile(mockDb, U, { wake_time: '07:00', sleep_time: '23:00' });
    const onOpenDay = jest.fn();
    await show({ onOpenDay });
    await waitFor(() => expect(screen.getByTestId('water-walk')).toBeTruthy());
    expect(screen.getByText("Today's water walk")).toBeTruthy();
    expect(screen.getByText('Out of breath, needs water')).toBeTruthy();
    expect(screen.getByText(/ml behind · 0 of 2,500 ml · next sip/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('water-walk'));
    await waitFor(() => expect(screen.getByText("Today's water plan")).toBeTruthy());
    expect(screen.getByText('Wake up')).toBeTruthy();
    expect(screen.getByText('Sleep')).toBeTruthy();
    expect(screen.queryByTestId('water-shore')).toBeNull();
    await fireEvent.press(screen.getByTestId('water-crab'));
    expect(await screen.findByText(/^I am drying out\.\.\. \d+ ml (now|at .+)\?$/)).toBeTruthy();
    jest.useRealTimers();
  });
});
