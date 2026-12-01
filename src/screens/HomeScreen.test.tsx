import { render, screen, waitFor } from '@testing-library/react-native';
import { HomeScreen } from './HomeScreen';

const RAW = 'Error: fetch failed';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
jest.mock('../theme', () => ({
  useTheme: () => ({
    colors: { background: '#fff', surface: '#fff', text: '#000', muted: '#666', border: '#ccc', primary: '#060', onPrimary: '#fff', success: '#060', warning: '#a50', offline: '#555' },
    radius: { sm: 8, md: 12, pill: 999 },
    touchTarget: 48,
    font: () => 16,
    scene: { glass: 'rgba(255,255,255,0.97)', overlay: { morning: 'rgba(0,0,0,0)', afternoon: 'rgba(0,0,0,0)', evening: 'rgba(0,0,0,0)', night: 'rgba(0,0,0,0)' } },
  }),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: async () => undefined }));
jest.mock('../lib/homeData', () => ({
  loadHomeData: async () => ({ foods: [], supplements: [], notes: [], todosToday: [], todosDay: [], week: [], streak: { current: 0, best: 0 }, checkIn: null }),
}));
jest.mock('../lib/prefs', () => ({ getCopyTodayEnabled: async () => false }));
jest.mock('../lib/dailyActions', () => ({ deleteEntry: async () => undefined, tickTodo: async () => undefined }));
jest.mock('../sync/supabaseRemote', () => ({ supabaseRemote: {} }));
jest.mock('../sync/engine', () => ({
  getSyncStatus: async () => ({ pending: 2, lastSyncAt: null }),
  syncNow: async () => ({ ok: false, error: RAW }),
}));
jest.mock('../db', () => ({
  getDb: async () => ({}),
  canEdit: () => false,
  dayTotal: async () => 0,
  getDailyGoal: async () => 2500,
  getWaterUnits: async () => ({ glass: 250, cup: 200, katori: 150 }),
  listLogsForDay: async () => [],
  getPlanPrefs: async () => ({ slotMinutes: 60, stopHours: 2 }),
  getProfile: async () => null,
  logsBetween: async () => [],
}));
jest.mock('../lib/planData', () => ({
  loadPlan: async () => ({
    reason: 'onSchedule',
    settings: {},
    plan: { state: 'active', dayKey: '2026-03-10', consumedMl: 0, goalMl: 2500, wakeAt: null, cutoffAt: null, slots: [], nextSip: null },
  }),
}));

describe('Home sync errors', () => {
  it('never shows the raw sync error text; the amber Waiting dot is shown and the error goes to the log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<HomeScreen name="Asha" userId="u1" restoreFailed={false} />);
    await waitFor(() => expect(warn).toHaveBeenCalledWith(`[sync] ${RAW}`), { timeout: 4000 });
    expect(screen.getByText('sync.waiting')).toBeTruthy();
    expect(screen.queryByText(/fetch failed/)).toBeNull();
    expect(screen.queryByText(/Sync problem/)).toBeNull();
    warn.mockRestore();
  });
});
