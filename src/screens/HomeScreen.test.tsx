import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { healthSet } from '../reminders/health';
import { HomeScreen } from './HomeScreen';

const RAW = 'Error: fetch failed';
const mockLog = jest.fn(async (_u: string, ml: number) => ({ log: { id: 'w1' }, ml, slowDown: false }));

const mockTodos = jest.fn(async (): Promise<unknown[]> => []);
const mockReminders = jest.fn(async (): Promise<unknown[]> => []);
const mockDone = jest.fn(async () => undefined);
const mockCheckIn = jest.fn(async (): Promise<unknown> => null);
const mockSleep = jest.fn(async (): Promise<unknown> => null);
jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => undefined },
  useTranslation: () => ({ t: (key: string, o?: { returnObjects?: boolean }) => (o?.returnObjects && key === 'home.proverbs' ? ['Proverb one', 'Proverb two'] : key), i18n: { language: 'en' } }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined, useIsFocused: () => true, NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
jest.mock('../sync/supabaseRemote', () => ({ supabaseRemote: {} }));
jest.mock('../sync/engine', () => ({
  getSyncStatus: async () => ({ pending: 2, lastSyncAt: null }),
  syncNow: async () => ({ ok: false, error: RAW }),
}));
jest.mock('../lib/waterActions', () => ({ logWater: (u: string, ml: number) => mockLog(u, ml) }));
jest.mock('../db/wellbeing', () => ({ getSleepRecord: () => mockSleep(), listFeelForDay: async () => [], removeWellbeing: async () => undefined, restoreWellbeing: async () => undefined }));
jest.mock('../checkin/deckData', () => ({
  routineAndContext: async () => ({
    dayKey: '2026-12-13',
    routine: { wake: '06:30', bed: '23:00', meals: {} },
    slots: { done: {} },
    ctx: { welcomeAnswered: false, eaten: () => false },
    name: 'Asha',
    enabled: true,
  }),
}));
jest.mock('../home/prefs', () => ({ getSlots: async () => ({ done: {} }), lineOfDay: async () => 0, markSlot: async () => undefined }));
jest.mock('../reminders/mealCtx', () => ({ loadMealCtx: async () => ({ times: {}, ctx: { usual: { breakfast: '08:30', lunch: '13:15', dinner: '20:30' }, logged: () => ({}), fired: () => false } }) }));
jest.mock('../water/bottleStore', () => ({ loadBottle: async () => ({ size: 0, open: null, last: null, loggedMl: 0 }) }));
jest.mock('../track/useTrack', () => ({ useTrack: () => ({ data: { meds: [], taken: new Set(), habits: [], ticks: new Set() }, changed: () => undefined }) }));
jest.mock('../forest/badges', () => ({ runBadges: async () => ({ badges: {}, earned: [] }) }));
jest.mock('../social/FriendsCard', () => ({ FriendsCard: () => null }));
jest.mock('../social/FriendsSheet', () => ({ FriendsSheet: () => null }));
jest.mock('../db', () => ({
  getDb: async () => ({}),
  getCheckIn: () => mockCheckIn(),
  canEdit: () => false,
  dayTotalsBetween: async () => ({}),
  getDailyGoal: async () => 2500,
  getWaterUnits: async () => ({ glass: 250, cup: 200, katori: 150, bottle: 0 }),
  listLogsForDay: async () => [],
  listFoodForDay: async () => [],
  listSupplementsForDay: async () => [],
  listActivityForDay: async () => [],
  listBodySignalsForDay: async () => [],
  listNotesForDay: async () => [],
  listTodosForToday: () => mockTodos(),
  listReminders: () => mockReminders(),
  getPlanPrefs: async () => ({ slotMinutes: 60, stopHours: 2 }),
  getProfile: async () => null,
  logsBetween: async () => [],
  setTodoDone: () => mockDone(),
  deleteEntry: async () => undefined,
  restoreEntry: async () => undefined,
  addTodo: async () => undefined,
  editTodo: async () => undefined,
  LIMITS: { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120 },
}));
jest.mock('../db/profile', () => {
  const kept = new Map<string, string>();
  return { ...jest.requireActual('../db/profile'), getSetting: async (_db: unknown, k: string) => kept.get(k) ?? null, setSetting: async (_db: unknown, k: string, v: string) => { kept.set(k, v); } };
});
jest.mock('../lib/planData', () => ({
  loadPlan: async () => ({ reason: 'onSchedule', settings: {}, plan: null }),
}));

const theme = buildTheme({ name: 'forest', dark: false });
const renderHome = (onLogSleep?: () => void) => render(<GestureHandlerRootView><ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} onLogSleep={onLogSleep} /></ToastProvider></ThemeProvider></GestureHandlerRootView>);

describe('Home', () => {
  it('shows the shore in Forest: a shell opens that day, and the crab stops once the shore is scrolled off screen', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const onOpenDay = jest.fn();
    await render(<GestureHandlerRootView><ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} onOpenDay={onOpenDay} /></ToastProvider></ThemeProvider></GestureHandlerRootView>);
    await screen.findByTestId('home-shore');
    const shells = screen.getAllByTestId(/^home-shell-/);
    expect(shells).toHaveLength(7);
    await fireEvent.press(shells[6]);
    expect(onOpenDay).toHaveBeenCalledWith(shells[6].props.testID.replace('home-shell-', ''));
    const crab = () => screen.getByTestId(/^home-crab-/).props.nativeID as string;
    expect(crab()).toBe('shore-moving');
    await fireEvent(screen.getByTestId('home-card-shore'), 'layout', { nativeEvent: { layout: { x: 0, y: 900, width: 360, height: 200 } } });
    await fireEvent.scroll(screen.getByTestId('home-scroll'), { nativeEvent: { contentOffset: { x: 0, y: 0 }, layoutMeasurement: { width: 360, height: 700 }, contentSize: { width: 360, height: 2000 } } });
    expect(crab()).toBe('shore-still');
    await fireEvent.scroll(screen.getByTestId('home-scroll'), { nativeEvent: { contentOffset: { x: 0, y: 500 }, layoutMeasurement: { width: 360, height: 700 }, contentSize: { width: 360, height: 2000 } } });
    expect(crab()).toBe('shore-moving');
    warn.mockRestore();
  });

  it('never shows the raw sync error text; the amber Waiting dot is shown and the error goes to the log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHome();
    await waitFor(() => expect(warn).toHaveBeenCalledWith(`[sync] ${RAW}`), { timeout: 4000 });
    expect(screen.getByText('sync.waiting')).toBeTruthy();
    expect(screen.queryByText(/fetch failed/)).toBeNull();
    warn.mockRestore();
  });

  it('shows the hero (proverb, greeting, date, bell), the week and Next up; the first glass logs water', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 9, 0), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    await renderHome();
    expect(await screen.findByText('home.hero.greet.morning')).toBeTruthy();
    expect(screen.getByText(/^Proverb (one|two)$/)).toBeTruthy();
    expect(screen.getByText('Sun 13 Dec')).toBeTruthy();
    expect(screen.getByTestId('home-bell')).toBeTruthy();
    expect(screen.getByTestId('home-week')).toBeTruthy();
    expect(await screen.findByText('home.firstGlass')).toBeTruthy();
    expect(screen.queryByText('home.waterToday')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-next-drank'));
    await waitFor(() => expect(mockLog).toHaveBeenCalledWith('u1', 250));
    jest.useRealTimers();
    warn.mockRestore();
  });

  it("after 12:00 shows Log last night's sleep while the welcome is open; it opens the welcome and goes once answered", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 14, 0), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    const onLogSleep = jest.fn();
    const first = await renderHome(onLogSleep);
    await fireEvent.press(await screen.findByTestId('home-log-sleep'));
    expect(onLogSleep).toHaveBeenCalled();
    expect(screen.getByText('welcome.cardTitle')).toBeTruthy();
    expect(screen.queryByTestId('home-morning')).toBeNull();
    first.unmount();
    await new Promise((r) => setTimeout(r, 0));
    mockCheckIn.mockResolvedValue({ status: 'done' });
    mockSleep.mockResolvedValue({ id: 's', dayKey: '2026-12-13', bed: '23:00', wake: '07:00', hours: 8, quality: 4, skipped: false, src: 'welcome', savedAt: '' });
    await renderHome(onLogSleep);
    expect(await screen.findByText('welcome.quality.4 \u00b7 8h \u00b7 welcome.upAt')).toBeTruthy();
    expect(screen.queryByTestId('home-log-sleep')).toBeNull();
    mockCheckIn.mockResolvedValue(null);
    mockSleep.mockResolvedValue(null);
    jest.useRealTimers();
    warn.mockRestore();
  });

  it("in the morning the welcome screen asks, so Home has no sleep card; the morning check-in shows as a row, as in Daily Log Next", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 8, 0), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    await renderHome();
    await waitFor(() => expect(screen.getByTestId('home-next-drank')).toBeTruthy());
    expect(screen.queryByTestId('home-log-sleep')).toBeNull();
    expect(screen.getByTestId('home-checkin')).toBeTruthy();
    expect(screen.getByText('checkin.deck.title.wake')).toBeTruthy();
    jest.useRealTimers();
    warn.mockRestore();
  });

  it("lists today's to-dos with why each is late, and the bell counts reminders due within the hour", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 10, 0), doNotFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    mockTodos.mockResolvedValue([
      { id: 'a', title: 'Pay the bill', due_day_key: '2026-12-13', done: 0, done_at: null, time: '09:00', daily_id: null, due: 'today', carried: false },
      { id: 'b', title: 'Call the bank', due_day_key: '2026-12-13', done: 0, done_at: null, time: '11:00', daily_id: null, due: 'today', carried: false },
    ]);
    mockReminders.mockResolvedValue([{ id: 'r', title: 'Vitamin D', time: '10:30', repeat: 'daily', once_day_key: null }]);
    await renderHome();
    expect(await screen.findByText('Pay the bill')).toBeTruthy();
    expect(screen.getByText('home.todayTodos')).toBeTruthy();
    expect(screen.getByText('home.todoSub.wasDue')).toBeTruthy();
    expect(screen.getByText('home.todoSub.todo')).toBeTruthy();
    expect(screen.getByLabelText('home.bellCount')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-todo-tick-a'));
    await waitFor(() => expect(mockDone).toHaveBeenCalled());
    await fireEvent.press(screen.getByTestId('home-bell'));
    expect(await screen.findByText('home.updates.reminders')).toBeTruthy();
    expect(screen.getByText('Vitamin D')).toBeTruthy();
    mockTodos.mockResolvedValue([]);
    mockReminders.mockResolvedValue([]);
    jest.useRealTimers();
    warn.mockRestore();
  });
  it('shows the Today strip, and Customise Home hides a card', async () => {
    await renderHome();
    expect(await screen.findByTestId('home-today')).toBeTruthy();
    expect(screen.getByTestId('home-today-sleep')).toHaveTextContent(/home.strip.log/);
    await fireEvent.press(screen.getByTestId('home-customise'));
    await fireEvent.press(screen.getByTestId('home-custom-show-week'));
    await waitFor(() => expect(screen.queryByTestId('home-week')).toBeNull());
    await fireEvent.press(screen.getByTestId('home-custom-reset'));
    await waitFor(() => expect(screen.getByTestId('home-week')).toBeTruthy());
  });

  it('shows the reminder health card after Customise Home; with several problems Fix opens Alerts', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const open = jest.fn();
    healthSet({ st: { notes: false, channels: [{ id: 'water', name: 'Water', on: false }] }, ctx: { anyCall: false, alertsOn: true } });
    await render(<GestureHandlerRootView><ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} onOpenAlerts={open} /></ToastProvider></ThemeProvider></GestureHandlerRootView>);
    expect(await screen.findByText('alerts.health.warnTitle')).toBeTruthy();
    const ids: string[] = [];
    type Node = { props?: { testID?: string }; children?: (Node | string)[] | null };
    const walk = (n: Node | Node[] | string | null) => {
      if (!n || typeof n === 'string') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.props?.testID) ids.push(n.props.testID);
      (n.children ?? []).forEach(walk);
    };
    walk(screen.toJSON() as Node | Node[] | null);
    expect(ids.indexOf('home-customise')).toBeLessThan(ids.indexOf('home-health'));
    await fireEvent.press(screen.getByTestId('home-health-fix'));
    expect(open).toHaveBeenCalled();
    healthSet({ st: { notes: true }, ctx: { anyCall: false, alertsOn: true } });
    await waitFor(() => expect(screen.queryByTestId('home-health')).toBeNull());
    healthSet(null);
    warn.mockRestore();
  });

  it('with one problem Fix opens that phone setting at once, and Hide for today hides the card', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const send = jest.spyOn(Linking, 'sendIntent').mockImplementation(async () => undefined);
    const open = jest.fn();
    healthSet({ st: { notes: false }, ctx: { anyCall: false, alertsOn: true } });
    await render(<GestureHandlerRootView><ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} onOpenAlerts={open} /></ToastProvider></ThemeProvider></GestureHandlerRootView>);
    await screen.findByTestId('home-health');
    await fireEvent.press(screen.getByTestId('home-health-fix'));
    expect(send).toHaveBeenCalledWith('android.settings.APP_NOTIFICATION_SETTINGS', expect.anything());
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('home.health.hide'));
    await waitFor(() => expect(screen.queryByTestId('home-health')).toBeNull());
    healthSet(null);
    send.mockRestore();
    warn.mockRestore();
  });

  it('a tap on a day of the week strip opens History on that day', async () => {
    const onOpenDay = jest.fn();
    await render(<GestureHandlerRootView><ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} onOpenDay={onOpenDay} /></ToastProvider></ThemeProvider></GestureHandlerRootView>);
    await screen.findByTestId('home-week');
    const days = screen.getAllByRole('button').filter((b) => /^kit\.weekdayLong\./.test(String(b.props.accessibilityLabel ?? '')));
    const past = days.find((b) => !b.props.accessibilityState?.disabled);
    expect(past).toBeTruthy();
    if (past) await fireEvent.press(past);
    expect(onOpenDay).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  });
});
