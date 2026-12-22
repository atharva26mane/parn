import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Linking, Pressable } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { addReminder } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { CustomReminder, Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { getRemindersEnabled } from './prefs';
import { fixSetupRow, RemindersSheet, setupRows } from './RemindersSheet';
import { setPhoneSetupNativeForTests } from './phoneSetup';
import { healthSet } from './health';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockChanged = jest.fn();
jest.mock('./events', () => ({ emitRemindersChanged: () => mockChanged(), onRemindersChanged: () => () => undefined }));
const mockSync = { allowed: true, ask: jest.fn(async () => false), test: jest.fn(async () => undefined), cancel: jest.fn(async () => undefined) };
jest.mock('./sync', () => ({
  resyncReminders: async () => undefined,
  notificationsAllowed: async () => mockSync.allowed,
  askNotifications: () => mockSync.ask(),
  sendTestReminder: () => mockSync.test(),
  cancelWaterReminders: () => mockSync.cancel(),
}));
const mockOpenSettings = jest.fn();
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable: P } = jest.requireActual('react-native') as { Pressable: typeof Pressable };
  return { __esModule: true, default: ({ onChange }: { onChange: (e: unknown, d?: Date) => void }) => <P testID="time-picker" onPress={() => onChange({}, new Date(2026, 11, 14, 7, 30))} /> };
});

const theme = buildTheme({ name: 'forest', dark: false });
const show = (props: Partial<React.ComponentProps<typeof RemindersSheet>> = {}) => render(
  <GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}>
    <RemindersSheet visible userId="u" onClose={() => undefined} onOpenAlerts={() => undefined} onOpenWaterPlan={() => undefined} {...props} />
  </ThemeProvider></MotionProvider></GestureHandlerRootView>,
);
const rows = () => mockDb.all<CustomReminder>('SELECT * FROM reminders WHERE deleted_at IS NULL ORDER BY time');

beforeEach(async () => {
  mockDb = await createTestDb();
  mockChanged.mockReset(); mockOpenSettings.mockReset(); mockSync.ask.mockReset(); mockSync.test.mockReset(); mockSync.cancel.mockReset();
  mockSync.allowed = true;
  jest.spyOn(Linking, 'sendIntent').mockImplementation(async () => { mockOpenSettings(); });
  mockSync.ask.mockResolvedValue(false);
});

describe('the Reminders sheet', () => {
  it('shows the phone, water and own groups, and says when there are no reminders yet', async () => {
    await show();
    await waitFor(() => expect(screen.getByText('None yet. Add one below, or tell the AI "remind me to...".')).toBeTruthy());
    expect(screen.getByText('This phone')).toBeTruthy();
    expect(screen.getByText('Water plan')).toBeTruthy();
    expect(screen.getByText('Call-like for all, 2 min')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Alerts on this phone' }).props.accessibilityState.checked).toBe(true);
  });

  it('adds a reminder on picked days with its own alert, and lists it', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('rem-add-name')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('rem-add-name'), 'Take vitamins');
    await fireEvent.press(screen.getByTestId('rem-add-time'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    await fireEvent.press(screen.getByTestId('rem-add-days-1'));
    await fireEvent.press(screen.getByTestId('rem-add-days-3'));
    await fireEvent.press(within(screen.getByTestId('rem-add-alert')).getByRole('radio', { name: 'Normal' }));
    await fireEvent.press(screen.getByTestId('rem-add'));
    await waitFor(async () => expect((await rows()).length).toBe(1));
    const [r] = await rows();
    expect(r).toMatchObject({ title: 'Take vitamins', time: '07:30', repeat: 'daily', days: '1,3', alert_style: 'normal', is_on: 1 });
    expect(await screen.findByText('Reminder added')).toBeTruthy();
    expect(screen.getByText('Take vitamins')).toBeTruthy();
    expect(screen.getByText(/^Mon, Wed · next /)).toBeTruthy();
    expect(mockChanged).toHaveBeenCalled();
  });

  it('asks for a name before adding', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('rem-add')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('rem-add'));
    expect(await screen.findByText('Add a name and a time')).toBeTruthy();
    expect(await rows()).toEqual([]);
  });

  it('links a reminder to a meal from the words and keeps the meal words out of its name', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('rem-add-name')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('rem-add-name'), 'vitamin D after lunch');
    expect(await screen.findByTestId('rem-add-meal')).toBeTruthy();
    expect(screen.queryByTestId('rem-add-time')).toBeNull();
    await fireEvent.press(screen.getByTestId('rem-add-meal-gap-30'));
    await fireEvent.press(screen.getByTestId('rem-add'));
    await waitFor(async () => expect((await rows()).length).toBe(1));
    expect((await rows())[0]).toMatchObject({ title: 'vitamin D', meal: 'lunch', meal_side: 'after', meal_gap_min: 30 });
    expect(await screen.findByText('Reminder added, 30 min after lunch')).toBeTruthy();
  });

  it('turns a reminder off with its switch, and the row says off', async () => {
    const r = await addReminder(mockDb, 'u', { title: 'Stretch', time: '18:00', repeat: 'daily' });
    await show();
    await waitFor(() => expect(screen.getByText('Stretch')).toBeTruthy());
    await fireEvent.press(screen.getByRole('switch', { name: 'Turn Stretch on or off' }));
    await waitFor(async () => expect((await rows())[0].is_on).toBe(0));
    expect(await screen.findByText('Every day · off')).toBeTruthy();
    expect(r.id).toBeTruthy();
  });

  it('changes a reminder in its edit row, and Delete needs a second tap', async () => {
    const r = await addReminder(mockDb, 'u', { title: 'Stretch', time: '18:00', repeat: 'daily' });
    await show();
    await waitFor(() => expect(screen.getByTestId(`rem-row-${r.id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`rem-row-${r.id}`));
    await fireEvent.changeText(screen.getByTestId('rem-edit-name'), 'Stretch legs');
    await fireEvent.press(screen.getByTestId('rem-edit-days-6'));
    await fireEvent.press(screen.getByTestId('rem-edit-days-0'));
    await fireEvent.press(screen.getByTestId('rem-edit-save'));
    await waitFor(async () => expect((await rows())[0]).toMatchObject({ title: 'Stretch legs', days: '0,6' }));
    expect(await screen.findByText(/^Weekends · next /)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`rem-row-${r.id}`));
    await fireEvent.press(screen.getByTestId('rem-edit-delete'));
    expect((await rows()).length).toBe(1);
    expect(screen.getByText('Tap again')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rem-edit-delete'));
    await waitFor(async () => expect(await rows()).toEqual([]));
    expect(await screen.findByText('Reminder deleted')).toBeTruthy();
  });

  it('opens Alerts and the water plan, and the water switch turns water reminders off', async () => {
    const onClose = jest.fn(); const onOpenAlerts = jest.fn(); const onOpenWaterPlan = jest.fn();
    await show({ onClose, onOpenAlerts, onOpenWaterPlan });
    await waitFor(() => expect(screen.getByTestId('rem-alerts')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('rem-alerts'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenAlerts).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('rem-wp'));
    expect(onOpenWaterPlan).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('switch', { name: 'Water reminders' }));
    await waitFor(async () => expect(await getRemindersEnabled(mockDb, 'u')).toBe(false));
    expect(mockSync.cancel).toHaveBeenCalled();
  });

  it('sends a test alert', async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId('rem-test')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('rem-test'));
    await waitFor(() => expect(mockSync.test).toHaveBeenCalled());
  });

  it('asks Android first when alerts are off, then opens Android settings if it still says no', async () => {
    mockSync.allowed = false;
    await show();
    await waitFor(() => expect(screen.getByText('Android is not allowing notifications for Parn. Turn them on in Android settings.')).toBeTruthy());
    await fireEvent.press(screen.getByRole('switch', { name: 'Alerts on this phone' }));
    await waitFor(() => expect(mockSync.ask).toHaveBeenCalled());
    await waitFor(() => expect(mockOpenSettings).toHaveBeenCalled());
  });
});

describe('the Reminders sheet health parts', () => {
  afterEach(() => healthSet(null));

  it('shows the warning card when something on the phone can stop reminders, with Fix opening Alerts', async () => {
    const alerts = jest.fn();
    healthSet({ st: { notes: false }, ctx: { anyCall: false, alertsOn: true } });
    await show({ onOpenAlerts: alerts });
    expect(await screen.findByText('Some reminders may not ring')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rem-health-fix'));
    expect(alerts).toHaveBeenCalled();
  });

  it('lists Phone setup rows as On or Allow', () => {
    expect(setupRows(null)).toEqual([]);
    expect(setupRows({ notes: true, fullScreen: false, restricted: false, bucket: 10 })).toEqual([
      { key: 'notes', on: true }, { key: 'battery', on: true }, { key: 'full', on: false },
    ]);
    // Daily Log Next's order, with Alarms and reminders, and Optimised battery use as Allow.
    expect(setupRows({ notes: true, exact: false, fullScreen: true, restricted: false, bucket: 10, unrestricted: false })).toEqual([
      { key: 'notes', on: true }, { key: 'exact', on: false }, { key: 'battery', on: false }, { key: 'full', on: true },
    ]);
  });

  it('opens the right page from each Allow', () => {
    const calls: string[] = [];
    setPhoneSetupNativeForTests({ openExactAlarmSettings: () => { calls.push('exact'); return true; }, askBattery: () => { calls.push('askBattery'); return true; }, openBattery: () => { calls.push('openBattery'); return true; } });
    fixSetupRow('exact');
    fixSetupRow('battery');
    expect(calls).toEqual(['exact', 'askBattery']);
    // No question on this phone: the battery fix (question or App info) instead.
    setPhoneSetupNativeForTests({ askBattery: () => false, openBattery: () => { calls.push('openBattery'); return true; } });
    fixSetupRow('battery');
    expect(calls).toEqual(['exact', 'askBattery', 'openBattery']);
    setPhoneSetupNativeForTests(null);
  });

  it('puts the add form first when opened to add one', async () => {
    await show({ addFirst: true });
    await screen.findByTestId('rem-add-panel');
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('rem-add-panel')).toBeLessThan(tree.indexOf('rem-phone'));
  });
});
