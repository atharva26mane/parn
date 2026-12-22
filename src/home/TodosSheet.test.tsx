import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { addTodo } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { Db, Todo } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { TodosSheet } from './TodosSheet';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable: P } = jest.requireActual('react-native') as { Pressable: typeof Pressable };
  return { __esModule: true, default: ({ onChange }: { onChange: (e: unknown, d?: Date) => void }) => <P testID="time-picker" onPress={() => onChange({}, new Date(2026, 11, 14, 18, 30))} /> };
});

const theme = buildTheme({ name: 'forest', dark: false });
const show = () => render(
  <GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}>
    <TodosSheet visible userId="u" onClose={() => undefined} />
  </ThemeProvider></MotionProvider></GestureHandlerRootView>,
);
const rows = () => mockDb.all<Todo>('SELECT * FROM todos WHERE deleted_at IS NULL ORDER BY created_at');

beforeEach(async () => {
  mockDb = await createTestDb();
});

describe('the To-do sheet', () => {
  it('starts with the add form and the empty line', async () => {
    await show();
    await waitFor(() => expect(screen.getByText('Nothing here yet. Write what you want to do and pick when.')).toBeTruthy());
    expect(screen.getByText('To-do')).toBeTruthy();
    expect(screen.getByText('Every day')).toBeTruthy();
    expect(screen.getByText('Add a time for an alert')).toBeTruthy();
  });

  it('adds an every-day to-do with an alert time', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('home-todo-input'), 'Stretch');
    await fireEvent.press(screen.getByTestId('todo-when-daily'));
    await fireEvent.press(screen.getByTestId('todo-time'));
    await fireEvent.press(screen.getByTestId('time-picker'));
    expect(screen.getByText('Alert at 6:30 pm')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-todo-add'));
    await waitFor(async () => expect((await rows()).map((r) => [r.title, r.time, !!r.daily_id])).toEqual([['Stretch', '18:30', true]]));
    await waitFor(() => expect(screen.getByText('Daily')).toBeTruthy());
    expect(screen.getByText('6:30 pm')).toBeTruthy();
    expect(screen.getByLabelText('Today, 1')).toBeTruthy();
  });

  it('opens a row to move it, and hides done ones behind Show done', async () => {
    const t = await addTodo(mockDb, 'u', { title: 'Call the plumber', due: 'today' });
    await show();
    await waitFor(() => expect(screen.getByTestId(`todo-open-${t.id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`todo-open-${t.id}`));
    await fireEvent.press(screen.getByTestId(`todo-move-${t.id}-tomorrow`));
    await waitFor(() => expect(screen.getByTestId('todo-group-tomorrow')).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`todo-tick-${t.id}`));
    await waitFor(() => expect(screen.getByText('Show done (1)')).toBeTruthy(), { timeout: 3000 });
    expect(screen.queryByTestId(`todo-row-${t.id}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('todo-done-toggle'));
    expect(screen.getByTestId(`todo-row-${t.id}`)).toBeTruthy();
  });
});
