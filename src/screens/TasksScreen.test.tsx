import { Alert } from 'react-native';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TasksScreen } from './TasksScreen';

const mockTick = jest.fn(async () => undefined);
const mockDelete = jest.fn(async () => ({ kind: 'todo', id: 't1', action: 'deleted' }));
const mockOffer = jest.fn();
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: () => void) => jest.requireActual('react').useEffect(cb, [cb]) }));
jest.mock('../lib/useTodayKey', () => ({ useTodayKey: () => '2026-11-29' }));
jest.mock('../theme', () => ({
  useTheme: () => ({
    colors: { background: '#fff', surface: '#fff', text: '#000', muted: '#666', border: '#ccc', primary: '#060', onPrimary: '#fff', success: '#060', warning: '#a50', offline: '#555' },
    radius: { sm: 8, md: 12, pill: 999 }, touchTarget: 48, font: () => 16,
  }),
}));
jest.mock('../db/expoDb', () => ({ getDb: async () => ({}) }));
jest.mock('../db/todos', () => ({
  listTodoOverview: async () => ({
    today: [{ todo: { id: 't1', title: 'Call bank', done: 0, due: 'today', created_at: new Date().toISOString() }, group: 'today', carried: 'yesterday' }],
    tomorrow: [], week: [], done: [{ id: 't2', title: 'Old', done: 1, due: 'today', created_at: new Date().toISOString() }],
  }),
  TODO_DUES: ['today', 'tomorrow', 'week'],
}));
jest.mock('../lib/dailyActions', () => ({ tickTodo: (...a: unknown[]) => mockTick(...(a as [])), deleteEntry: (...a: unknown[]) => mockDelete(...(a as [])) }));
jest.mock('../lib/undoBus', () => ({ offerUndo: (...a: unknown[]) => mockOffer(...a) }));

afterEach(async () => { await cleanup(); jest.restoreAllMocks(); mockTick.mockClear(); mockDelete.mockClear(); mockOffer.mockClear(); });

describe('Tasks tab', () => {
  it('shows the sections, the carried label, and ticks a to-do', async () => {
    await render(<TasksScreen userId="u" onAdd={() => undefined} />);
    expect(await screen.findByText('Call bank')).toBeTruthy();
    expect(screen.getByText('todo.carried.yesterday')).toBeTruthy();
    expect(screen.getByText('tasks.done')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('todo.tick'));
    await waitFor(() => expect(mockTick).toHaveBeenCalledWith('u', 't1', true));
  });
  it('long-press asks first, then deletes and offers the 5-second undo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => { buttons?.find((b) => b.style === 'destructive')?.onPress?.(); });
    await render(<TasksScreen userId="u" onAdd={() => undefined} />);
    await fireEvent(await screen.findByLabelText(/Call bank/), 'longPress');
    expect(alert).toHaveBeenCalled();
    await waitFor(() => expect(mockOffer).toHaveBeenCalledWith({ kind: 'todo', id: 't1', action: 'deleted' }));
  });
  it('the Add button opens the to-do screen', async () => {
    const onAdd = jest.fn();
    await render(<TasksScreen userId="u" onAdd={onAdd} />);
    await fireEvent.press(await screen.findByLabelText('tasks.add'));
    expect(onAdd).toHaveBeenCalled();
  });
});
