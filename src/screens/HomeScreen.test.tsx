import { render, screen, waitFor } from '@testing-library/react-native';
import { HomeScreen } from './HomeScreen';

const RAW = 'Error: fetch failed';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));
jest.mock('../theme', () => ({
  useMotionEnabled: () => false,
  motion: { fast: 120, base: 220, slow: 420, ring: 700 },
  useTheme: () => ({
    colors: { background: '#fff', surface: '#fff', text: '#000', muted: '#666', border: '#ccc', primary: '#060', onPrimary: '#fff', primaryDark: '#040', primarySoft: '#dfd', error: '#a00', success: '#060', warning: '#a50', offline: '#555' },
    spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
    radius: { sm: 8, md: 12, lg: 20, sheet: 28, pill: 999 },
    touchTarget: 48,
    font: () => 16,
  }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: { View, createAnimatedComponent: (c: unknown) => c }, useSharedValue: (v: number) => ({ value: v, set(n: number) { this.value = n; } }), useAnimatedStyle: () => ({}), useAnimatedProps: () => ({}), withTiming: (v: number) => v, Easing: { bezier: () => undefined }, useReducedMotion: () => false };
});
jest.mock('./InboxScreen', () => ({ InboxScreen: () => null }));
jest.mock('../icons', () => ({ Icon: () => null }));
jest.mock('../components/AddWaterSheet', () => ({ AddWaterSheet: () => null }));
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
  listTodosForToday: async () => [],
  getSetting: async () => '1',
  listFoodForDay: async () => [],
  listActivityForDay: async () => [],
  listTodosForDay: async () => [],
  getCheckIn: async () => null,
  setSetting: async () => undefined,
  setTodoDone: async () => ({}),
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
    await render(<HomeScreen name="Asha" userId="u1" restoreFailed={false} />);
    await waitFor(() => expect(warn).toHaveBeenCalledWith(`[sync] ${RAW}`), { timeout: 4000 });
    expect(screen.getByText('sync.waiting')).toBeTruthy();
    expect(screen.queryByText(/fetch failed/)).toBeNull();
    expect(screen.queryByText(/Sync problem/)).toBeNull();
    warn.mockRestore();
  });
});
