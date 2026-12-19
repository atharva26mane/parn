import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { addReminder } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { CustomReminder, Db } from '../db/types';
import { getAlertStyle, getStopAfter } from '../reminders/alerts';
import { setCallNativeForTests } from '../reminders/call';
import { healthSet } from '../reminders/health';
import { loadQuiet } from '../reminders/quiet';
import { installFakeCallNative } from '../reminders/fakeCallNative';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { AlertsSheet } from './AlertsSheet';
import { FullScreenAsk, shouldAskFullScreen } from './FullScreenAsk';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockChanged = jest.fn();
jest.mock('../reminders/events', () => ({ emitRemindersChanged: () => mockChanged() }));

const theme = buildTheme({ name: 'forest', dark: false });
const wrap = (el: React.ReactElement) => render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}>{el}</ThemeProvider></MotionProvider></GestureHandlerRootView>);

beforeEach(async () => { mockDb = await createTestDb(); mockChanged.mockReset(); });
afterEach(() => { setCallNativeForTests(null); healthSet(null); });

describe('Settings → Alerts', () => {
  it('shows the defaults and saves a new choice for a kind and the stop time', async () => {
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-water')).toBeTruthy());
    expect(within(screen.getByTestId('alerts-water')).getByRole('radio', { name: 'Normal' }).props.accessibilityState.selected).toBe(true);
    expect(within(screen.getByTestId('alerts-bottle')).getByRole('radio', { name: 'Call-like' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(within(screen.getByTestId('alerts-water')).getByRole('radio', { name: 'Call-like' }));
    await fireEvent.press(screen.getByTestId('alerts-stop-tap'));
    await waitFor(async () => expect(await getAlertStyle(mockDb, 'u', 'water')).toBe('call'));
    expect(await getStopAfter(mockDb, 'u')).toBe('tap');
    expect(mockChanged).toHaveBeenCalled();
  });

  it("lets each reminder follow the setting or pick its own, and saves it on the reminder", async () => {
    const r = await addReminder(mockDb, 'u', { title: 'Vitamins', time: '09:00', repeat: 'daily' });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId(`alerts-rem-${r.id}`)).toBeTruthy());
    expect(screen.getByText('As set above (Call-like)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`alerts-rem-${r.id}-normal`));
    await waitFor(async () => expect((await mockDb.first<CustomReminder>('SELECT * FROM reminders WHERE id = ?', [r.id]))?.alert_style).toBe('normal'));
    await fireEvent.press(screen.getByTestId(`alerts-rem-${r.id}-default`));
    await waitFor(async () => expect((await mockDb.first<CustomReminder>('SELECT * FROM reminders WHERE id = ?', [r.id]))?.alert_style).toBeNull());
  });

  it('shows the permission warning with a settings button when full-screen alerts are not allowed', async () => {
    const fake = installFakeCallNative({ fullScreen: false });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-permission')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('alerts-allow'));
    expect(fake.opened).toEqual(['settings']);
  });

  it('has no warning when full-screen alerts are allowed', async () => {
    installFakeCallNative({ fullScreen: true });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-water')).toBeTruthy());
    expect(screen.queryByTestId('alerts-permission')).toBeNull();
  });

  it('turns Quiet for today on and off, keeping the styles the user picked on screen', async () => {
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-quiet')).toBeTruthy());
    await fireEvent.press(screen.getByRole('switch', { name: 'Quiet for today' }));
    await waitFor(async () => expect(await loadQuiet(mockDb, 'u')).toBeGreaterThan(0));
    expect(screen.getByText('Quiet until 4:00 AM')).toBeTruthy();
    expect(mockChanged).toHaveBeenCalled();
    expect(within(screen.getByTestId('alerts-bottle')).getByRole('radio', { name: 'Call-like' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('switch', { name: 'Quiet for today' }));
    await waitFor(async () => expect(await loadQuiet(mockDb, 'u')).toBe(0));
  });

  it('shows the health check with a Fix button only on red lines', async () => {
    healthSet({ st: { notes: true, restricted: true, bucket: 10, maker: 'google', planned: 2, nextAt: 0 }, ctx: { anyCall: false, alertsOn: true } });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-health')).toBeTruthy());
    expect(screen.getByText('Battery and sleeping apps')).toBeTruthy();
    expect(screen.getByTestId('alerts-fix-battery')).toBeTruthy();
    expect(screen.queryByTestId('alerts-fix-notes')).toBeNull();
    expect(screen.getByText('2 alerts')).toBeTruthy();
  });
});

describe('the one-time full-screen question', () => {
  it('asks once, only when call-like alerts are used and the permission is missing', async () => {
    expect(await shouldAskFullScreen('u')).toBe(false); // not Android
    installFakeCallNative({ fullScreen: true });
    expect(await shouldAskFullScreen('u')).toBe(false);
    const fake = installFakeCallNative({ fullScreen: false });
    expect(await shouldAskFullScreen('u')).toBe(true);
    await wrap(<FullScreenAsk userId="u" />);
    await waitFor(() => expect(screen.getByTestId('fullscreen-ask-open')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('fullscreen-ask-open'));
    expect(fake.opened).toEqual(['settings']);
    expect(await shouldAskFullScreen('u')).toBe(false);
  });
});
