import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { ToastProvider } from '../components/kit';
import { getAlertStyle, getStopAfter } from '../reminders/alerts';
import { setCallNativeForTests } from '../reminders/call';
import { healthSet } from '../reminders/health';
import { loadQuiet, loadQuietKinds } from '../reminders/quiet';
import { installFakeCallNative } from '../reminders/fakeCallNative';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { setParnAlarmNativeForTests } from '../../modules/parn-alarm';
import { AlertsSheet } from './AlertsSheet';
import { FullScreenAsk, shouldAskFullScreen } from './FullScreenAsk';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockChanged = jest.fn();
jest.mock('../reminders/events', () => ({ emitRemindersChanged: () => mockChanged() }));

const theme = buildTheme({ name: 'forest', dark: false });
const wrap = (el: React.ReactElement) => render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><ToastProvider>{el}</ToastProvider></ThemeProvider></MotionProvider></GestureHandlerRootView>);

beforeEach(async () => { mockDb = await createTestDb(); mockChanged.mockReset(); });
afterEach(() => { setCallNativeForTests(null); healthSet(null); });

describe('Settings → Alerts', () => {
  it('shows the defaults (call-like for every kind) and saves a new choice for a kind and the vibrate time', async () => {
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-water')).toBeTruthy());
    expect(screen.getByText('How each kind alerts you')).toBeTruthy();
    expect(within(screen.getByTestId('alerts-water')).getByRole('radio', { name: 'Call-like' }).props.accessibilityState.selected).toBe(true);
    expect(within(screen.getByTestId('alerts-bottle')).getByRole('radio', { name: 'Call-like' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(within(screen.getByTestId('alerts-water')).getByRole('radio', { name: 'Normal' }));
    await fireEvent.press(within(screen.getByTestId('alerts-stop')).getByRole('radio', { name: 'Until tapped' }));
    await waitFor(async () => expect(await getAlertStyle(mockDb, 'u', 'water')).toBe('normal'));
    expect(await getStopAfter(mockDb, 'u')).toBe('tap');
    expect(mockChanged).toHaveBeenCalled();
  });

  it("no longer lists each reminder's own style (that is set in Reminders)", async () => {
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-water')).toBeTruthy());
    expect(screen.queryByText('Your reminders')).toBeNull();
  });

  it('shows "Full screen alerts" with Allow when not allowed, and On when allowed', async () => {
    const fake = installFakeCallNative({ fullScreen: false });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-allow')).toBeTruthy());
    expect(screen.getByText('Allow')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alerts-allow'));
    expect(fake.opened).toEqual(['settings']);
  });

  it('has the On row and "Try a call-like alert", which rings one call-like alert', async () => {
    const fake = installFakeCallNative({ fullScreen: true });
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-full')).toBeTruthy());
    expect(screen.queryByTestId('alerts-allow')).toBeNull();
    await fireEvent.press(screen.getByTestId('alerts-test-call'));
    await waitFor(() => expect(fake.calls.has('test:call')).toBe(true));
    expect(fake.calls.get('test:call')?.spec).toMatchObject({ body: 'Alerts work on this phone.' });
    expect(screen.getByText('A test alert is coming now')).toBeTruthy();
  });

  it('"Try a call-like alert" shows it at once through the native testCall when the build has it', async () => {
    const fake = installFakeCallNative({ fullScreen: true });
    const specs: string[] = [];
    setParnAlarmNativeForTests({ testCall: (spec) => { specs.push(spec); return 'parncall-test:1'; }, testBuzz: () => undefined, startWidgetTick: () => undefined, stopWidgetTick: () => undefined });
    try {
      await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
      await waitFor(() => expect(screen.getByTestId('alerts-test-call')).toBeTruthy());
      await fireEvent.press(screen.getByTestId('alerts-test-call'));
      await waitFor(() => expect(specs).toHaveLength(1));
      expect(JSON.parse(specs[0])).toMatchObject({ body: 'Alerts work on this phone.', kicker: 'Parn · reminder', data: '{"kind":"test"}' });
      expect(fake.calls.has('test:call')).toBe(false);
    } finally {
      setParnAlarmNativeForTests(null);
    }
  });

  it('picks the kinds Quiet for today covers, and turns it off from "Turn off now"', async () => {
    await wrap(<AlertsSheet visible userId="u" onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('alerts-quiet')).toBeTruthy());
    expect(screen.queryByTestId('alerts-quiet-kinds')).toBeNull();
    await fireEvent.press(screen.getByRole('switch', { name: 'Quiet for today' }));
    await waitFor(() => expect(screen.getByTestId('alerts-quiet-kinds')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('alerts-quiet-water'));
    await waitFor(async () => expect(await loadQuietKinds(mockDb, 'u')).toEqual(['water']));
    await fireEvent.press(screen.getByTestId('alerts-quiet-todo'));
    await waitFor(async () => expect(await loadQuietKinds(mockDb, 'u')).toEqual(['water', 'todo']));
    await fireEvent.press(screen.getByTestId('alerts-quiet-all'));
    await waitFor(async () => expect(await loadQuietKinds(mockDb, 'u')).toBe('all'));
    await fireEvent.press(screen.getByTestId('alerts-quiet-off'));
    await waitFor(async () => expect(await loadQuiet(mockDb, 'u')).toBe(0));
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
    expect(screen.getByTestId('fullscreen-ask-later')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('fullscreen-ask-open'));
    expect(fake.opened).toEqual(['settings']);
    expect(await shouldAskFullScreen('u')).toBe(false);
  });
});
