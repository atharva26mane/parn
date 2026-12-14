import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { backupText, buildBackup, weeklyName } from '../backup/backup';
import { addLog } from '../db/logs';
import { listQueue } from '../db/queue';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { BackupSheet } from './BackupSheet';

let mockDb: Db;
const mockFiles = { shared: [] as string[], picked: null as string | null, store: new Map<string, string>() };
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../backup/files', () => ({
  shareBackup: async (name: string, text: string) => { mockFiles.shared.push(name, text); return true; },
  pickBackupText: async () => mockFiles.picked,
  listWeekly: async () => [...mockFiles.store.entries()].map(([name, text]) => ({ name, size: text.length })),
  saveWeekly: async (n: string, t: string) => void mockFiles.store.set(n, t),
  readWeekly: async (n: string) => mockFiles.store.get(n) ?? null,
  removeWeekly: async (names: string[]) => names.forEach((n) => mockFiles.store.delete(n)),
}));

const theme = buildTheme({ name: 'forest', dark: false });
const show = () => render(
  <GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><ToastProvider>
    <BackupSheet visible onClose={jest.fn()} userId="u1" />
  </ToastProvider></ThemeProvider></MotionProvider></GestureHandlerRootView>,
);
const pressAlertButton = async (spy: jest.SpyInstance, label: string) => {
  const buttons = spy.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  await act(async () => buttons.find((b) => b.text === label)!.onPress!());
};

let alert: jest.SpyInstance;
beforeEach(async () => {
  mockDb = await createTestDb();
  mockFiles.shared = [];
  mockFiles.picked = null;
  mockFiles.store.clear();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => alert.mockRestore());

describe('Backup and restore', () => {
  it('exports a file with this person\'s logs', async () => {
    await addLog(mockDb, 'u1', { drinkType: 'water', amountMl: 300 });
    await show();
    await fireEvent.press(screen.getByTestId('backup-export'));
    await waitFor(() => expect(mockFiles.shared).toHaveLength(2));
    expect(mockFiles.shared[0]).toMatch(/^parn-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(mockFiles.shared[1]).tables.water_logs[0].amount_ml).toBe(300);
  });

  it('asks before importing, then adds only what is missing', async () => {
    const other = await createTestDb();
    await addLog(other, 'u1', { drinkType: 'water', amountMl: 200 });
    mockFiles.picked = backupText(await buildBackup(other, 'u1'));
    await show();
    await fireEvent.press(screen.getByTestId('backup-import'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toMatch(/It has 1 item\. Items already on this phone are kept, and nothing is deleted\./);
    expect(await listQueue(mockDb, 'u1')).toHaveLength(0);
    await pressAlertButton(alert, 'Import');
    await waitFor(() => expect(screen.getByText('Added 1 item from the backup')).toBeTruthy());
    expect(await listQueue(mockDb, 'u1')).toHaveLength(1);
  });

  it('says plainly when a file is another account\'s', async () => {
    mockFiles.picked = JSON.stringify({ app: 'parn', version: 1, userId: 'u2', tables: {} });
    await show();
    await fireEvent.press(screen.getByTestId('backup-import'));
    await waitFor(() => expect(screen.getByText('This backup belongs to another account.')).toBeTruthy());
    expect(alert).not.toHaveBeenCalled();
  });

  it('lists the weekly copies, restores one, and backs up now', async () => {
    await show();
    expect(screen.getByTestId('backup-none')).toBeTruthy();
    await addLog(mockDb, 'u1', { drinkType: 'water', amountMl: 250 });
    await fireEvent.press(screen.getByTestId('backup-now'));
    await waitFor(() => expect(screen.getByText('Backup saved on this phone')).toBeTruthy());
    const name = [...mockFiles.store.keys()][0];
    expect(name).toMatch(/^parn-weekly-/);
    const day = name.slice('parn-weekly-'.length, -5);
    expect(name).toBe(weeklyName(day));
    await fireEvent.press(screen.getByTestId(`backup-restore-${day}`));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await pressAlertButton(alert, 'Import');
    await waitFor(() => expect(screen.getByText('Added 0 items from the backup')).toBeTruthy());
  });
});
