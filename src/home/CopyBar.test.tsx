import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { addLog } from '../db/logs';
import { copyText } from '../lib/copy';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { emitCopyButtons, setCopyButtons } from './copyButtons';
import { CopyBar } from './CopyBar';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/copy', () => ({ copyText: jest.fn(async () => true) }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const show = () => render(
  <MotionProvider enabled={false}>
    <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
      <ToastProvider><CopyBar userId="u" goal={2500} /></ToastProvider>
    </ThemeProvider>
  </MotionProvider>,
);

beforeEach(async () => {
  mockDb = await createTestDb();
  jest.mocked(copyText).mockClear();
});

it('is hidden until Settings turns it on', async () => {
  await show();
  await act(async () => undefined);
  expect(screen.queryByTestId('home-copy')).toBeNull();
  await act(async () => { emitCopyButtons(true); });
  expect(screen.getByTestId('home-copy')).toBeTruthy();
});

it('copies today and says when the last 3 days are empty', async () => {
  await setCopyButtons(mockDb, 'u', true);
  await show();
  await fireEvent.press(await screen.findByTestId('home-copy-3'));
  expect(await screen.findByText('Nothing logged in the last 3 days')).toBeTruthy();
  expect(copyText).not.toHaveBeenCalled();
  await addLog(mockDb, 'u', { drinkType: 'water', amountMl: 250, loggedAt: new Date() }, new Date());
  await fireEvent.press(screen.getByTestId('home-copy-today'));
  await waitFor(() => expect(copyText).toHaveBeenCalledTimes(1));
  expect(jest.mocked(copyText).mock.calls[0][0]).toContain('250');
  expect(await screen.findByText('Copied today!')).toBeTruthy();
});
