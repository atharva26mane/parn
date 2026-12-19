import { render, screen } from '@testing-library/react-native';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { ReviewCard } from './ReviewCard';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const show = (now: Date) => render(<ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}><ReviewCard userId="u" now={now} invoke={null} /></ThemeProvider>);

it('shows Your week on Sunday evening, written from the numbers, and nothing on other days', async () => {
  mockDb = await createTestDb();
  await show(new Date(2026, 11, 16, 19));
  expect(screen.queryByTestId('home-review')).toBeNull();
  await show(new Date(2026, 11, 20, 19));
  expect(await screen.findByText('Went well')).toBeTruthy();
  expect(screen.getByText('Try next week')).toBeTruthy();
  expect(screen.getByText('Written from your numbers.')).toBeTruthy();
  expect(screen.getByText('You kept logging this week, and that is the base for everything else.')).toBeTruthy();
});
