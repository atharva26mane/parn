import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { UndoToast } from './UndoToast';

jest.mock('../lib/waterActions', () => ({ removeWater: jest.fn(() => Promise.resolve()), keepApart: jest.fn(() => Promise.resolve()) }));
jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { removeWater, keepApart } = jest.requireMock<{ removeWater: jest.Mock; keepApart: jest.Mock }>('../lib/waterActions');
const theme = buildTheme({ name: 'forest', dark: false });
const show = (bottle: 'ask' | null = null, onDone = jest.fn()) =>
  render(<MotionProvider enabled={false}><ThemeProvider theme={theme}><UndoToast logId="w1" userId="u1" ml={250} slowDown={false} bottle={bottle} onDone={onDone} /></ThemeProvider></MotionProvider>);

beforeEach(() => jest.clearAllMocks());

test('Undo removes the log and says so', async () => {
  await show();
  expect(screen.getByText('water.logged')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('undo-toast-undo')); });
  expect(removeWater).toHaveBeenCalledWith('u1', 'w1');
  expect(screen.getByText('water.undone')).toBeTruthy();
});

test('Keep it apart shows only while a bottle is open', async () => {
  await show();
  expect(screen.queryByTestId('undo-keep-apart')).toBeNull();
  await show('ask');
  await act(async () => { fireEvent.press(screen.getByTestId('undo-keep-apart')); });
  expect(keepApart).toHaveBeenCalledWith('u1', 'w1');
  expect(screen.getByText('waterScreen.bottle.keptApart')).toBeTruthy();
});

test('closes by itself after the undo time', async () => {
  jest.useFakeTimers();
  const onDone = jest.fn();
  await show(null, onDone);
  act(() => { jest.advanceTimersByTime(5000); });
  expect(onDone).toHaveBeenCalled();
  jest.useRealTimers();
});
