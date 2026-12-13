import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { HomeScreen } from './HomeScreen';

const RAW = 'Error: fetch failed';
const mockLog = jest.fn(async (_u: string, ml: number) => ({ log: { id: 'w1' }, ml, slowDown: false }));

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
jest.mock('../sync/supabaseRemote', () => ({ supabaseRemote: {} }));
jest.mock('../sync/engine', () => ({
  getSyncStatus: async () => ({ pending: 2, lastSyncAt: null }),
  syncNow: async () => ({ ok: false, error: RAW }),
}));
jest.mock('../lib/waterActions', () => ({ logWater: (u: string, ml: number) => mockLog(u, ml) }));
jest.mock('../db/wellbeing', () => ({ getSleepRecord: async () => null, listFeelForDay: async () => [], removeWellbeing: async () => undefined, restoreWellbeing: async () => undefined }));
jest.mock('../home/prefs', () => ({ getSlots: async () => ({ done: {} }), lineOfDay: async () => 0, markSlot: async () => undefined }));
jest.mock('../reminders/mealCtx', () => ({ loadMealCtx: async () => ({ times: {}, ctx: { usual: { breakfast: '08:30', lunch: '13:15', dinner: '20:30' }, logged: () => ({}), fired: () => false } }) }));
jest.mock('../water/bottleStore', () => ({ loadBottle: async () => ({ size: 0, open: null, last: null, loggedMl: 0 }) }));
jest.mock('../db', () => ({
  getDb: async () => ({}),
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
  listTodosForToday: async () => [],
  listReminders: async () => [],
  getPlanPrefs: async () => ({ slotMinutes: 60, stopHours: 2 }),
  getProfile: async () => null,
  logsBetween: async () => [],
  setTodoDone: async () => undefined,
  LIMITS: { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120 },
}));
jest.mock('../lib/planData', () => ({
  loadPlan: async () => ({ reason: 'onSchedule', settings: {}, plan: null }),
}));

const theme = buildTheme({ name: 'forest', dark: false });
const renderHome = () => render(<ThemeProvider theme={theme}><ToastProvider><HomeScreen name="Asha" userId="u1" restoreFailed={false} /></ToastProvider></ThemeProvider>);

describe('Home', () => {
  it('never shows the raw sync error text; the amber Waiting dot is shown and the error goes to the log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHome();
    await waitFor(() => expect(warn).toHaveBeenCalledWith(`[sync] ${RAW}`), { timeout: 4000 });
    expect(screen.getByText('sync.waiting')).toBeTruthy();
    expect(screen.queryByText(/fetch failed/)).toBeNull();
    warn.mockRestore();
  });

  it('shows the greeting, the all-set card and the water card, and an amount chip logs water', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHome();
    expect(await screen.findByText(/^home\.greeting\./)).toBeTruthy();
    expect(screen.getByText('home.allSet')).toBeTruthy();
    expect(screen.getByText('home.waterToday')).toBeTruthy();
    expect(screen.getByText('home.logged.empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-add-250'));
    await waitFor(() => expect(mockLog).toHaveBeenCalledWith('u1', 250));
    warn.mockRestore();
  });
});
