import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { WaterUnitsSheet } from './WaterUnitsSheet';

jest.mock('../db', () => ({ getDb: jest.fn(() => Promise.resolve({})), getWaterUnits: jest.fn(() => Promise.resolve({ glass: 250, cup: 150, katori: 120 })), saveWaterUnits: jest.fn(() => Promise.resolve()) }));
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: jest.fn() }));
jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { saveWaterUnits } = jest.requireMock<{ saveWaterUnits: jest.Mock }>('../db');
const theme = buildTheme({ name: 'forest', dark: false });
const show = (onClose = jest.fn(), onSaved = jest.fn()) =>
  render(<GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={theme}><WaterUnitsSheet visible userId="u1" onClose={onClose} onSaved={onSaved} /></ThemeProvider></MotionProvider></GestureHandlerRootView>);

beforeEach(() => jest.clearAllMocks());

test('loads the saved sizes into the rows', async () => {
  await show();
  await waitFor(() => expect(screen.getByTestId('water-units-glass').props.value).toBe('250'));
  expect(screen.getByTestId('water-units-katori').props.value).toBe('120');
});

test('a size out of range is said in words and not saved', async () => {
  await show();
  await waitFor(() => expect(screen.getByTestId('water-units-cup').props.value).toBe('150'));
  await fireEvent.changeText(screen.getByTestId('water-units-cup'), '5');
  await act(async () => { fireEvent.press(screen.getByTestId('water-units-save')); });
  expect(screen.getByText('water.errors.units')).toBeTruthy();
  expect(saveWaterUnits).not.toHaveBeenCalled();
});

test('Save keeps the sizes and closes', async () => {
  const onClose = jest.fn();
  const onSaved = jest.fn();
  await show(onClose, onSaved);
  await waitFor(() => expect(screen.getByTestId('water-units-glass').props.value).toBe('250'));
  await fireEvent.changeText(screen.getByTestId('water-units-glass'), '300');
  await act(async () => { fireEvent.press(screen.getByTestId('water-units-save')); });
  expect(onSaved).toHaveBeenCalledWith({ glass: 300, cup: 150, katori: 120 });
  expect(onClose).toHaveBeenCalled();
});
