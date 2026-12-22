import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { WaterLog } from '../db';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { EditLogSheet, errorField } from './EditLogSheet';

const mockEditable = { value: true };
jest.mock('../db', () => ({ canEdit: () => mockEditable.value }));
jest.mock('../lib/waterActions', () => ({ changeWater: jest.fn(() => Promise.resolve()), removeWater: jest.fn(() => Promise.resolve()) }));
jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { changeWater, removeWater } = jest.requireMock<{ changeWater: jest.Mock; removeWater: jest.Mock }>('../lib/waterActions');
const theme = buildTheme({ name: 'forest', dark: false });
const log: WaterLog = { id: 'w1', user_id: 'u1', drink_type: 'water', amount_ml: 250, logged_at: new Date(Date.now() - 60 * 60_000).toISOString(), created_at: '', updated_at: '', deleted_at: null };
const show = (onClose = jest.fn(), onChanged = jest.fn()) =>
  render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><EditLogSheet log={log} userId="u1" onClose={onClose} onChanged={onChanged} /></ThemeProvider></MotionProvider></GestureHandlerRootView>);

beforeEach(() => { jest.clearAllMocks(); mockEditable.value = true; });

test('errors show under the box they belong to', () => {
  expect(errorField('amount')).toBe('amount');
  expect(errorField('time')).toBe('time');
  expect(errorField('date')).toBe('date');
  expect(errorField('future')).toBe('date');
  expect(errorField('tooOld')).toBe('date');
});

test('a wrong amount is said in words and nothing is saved', async () => {
  await show();
  await fireEvent.changeText(screen.getByTestId('edit-log-amount'), 'abc');
  await fireEvent.press(screen.getByTestId('edit-log-save'));
  expect(screen.getByText('water.errors.amount')).toBeTruthy();
  expect(changeWater).not.toHaveBeenCalled();
});

test('Save changes the log and closes', async () => {
  const onClose = jest.fn();
  const onChanged = jest.fn();
  await show(onClose, onChanged);
  await fireEvent.changeText(screen.getByTestId('edit-log-amount'), '300');
  await act(async () => { fireEvent.press(screen.getByTestId('edit-log-save')); });
  expect(changeWater).toHaveBeenCalledWith('u1', 'w1', expect.objectContaining({ amountMl: 300 }));
  expect(onChanged).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test('Delete asks first, then removes the log', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await show();
  await fireEvent.press(screen.getByTestId('edit-log-delete'));
  const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  expect(removeWater).not.toHaveBeenCalled();
  await act(async () => buttons.find((b) => b.text === 'water.delete')!.onPress!());
  expect(removeWater).toHaveBeenCalledWith('u1', 'w1');
});

test('an old log is read only', async () => {
  mockEditable.value = false;
  await show();
  expect(screen.getByText('water.readOnly')).toBeTruthy();
  expect(screen.queryByTestId('edit-log-save')).toBeNull();
});
