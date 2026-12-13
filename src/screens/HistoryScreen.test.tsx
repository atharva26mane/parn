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

describe('History', () => {
  it('shows a picked day and changes a meal from it, with an undo', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`day-${yesterday}`));
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
    expect(screen.getAllByText('500 ml · 2 entries').length).toBe(2); // the day card and the last 30 days

    const food = (await listFoodForDay(mockDb, U, yesterday))[0];
    await fireEvent.press(screen.getByTestId(`row-edit-f${food.id}`));
    await fireEvent.changeText(screen.getByTestId('edit-text'), 'dal khichdi');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await waitFor(async () => expect((await listFoodForDay(mockDb, U, yesterday))[0].text).toBe('dal khichdi'));
    expect(await screen.findByText('Entry changed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(async () => expect((await listFoodForDay(mockDb, U, yesterday))[0].text).toBe('dal rice'));
    await act(async () => undefined);
  });

  it('opens the day a shell on the Water tab asked for', async () => {
    await show({ key: yesterday, n: 1 });
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
  });

  it('finds past logs and opens their day; days past 30 are view only', async () => {
    const old = shiftKey(today, -40);
    await addNote(mockDb, U, { text: 'old headache note', loggedAt: noon(old) }, noon(old));
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('search-text'), 'headache');
    expect(await screen.findByText('1 result')).toBeTruthy();
    await fireEvent.press(screen.getByText('old headache note'));
    expect(await screen.findByText(/view only after 30 days/)).toBeTruthy();
    expect(screen.queryByTestId(/^row-edit-/)).toBeNull();
    await fireEvent.press(screen.getByTestId('search-clear'));
    expect(screen.getByText('Type words or pick a kind to find past logs.')).toBeTruthy();
  });

  it('shows badges, the streak and the last 30 days, and needs two days to compare', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`alldays-${yesterday}`)).toBeTruthy());
    expect(screen.getByText('First log')).toBeTruthy();
    expect(screen.getAllByText(/^Earned /).length).toBe(1);
    expect(screen.getByText('Meet your water goal 7 days in a row.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bw-lastmonth'));
    expect(screen.getAllByText(/Log on at least 2 days/).length).toBe(1);
  });
});
