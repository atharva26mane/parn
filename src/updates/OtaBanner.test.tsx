import { fireEvent, render, screen } from '@testing-library/react-native';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { OtaBanner, OtaBannerView } from './OtaBanner';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  isEmbeddedLaunch: false,
  createdAt: null,
  checkForUpdateAsync: jest.fn(() => Promise.resolve({ isAvailable: true, isRollBackToEmbedded: false })),
  fetchUpdateAsync: jest.fn(() => Promise.resolve({ isNew: true, isRollBackToEmbedded: false })),
  reloadAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));

const Updates = jest.requireMock<{ checkForUpdateAsync: jest.Mock; reloadAsync: jest.Mock }>('expo-updates');
const theme = buildTheme({ name: 'forest', dark: false });
const wrap = (el: React.ReactElement) => render(<MotionProvider enabled={false}><ThemeProvider theme={theme}>{el}</ThemeProvider></MotionProvider>);

beforeEach(() => jest.clearAllMocks());

test('Restart and the X call back; texts come from the ota group', async () => {
  const onRestart = jest.fn();
  const onClose = jest.fn();
  await wrap(<OtaBannerView onRestart={onRestart} onClose={onClose} />);
  expect(screen.getByText('ota.ready')).toBeTruthy();
  expect(screen.getByText('ota.readyText')).toBeTruthy();
  fireEvent.press(screen.getByTestId('ota-restart'));
  expect(onRestart).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByLabelText('ota.close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('in tests (as on web and in development) Home shows nothing and never asks the server', async () => {
  await wrap(<OtaBanner />);
  expect(screen.queryByTestId('ota-banner')).toBeNull();
  expect(Updates.checkForUpdateAsync).not.toHaveBeenCalled();
  expect(Updates.reloadAsync).not.toHaveBeenCalled();
});
