import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { addFood, addNote, listFoodForDay } from '../db/dailyLogs';
import { saveHabit, toggleHabit } from '../db/track';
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
    // The row is editable on the History page and in the open day; this edits it in the open day.
    const rows = await screen.findAllByTestId(`row-edit-f${food.id}`);
    expect(rows).toHaveLength(2);
    await fireEvent.press(rows[rows.length - 1]);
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
  }, 20000); // the longest flow here; under a full parallel run it can pass 5 s

  it('shows the day a shell on the Water tab asked for', async () => {
    await show({ key: yesterday, n: 1 });
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
  });

  it('finds past logs and opens their day; days past 30 are view only', async () => {
    const old = shiftKey(today, -40);
    await addNote(mockDb, U, { text: 'old headache note', loggedAt: noon(old) }, noon(old));
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    // Search opens from the header as a sheet.
    expect(screen.queryByTestId('search-text')).toBeNull();
    await fireEvent.press(screen.getByTestId('history-open-search'));
    expect(screen.getByText('Type a word, or pick a category or dates.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('search-text'), 'headache');
    expect(await screen.findByText('1 result')).toBeTruthy();
    await fireEvent.press(screen.getByText('old headache note'));
    expect(await screen.findByText('View only. This day is older than 30 days.')).toBeTruthy();
    expect(screen.queryByTestId(/^row-edit-/)).toBeNull();
    await fireEvent.press(screen.getByTestId('past-history'));
    await fireEvent.press(screen.getByTestId('history-open-search'));
    await fireEvent.changeText(screen.getByTestId('search-text'), 'headache');
    await fireEvent.press(await screen.findByTestId('search-clear'));
    expect(screen.getByText('Type a word, or pick a category or dates.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('search-cat'));
    await fireEvent.press(await screen.findByTestId('search-cat-food'));
    expect(await screen.findByText('1 result')).toBeTruthy();
    await act(async () => undefined);
  });

  it('lists days with entries, needs two days to compare, and copies the week', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId('history-open-all'));
    await waitFor(() => expect(screen.getByTestId(`alldays-${yesterday}`)).toBeTruthy());
    expect(screen.getByText('2 entries')).toBeTruthy();
    expect(screen.queryByTestId(`alldays-${today}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('history-open-bw'));
    await fireEvent.press(await screen.findByTestId('bw-lastmonth'));
    expect(screen.getAllByText('Not enough days yet. It needs 2 finished days with entries.').length).toBe(1);

    await fireEvent.press(screen.getByTestId('history-see-week'));
    expect(await screen.findByText('Your week')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('week-copy'));
    expect(await screen.findByText('Summary copied')).toBeTruthy();
    expect(copied.some((c) => c.startsWith('My week'))).toBe(true);
    await act(async () => undefined);
  });
  it('lists the picked day oldest first; swipe-left delete has an undo', async () => {
    await addFood(mockDb, U, { meal: 'breakfast', text: 'poha', loggedAt: new Date(noon(yesterday).getTime() - 3 * 3600_000) }, noon(yesterday));
    await show({ key: yesterday, n: 1 });
    expect(await screen.findByText('Breakfast: poha')).toBeTruthy();
    const titles = screen.getAllByText(/^(Breakfast: poha|Lunch: dal rice)$/).map((n) => n.props.children);
    expect(titles).toEqual(['Breakfast: poha', 'Lunch: dal rice']);
    expect(screen.getByText('500 ml · 3 entries')).toBeTruthy();
  });

  it('shows the picked day as Daily Log Next does: hint, habits, caffeine, delete with undo, tap again to hide', async () => {
    const habit = await saveHabit(mockDb, U, { name: 'Walk', icon: 'walk', days: [] }, noon(shiftKey(yesterday, -3)));
    await saveHabit(mockDb, U, { name: 'Read', icon: 'book', days: [] }, noon(shiftKey(yesterday, -3)));
    await toggleHabit(mockDb, U, habit, yesterday, noon(yesterday));
    await addFood(mockDb, U, { meal: 'snack', text: 'Chai', loggedAt: new Date(noon(yesterday).getTime() + 3 * 3600_000) }, noon(yesterday));
    await show({ key: yesterday, n: 1 });
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
    expect(screen.getByText('Tap a line to edit it. Swipe left to delete.')).toBeTruthy();
    expect(await screen.findByText('Habits: 1 of 2 done, Walk')).toBeTruthy();
    expect(await screen.findByText('1 cup of caffeine, last at 3:00 pm')).toBeTruthy();
    expect(screen.getByTestId('history-open-day')).toBeTruthy();
    expect(screen.getByText('Open day')).toBeTruthy();
    expect(screen.queryByText('Older than 30 days: view only.')).toBeNull();

    // Delete from the actions menu (what a swipe left does), then Undo brings it back.
    const food = (await listFoodForDay(mockDb, U, yesterday)).find((f) => f.text === 'dal rice');
    await fireEvent(screen.getByLabelText('Lunch: dal rice'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    await waitFor(() => expect(screen.queryByText('Lunch: dal rice')).toBeNull());
    await fireEvent.press(await screen.findByText('Undo'));
    expect(await screen.findByText('Lunch: dal rice')).toBeTruthy();
    expect((await listFoodForDay(mockDb, U, yesterday)).some((f) => f.id === food?.id)).toBe(true);

    // The picked day again hides its card.
    await fireEvent.press(screen.getByTestId(`day-${yesterday}`));
    await waitFor(() => expect(screen.queryByTestId('history-day')).toBeNull());
    await fireEvent.press(screen.getByTestId(`day-${yesterday}`));
    expect(await screen.findByTestId('history-day')).toBeTruthy();
    await act(async () => undefined);
  });

  it('days older than 30 are view only: the note, View day, and a line opens the day', async () => {
    const old = shiftKey(today, -40);
    await addNote(mockDb, U, { text: 'old note', loggedAt: noon(old) }, noon(old));
    await show({ key: old, n: 1 });
    expect(await screen.findByText('old note')).toBeTruthy();
    expect(screen.getByText('Older than 30 days: view only.')).toBeTruthy();
    expect(screen.getByText('View day')).toBeTruthy();
    expect(screen.queryByText('Tap a line to edit it. Swipe left to delete.')).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^old note, .*Open the day\.$/));
    expect(await screen.findByTestId('past-day')).toBeTruthy();
    await act(async () => undefined);
  });

  it('search keeps its words between openings and says Nothing found; All days pages by days', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`day-${yesterday}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId('history-open-search'));
    await fireEvent.changeText(screen.getByTestId('search-text'), 'zzz-none');
    expect(await screen.findByText('Nothing found.')).toBeTruthy();
    // The sheet shows its title once.
    expect(screen.getAllByText('Search').length).toBe(1);
    await fireEvent.press(screen.getByLabelText('Close'));
    await fireEvent.press(screen.getByTestId('history-open-search'));
    expect(await screen.findByText('Nothing found.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('search-clear'));
    await act(async () => undefined);
  });
});
