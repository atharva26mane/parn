import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { addFood, addNote, listFoodForDay } from '../db/dailyLogs';
import { addLog } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { keyToDate, shiftKey } from '../logic/dates';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { HistoryScreen } from './HistoryScreen';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(cb, [cb]);
  },
}));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-h';
const theme = buildTheme({ name: 'forest', dark: false });
const today = dayKey(new Date());
const yesterday = shiftKey(today, -1);
const noon = (key: string) => { const d = keyToDate(key); d.setHours(12, 0, 0, 0); return d; };

const show = (openDaySignal?: { key: string; n: number }) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <ToastProvider>
            <HistoryScreen userId={U} openDaySignal={openDaySignal} />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );

beforeEach(async () => {
  mockDb = await createTestDb();
  await addLog(mockDb, U, { drinkType: 'water', amountMl: 500, loggedAt: noon(yesterday) }, noon(yesterday));
  await addFood(mockDb, U, { meal: 'lunch', text: 'dal rice', loggedAt: noon(yesterday) }, noon(yesterday));
});

const copied: string[] = [];
jest.mock('expo-clipboard', () => ({ setStringAsync: async (text: string) => { copied.push(text); return true; } }));

describe('History', () => {
  it('shows a picked day, opens it, and changes a meal there with an undo', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`day-${yesterday}`));
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
    expect(screen.getByText('500 ml · 2 entries')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('history-open-day'));
    expect(await screen.findByTestId('past-day')).toBeTruthy();
    expect(screen.getByText('Water that day')).toBeTruthy();
    expect(screen.getByText('2000 ml to go of 2500')).toBeTruthy();

    const food = (await listFoodForDay(mockDb, U, yesterday))[0];
    await fireEvent.press(await screen.findByTestId(`row-edit-f${food.id}`));
    await fireEvent.changeText(screen.getByTestId('edit-text'), 'dal khichdi');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(async () => expect((await listFoodForDay(mockDb, U, yesterday))[0].text).toBe('dal khichdi'));
    expect(await screen.findByText('Entry changed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(async () => expect((await listFoodForDay(mockDb, U, yesterday))[0].text).toBe('dal rice'));

    await fireEvent.press(screen.getByTestId('past-copy'));
    await waitFor(() => expect(copied.some((c) => c.includes('WATER: 500ml 12:00 | TOTAL 500 ml / 2500') && c.includes('FOOD: 12:00 lunch: dal rice'))).toBe(true));
    await fireEvent.press(screen.getByTestId('past-history'));
    await waitFor(() => expect(screen.queryByTestId('past-day')).toBeNull());
    await act(async () => undefined);
  });

  it('shows the day a shell on the Water tab asked for', async () => {
    await show({ key: yesterday, n: 1 });
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
  });

  it('finds past logs and opens their day; days past 30 are view only', async () => {
    const old = shiftKey(today, -40);
    await addNote(mockDb, U, { text: 'old headache note', loggedAt: noon(old) }, noon(old));
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    expect(screen.getByText('Type a word, or pick a category or dates.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('search-text'), 'headache');
    expect(await screen.findByText('1 result')).toBeTruthy();
    await fireEvent.press(screen.getByText('old headache note'));
    expect(await screen.findByText('View only. This day is older than 30 days.')).toBeTruthy();
    expect(screen.queryByTestId(/^row-edit-/)).toBeNull();
    await fireEvent.press(screen.getByTestId('past-history'));
    await fireEvent.press(screen.getByTestId('search-clear'));
    expect(screen.getByText('Type a word, or pick a category or dates.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('search-cat'));
    await fireEvent.press(await screen.findByTestId('search-cat-food'));
    expect(await screen.findByText('1 result')).toBeTruthy();
    await act(async () => undefined);
  });

  it('lists days with entries, needs two days to compare, and copies the week', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`alldays-${yesterday}`)).toBeTruthy());
    expect(screen.getByText('2 entries')).toBeTruthy();
    expect(screen.queryByTestId(`alldays-${today}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('bw-lastmonth'));
    expect(screen.getAllByText('Not enough days yet. It needs 2 finished days with entries.').length).toBe(1);

    await fireEvent.press(screen.getByTestId('history-see-week'));
    expect(await screen.findByText('Your week')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('week-copy'));
    expect(await screen.findByText('Summary copied')).toBeTruthy();
    expect(copied.some((c) => c.startsWith('My week'))).toBe(true);
    await act(async () => undefined);
  });
});
