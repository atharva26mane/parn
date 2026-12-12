import { fireEvent, render, screen } from '@testing-library/react-native';
import { buildTheme, ThemeProvider } from '../theme/core';
import { SyncDot } from './SyncDot';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${key}:${String(o.count)}` : key) }) }));

const theme = buildTheme({ name: 'forest', dark: false });
const now = Date.parse('2026-12-12T12:00:00Z');
const show = (pending: number, lastSyncAt: string | null) => render(<ThemeProvider theme={theme}><SyncDot status={{ pending, lastSyncAt }} now={now} /></ThemeProvider>);

test('shows nothing when everything is synced or was synced a moment ago', async () => {
  await show(0, null);
  expect(screen.queryByTestId('sync-waiting')).toBeNull();
  await show(2, new Date(now - 60_000).toISOString());
  expect(screen.queryByTestId('sync-waiting')).toBeNull();
});

test('shows Waiting when changes have waited too long, and explains on tap', async () => {
  await show(3, new Date(now - 2 * 60 * 60_000).toISOString());
  expect(screen.getByText('sync.waiting')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sync-waiting'));
  expect(screen.getByText('sync.explain:3')).toBeTruthy();
});
