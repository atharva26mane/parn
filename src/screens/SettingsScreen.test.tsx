import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { getProfile, saveProfile } from '../db/profile';
import { signOut } from '../lib/auth';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { SettingsScreen } from './SettingsScreen';
import { getCopyButtons } from '../home/copyButtons';

let mockDb: Db;
const mockStore = new Map<string, string>();
const mockPrefs = { mode: 'system', themeName: 'forest', highContrast: false, textScale: 'normal', language: 'en', haptics: true, setMode: jest.fn(), setThemeName: jest.fn(), setHighContrast: jest.fn(), setTextScale: jest.fn(), setLanguage: jest.fn(), setHaptics: jest.fn() };
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../db/recovery', () => ({ readRecoveryDiagnostic: async () => null, writeRecoveryDiagnostic: async () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-secure-store', () => ({
  setItemAsync: async (k: string, v: string) => { mockStore.set(k, v); },
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  deleteItemAsync: async (k: string) => { mockStore.delete(k); },
}));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, randomUUID: () => 'salt', digestStringAsync: async (_a: string, s: string) => `h${s}` }));
jest.mock('../lib/auth', () => ({ signOut: jest.fn(async () => undefined) }));
jest.mock('../lib/accountRemote', () => ({ deleteMyAccount: jest.fn(), cancelAccountDeletion: jest.fn(), everythingSaved: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { from: () => ({ insert: async () => ({ error: null }) }) } }));
jest.mock('../reminders', () => ({
  cancelWaterReminders: jest.fn(async () => undefined),
  emitRemindersChanged: jest.fn(),
  getRemindersEnabled: async () => true,
  getAlarmStyle: async () => false,
  setAlarmStyle: async () => undefined,
  setRemindersEnabled: async () => undefined,
  sendTestReminder: async () => undefined,
  useNotificationPermission: () => ({ allowed: false, openSettings: jest.fn() }),
}));
jest.mock('../backup/files', () => ({ listWeekly: async () => [], shareBackup: async () => true, pickBackupText: async () => null, readWeekly: async () => null, saveWeekly: async () => undefined, removeWeekly: async () => undefined }));
jest.mock('../widget/diagnostics', () => ({ readLastTap: async () => null, onLastTapChanged: () => () => undefined }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('./WelcomeScreen', () => ({ WelcomeScreen: () => null }));
jest.mock('./ScheduledRemindersScreen', () => ({ ScheduledRemindersScreen: () => null }));
jest.mock('./GalleryScreen', () => ({ GalleryScreen: () => null }));
jest.mock('../theme', () => ({ ...jest.requireActual('../theme'), usePreferences: () => mockPrefs }));

const theme = buildTheme({ name: 'forest', dark: false });
const show = (deleteAccount: (u: string) => Promise<'ok' | 'offline' | 'failed'>, onBeforeSignOut = jest.fn(), onOpenReminders = jest.fn()) =>
  render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={theme}>
          <ToastProvider>
            <SettingsScreen userId="u1" name="Asha" email="asha@example.com" onBeforeSignOut={onBeforeSignOut} onOpenReminders={onOpenReminders} deleteAccount={deleteAccount} />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );

beforeEach(async () => {
  mockDb = await createTestDb();
  mockStore.clear();
});

describe('Settings', () => {
  it('shows every group, the notifications warning and the not-medical-advice note, and search filters rows', async () => {
    await show(async () => 'ok');
    for (const g of ['account', 'profile', 'water', 'reminders', 'tracking', 'look', 'data', 'about', 'advanced']) expect(screen.getByTestId(`set-group-${g}`)).toBeTruthy();
    expect(screen.getByText('asha@example.com')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('set-sync')).toHaveTextContent('Synced'));
    expect(screen.getByText('Reminders are off on this phone')).toBeTruthy();
    expect(screen.getByText(/not medical advice/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('settings-search'), 'pin');
    expect(screen.getByTestId('set-lock')).toBeTruthy();
    expect(screen.queryByTestId('set-goal')).toBeNull();
    expect(screen.queryByTestId('set-group-water')).toBeNull();
  });

  it('keeps Advanced closed until tapped, and a search finds rows inside it', async () => {
    await show(async () => 'ok');
    expect(screen.queryByTestId('set-contrast')).toBeNull();
    expect(screen.getByTestId('set-advanced')).toHaveTextContent(/6 items/);
    await fireEvent.press(screen.getByTestId('set-advanced'));
    expect(screen.getByTestId('set-contrast')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('set-advanced'));
    expect(screen.queryByTestId('set-contrast')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('settings-search'), 'vibration');
    expect(screen.getByTestId('set-haptics')).toBeTruthy();
    expect(screen.queryByTestId('set-advanced')).toBeNull();
  });

  it('signs out only on a second tap within 4 seconds, as in Daily Log Next', async () => {
    jest.useFakeTimers();
    try {
      const before = jest.fn();
      await show(async () => 'ok', before);
      expect(screen.getByTestId('set-signOut')).toHaveTextContent(/This device/);
      await fireEvent.press(screen.getByTestId('set-signOut'));
      expect(screen.getByTestId('set-signOut')).toHaveTextContent(/Tap again to confirm/);
      expect(before).not.toHaveBeenCalled();
      await act(async () => { jest.advanceTimersByTime(4100); });
      expect(screen.getByTestId('set-signOut')).toHaveTextContent(/This device/);
      await fireEvent.press(screen.getByTestId('set-signOut'));
      await fireEvent.press(screen.getByTestId('set-signOut'));
      expect(before).toHaveBeenCalledTimes(1);
      expect(signOut).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('changes the water goal by 250 a tap and shows the note', async () => {
    await show(async () => 'ok');
    expect(screen.getByTestId('set-goal-note')).toHaveTextContent('Goal in ml. Changes by 250 each tap.');
    await fireEvent.press(screen.getByLabelText('More Daily water goal'));
    await waitFor(async () => expect((await getProfile(mockDb, 'u1'))?.daily_goal_ml).toBe(2750));
    expect(screen.getByTestId('set-goal-stepper')).toHaveTextContent(/2750 ml/);
  });

  it('saves your name when typing stops, trimmed and kept to 24 letters', async () => {
    await show(async () => 'ok');
    const input = screen.getByTestId('set-name-input');
    expect(input.props.maxLength).toBe(24);
    await fireEvent.changeText(input, '  Asha   Rao ');
    await fireEvent(input, 'blur');
    await waitFor(async () => expect((await getProfile(mockDb, 'u1'))?.name).toBe('Asha Rao'));
    expect(screen.getByText('Name saved')).toBeTruthy();
  });

  it('shows the usual meal times used by meal reminders, from the profile or the defaults', async () => {
    await saveProfile(mockDb, 'u1', { lunch_time: '12:40' });
    await show(async () => 'ok');
    await waitFor(() => expect(screen.getByTestId('set-meal-lunch')).toHaveTextContent(/12:40/));
    expect(screen.getByTestId('set-meal-breakfast')).toHaveTextContent(/08:30/);
    expect(screen.getByTestId('set-meal-dinner')).toHaveTextContent(/20:30/);
  });

  it('opens the Reminders sheet from one row, as in Daily Log Next', async () => {
    const open = jest.fn();
    await show(async () => 'ok', jest.fn(), open);
    expect(screen.getByTestId('set-remSheet')).toHaveTextContent(/Water and your own/);
    expect(screen.queryByTestId('set-remOn')).toBeNull();
    expect(screen.queryByTestId('set-remTest')).toBeNull();
    await fireEvent.press(screen.getByTestId('set-remSheet'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens Backup and restore from the Data group', async () => {
    await show(async () => 'ok');
    expect(screen.getByTestId('set-group-data')).toHaveTextContent(/Backup and restore/);
    await fireEvent.press(screen.getByTestId('set-backup'));
    await waitFor(() => expect(screen.getByTestId('backup-sheet')).toBeTruthy());
  });

  it('opens the AI page from the AI helper row, with the check-in switches in it', async () => {
    await show(async () => 'ok');
    expect(screen.queryByTestId('set-ciOn')).toBeNull();
    expect(screen.getByTestId('set-ai')).toHaveTextContent(/AI helper/);
    await fireEvent.press(screen.getByTestId('set-ai'));
    await waitFor(() => expect(screen.getByTestId('ai-sheet')).toBeTruthy());
    expect(screen.getByTestId('ai-ciOn')).toBeTruthy();
    expect(screen.getByTestId('ai-ciWake')).toBeTruthy();
  });

  it('shows Medicines and Habits in Tracking, with how many there are', async () => {
    await show(async () => 'ok');
    expect(screen.getByTestId('set-group-tracking')).toBeTruthy();
    expect(screen.getByTestId('set-meds')).toHaveTextContent(/Medicines/);
    expect(screen.getByTestId('set-habits')).toHaveTextContent(/Habits/);
  });

  it('turns the Home copy buttons on and off, off at first', async () => {
    await show(async () => 'ok');
    await fireEvent.press(screen.getByTestId('set-advanced'));
    const sw = () => screen.getByRole('switch', { name: 'Show copy buttons' });
    await waitFor(() => expect(sw()).toBeTruthy());
    expect(sw().props.accessibilityState?.checked).toBe(false);
    await fireEvent.press(sw());
    await waitFor(() => expect(sw().props.accessibilityState?.checked).toBe(true));
    expect(await getCopyButtons(mockDb, 'u1')).toBe(true);
  });

  it('opens Send feedback from About', async () => {
    await show(async () => 'ok');
    await fireEvent.press(screen.getByTestId('set-feedback'));
    await waitFor(() => expect(screen.getByTestId('feedback-send')).toBeTruthy());
  });

  it('opens Settings → Alerts from the reminders group', async () => {
    await show(async () => 'ok');
    await fireEvent.press(screen.getByTestId('set-alerts'));
    await waitFor(() => expect(screen.getByTestId('alerts-water')).toBeTruthy());
  });

  it('deletes the account only with the right code and signs out when the server has the request', async () => {
    const del = jest.fn<Promise<'ok' | 'offline' | 'failed'>, [string]>(async () => 'offline');
    const before = jest.fn();
    await show(del, before);
    await fireEvent.press(screen.getByTestId('set-delete'));
    await fireEvent.changeText(screen.getByTestId('delete-account-code'), '0');
    await fireEvent.press(screen.getByTestId('delete-account-confirm'));
    expect(screen.getByText('That is not the code shown above.')).toBeTruthy();
    expect(del).not.toHaveBeenCalled();
    const label = screen.getByText(/^Type \d{4} to confirm$/).props.children as string;
    const code = /\d{4}/.exec(label)![0];
    await fireEvent.changeText(screen.getByTestId('delete-account-code'), code);
    await fireEvent.press(screen.getByTestId('delete-account-confirm'));
    expect(await screen.findByText('Connect to the internet first so nothing is lost.')).toBeTruthy();
    expect(before).not.toHaveBeenCalled();
    del.mockResolvedValueOnce('ok');
    await fireEvent.press(screen.getByTestId('delete-account-confirm'));
    await waitFor(() => expect(before).toHaveBeenCalled());
  });

  it('opens the lock settings and shows the lock as off', async () => {
    await show(async () => 'ok');
    await fireEvent.press(screen.getByTestId('set-lock'));
    expect(screen.getByTestId('lock-switch')).toBeTruthy();
    expect(screen.queryByTestId('lock-change')).toBeNull();
  });
});
