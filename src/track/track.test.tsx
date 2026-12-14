import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { createTestDb } from '../db/testDb';
import { listHabits, listMeds, saveHabit, saveMed, toggleHabit } from '../db/track';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { shiftDateKey } from '../dln/time/day';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { HabitsSheet } from './HabitsSheet';
import { HabitsCard, MedsCard } from './HomeTrack';
import { MedsSheet } from './MedsSheet';
import { useTrack } from './useTrack';

let mockDb: Db;
let mockN = 0;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => ({ newId: () => `00000000-0000-4000-8000-${String(++mockN).padStart(12, '0')}` }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const U = 'u1';
const theme = buildTheme({ name: 'forest', dark: false });
const wrap = (node: React.ReactNode) => render(
  <GestureHandlerRootView>
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <ToastProvider>{node}</ToastProvider>
      </ThemeProvider>
    </MotionProvider>
  </GestureHandlerRootView>,
);

function Home({ today }: { today: string }) {
  const track = useTrack(U, today);
  return (
    <>
      <HabitsCard userId={U} today={today} data={track.data} changed={track.changed} onOpenHabits={jest.fn()} onOpenMeds={jest.fn()} />
      <MedsCard userId={U} today={today} data={track.data} changed={track.changed} onOpenHabits={jest.fn()} onOpenMeds={jest.fn()} />
    </>
  );
}

beforeEach(async () => {
  mockDb = await createTestDb();
});

describe('Medicines sheet', () => {
  it('adds a medicine with the Daily Log Next form and shows its line', async () => {
    const today = dayKey(new Date());
    await wrap(<MedsSheet visible onClose={jest.fn()} userId={U} today={today} />);
    expect(await screen.findByText('Add a medicine or supplement to get a reminder at its times.')).toBeTruthy();
    expect(screen.getByText('This is a reminder list, not medical advice. Ask your doctor or pharmacist about your medicines.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('med-add'));
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(screen.getByText('Give it a name.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Vitamin D');
    await fireEvent.changeText(screen.getByTestId('med-dose'), '1 tablet');
    await fireEvent.changeText(screen.getByTestId('med-low'), '5');
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(screen.getByText('Add how many you have to get a running low note.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('med-stock'), '30');
    await fireEvent.press(screen.getByTestId('med-add-time'));
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(await screen.findByText('Vitamin D, 1 tablet at 9:00 am, 9:00 pm, every day. 30 left')).toBeTruthy();
    expect(await listMeds(mockDb, U)).toEqual([expect.objectContaining({ name: 'Vitamin D', times: ['09:00', '21:00'], stock: 30, low: 5 })]);
  });

  it('says when two doses have the same time', async () => {
    await wrap(<MedsSheet visible onClose={jest.fn()} userId={U} today={dayKey(new Date())} />);
    await fireEvent.press(await screen.findByTestId('med-add'));
    await fireEvent.changeText(screen.getByTestId('med-name'), 'Iron');
    await fireEvent.press(screen.getByTestId('med-add-time'));
    await fireEvent.press(screen.getByTestId('med-add-time'));
    await fireEvent.press(screen.getByTestId('med-save'));
    expect(screen.getByText('Two doses have the same time.')).toBeTruthy();
  });
});

describe('Home cards', () => {
  it('ticks a dose, takes one from the stock and warns when it runs low', async () => {
    const id = await saveMed(mockDb, U, { name: 'Iron', dose: '1 tablet', times: ['08:00'], days: [], stock: 6, low: 5 }, new Date());
    await wrap(<Home today={dayKey(new Date())} />);
    expect(await screen.findByText('0 of 1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`home-dose-tick-${id}@08:00`));
    expect(await screen.findByText('1 of 1')).toBeTruthy();
    expect(await screen.findByText('Iron is running low: 5 left.')).toBeTruthy();
    expect(screen.getByText('Running low: Iron: 5 left.')).toBeTruthy();
    expect((await listMeds(mockDb, U))[0].stock).toBe(5);
  });

  it('ticks a habit and shows its streak', async () => {
    const today = dayKey(new Date());
    const id = await saveHabit(mockDb, U, { name: 'Walk', icon: 'walk', days: [] }, new Date());
    await mockDb.run('UPDATE habits SET start_day = ? WHERE id = ?', [shiftDateKey(today, -3), id]);
    await toggleHabit(mockDb, U, id, shiftDateKey(today, -1));
    await toggleHabit(mockDb, U, id, shiftDateKey(today, -2));
    await wrap(<Home today={today} />);
    expect(await screen.findByText('2 days')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`home-habit-tick-${id}`));
    expect(await screen.findByText('3 days')).toBeTruthy();
    expect(screen.getByText('1 of 1')).toBeTruthy();
  });
});

describe('Habits sheet', () => {
  it('adds a habit with an icon and days, and refuses a second one with the same name', async () => {
    const today = dayKey(new Date());
    await wrap(<HabitsSheet visible onClose={jest.fn()} userId={U} today={today} />);
    expect(await screen.findByText('A missed day is covered once a week, so one slip keeps your streak.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('habit-add'));
    await fireEvent.changeText(screen.getByTestId('habit-name'), 'Read');
    await fireEvent.press(screen.getByTestId('habit-icon-book'));
    await fireEvent.press(screen.getByTestId('habit-save'));
    await waitFor(async () => expect(await listHabits(mockDb, U)).toEqual([expect.objectContaining({ name: 'Read', icon: 'book', days: [] })]));
    await fireEvent.press(await screen.findByTestId('habit-add'));
    await fireEvent.changeText(screen.getByTestId('habit-name'), 'read');
    await fireEvent.press(screen.getByTestId('habit-save'));
    expect(screen.getByText('You have this one already.')).toBeTruthy();
  });
});
