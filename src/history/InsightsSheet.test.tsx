import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { addLog } from '../db/logs';
import { addEntry, addFood } from '../db/dailyLogs';
import { saveSleepRecord } from '../db/wellbeing';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { keyToDate, shiftKey } from '../logic/dates';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { InsightsSheet } from './InsightsSheet';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const copied: string[] = [];
jest.mock('expo-clipboard', () => ({ setStringAsync: async (text: string) => { copied.push(text); return true; } }));

const U = 'user-i';
const today = dayKey(new Date());
const at = (key: string, h: number) => { const d = keyToDate(key); d.setHours(h, 0, 0, 0); return d; };

it('shows streaks, the 7 days, the 5 weeks and sleep, opens a day and copies the week', async () => {
  mockDb = await createTestDb();
  for (const k of [shiftKey(today, -2), shiftKey(today, -1)]) await addLog(mockDb, U, { drinkType: 'water', amountMl: 2500, loggedAt: at(k, 12) }, at(k, 12));
  await saveSleepRecord(mockDb, U, { dayKey: shiftKey(today, -1), bed: '23:00', wake: '06:30', src: 'welcome' }, at(shiftKey(today, -1), 8));
  const opened: string[] = [];
  const onClose = jest.fn();
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>
          <InsightsSheet visible onClose={onClose} userId={U} goal={2500} today={today} onOpenDay={(k) => opened.push(k)} />
        </ToastProvider>
      </ThemeProvider>
    </MotionProvider>,
  );
  expect(await screen.findByText('2/7')).toBeTruthy();
  // Trends start on Weight; Sleep is one tap away.
  expect(screen.queryByText('7h 30m')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Sleep'));
  expect(await screen.findByText('7h 30m')).toBeTruthy();
  expect(screen.getByText('What goes with your better nights')).toBeTruthy();
  expect(screen.getByText('Day streak')).toBeTruthy();
  expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(2); // streak and best streak
  expect(screen.getByText('2500')).toBeTruthy(); // average on logged days
  expect(screen.getByText('2/7')).toBeTruthy();
  expect(screen.getByText('2 of 7 days logged. Goal met on 2 days. Average 2500 ml on days with water.')).toBeTruthy();

  await fireEvent.press(screen.getByTestId(`ins-bar-${shiftKey(today, -1)}`));
  expect(opened).toEqual([shiftKey(today, -1)]);
  expect(onClose).toHaveBeenCalled();

  await fireEvent.press(screen.getByTestId('insights-copy'));
  await waitFor(() => expect(copied[0]).toMatch(/^WEEK SUMMARY: /));
  expect(await screen.findByText('Copied your week!')).toBeTruthy();
});

it('shows the weight trend, logs a weight from it, and the sleep insights wait and caffeine line', async () => {
  mockDb = await createTestDb();
  await addEntry(mockDb, U, { cat: 'weight', text: 'Weight 71 kg', at: at(shiftKey(today, -3), 8) }, at(shiftKey(today, -3), 8));
  await addFood(mockDb, U, { meal: 'breakfast', text: 'Chai', loggedAt: at(shiftKey(today, -1), 9) }, at(shiftKey(today, -1), 9));
  await saveSleepRecord(mockDb, U, { dayKey: shiftKey(today, -1), bed: '23:00', wake: '06:30', src: 'welcome' }, at(shiftKey(today, -1), 8));
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>
          <InsightsSheet visible onClose={jest.fn()} userId={U} goal={2500} today={today} onOpenDay={jest.fn()} />
        </ToastProvider>
      </ThemeProvider>
    </MotionProvider>,
  );
  // The tab stays as it was (Sleep, from the test above).
  expect(await screen.findByText('Log 6 more nights of sleep to see what goes with your better nights.')).toBeTruthy();
  expect(screen.getByText(/Yesterday: 1 cup of caffeine, last at 9:00 am/)).toBeTruthy();
  expect(screen.queryByLabelText('Stool')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Weight'));
  expect(await screen.findByText('71 kg')).toBeTruthy();
  expect(screen.getByText('First weight')).toBeTruthy();
  expect(screen.getByText('71 kg average this week.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('ins-log-weight'));
  await fireEvent.changeText(screen.getByTestId('weight-kg'), '70');
  await fireEvent.press(screen.getByTestId('weight-save'));
  expect(await screen.findByText('70 kg')).toBeTruthy();
  expect(screen.getByText(/-1 kg since/)).toBeTruthy();
  expect(screen.queryByTestId('ins-stool')).toBeNull();
});

it('shows the stool trend from lines saved by category', async () => {
  mockDb = await createTestDb();
  await addEntry(mockDb, U, { cat: 'stool', text: 'normal', at: at(shiftKey(today, -1), 9) }, at(shiftKey(today, -1), 9));
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>
          <InsightsSheet visible onClose={jest.fn()} userId={U} goal={2500} today={today} onOpenDay={jest.fn()} />
        </ToastProvider>
      </ThemeProvider>
    </MotionProvider>,
  );
  await fireEvent.press(await screen.findByLabelText('Stool'));
  expect(await screen.findByTestId('ins-stool')).toBeTruthy();
  expect(screen.getByText('0.1/day')).toBeTruthy();
});

it('puts the gentle streak first, with a snowflake when a freeze kept it going', async () => {
  mockDb = await createTestDb();
  // Met, missed, met, met before today: the missed day is frozen, so the streak is 4.
  for (const d of [-5, -3, -2, -1]) await addLog(mockDb, U, { drinkType: 'water', amountMl: 2500, loggedAt: at(shiftKey(today, d), 12) }, at(shiftKey(today, d), 12));
  await addLog(mockDb, U, { drinkType: 'water', amountMl: 100, loggedAt: at(shiftKey(today, -4), 12) }, at(shiftKey(today, -4), 12));
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ToastProvider>
          <InsightsSheet visible onClose={jest.fn()} userId={U} goal={2500} today={today} onOpenDay={jest.fn()} />
        </ToastProvider>
      </ThemeProvider>
    </MotionProvider>,
  );
  const first = await screen.findByLabelText(/Day streak, 1 freeze used$/);
  expect(first.props.accessibilityLabel).toMatch(/^4 Day streak/);
});
