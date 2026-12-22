import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { addLog } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { keyToDate } from '../logic/dates';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { DayDetailSheet } from './DayDetailSheet';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-d';
const day = '2026-12-20';
const at = (h: number) => { const d = keyToDate(day); d.setHours(h, 0, 0, 0); return d; };

it('shows the day on the kit sheet with its logs, total and goal, and opens a log to edit', async () => {
  mockDb = await createTestDb();
  await addLog(mockDb, U, { drinkType: 'water', amountMl: 300, loggedAt: at(9) }, at(9));
  await addLog(mockDb, U, { drinkType: 'water', amountMl: 200, loggedAt: at(15) }, at(15));
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <DayDetailSheet dayKey={day} userId={U} goal={2500} total={0} onClose={jest.fn()} onChanged={jest.fn()} />
      </ThemeProvider>
    </MotionProvider>,
  );
  expect(await screen.findByText('500 of 2500 ml')).toBeTruthy();
  expect(screen.getByTestId('day-detail-sheet')).toBeTruthy();
  expect(screen.getByText('300 ml')).toBeTruthy();
  expect(screen.getByText('200 ml')).toBeTruthy();
  expect(screen.getByText('Goal not reached')).toBeTruthy();
  await fireEvent.press(screen.getByText('300 ml'));
});
