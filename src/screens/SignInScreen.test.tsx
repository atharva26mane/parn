import { render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { OpeningScreen, SignInScreen } from './SignInScreen';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('../lib/auth', () => ({ signInWithGoogle: jest.fn(async () => ({ ok: false, error: 'cancelled' })) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

test('renders with the kit even before any theme is chosen', async () => {
  await render(<GestureHandlerRootView><SignInScreen notice="sessionExpired" /></GestureHandlerRootView>);
  expect(screen.getByText('app.name')).toBeTruthy();
  expect(screen.getByText('signIn.sessionExpired')).toBeTruthy();
  expect(screen.getByTestId('sign-in-button')).toBeTruthy();
});

test('shows the Google mark, the account line and the two points', async () => {
  await render(<GestureHandlerRootView><SignInScreen /></GestureHandlerRootView>);
  expect(screen.getByTestId('google-mark', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('signIn.pick')).toBeTruthy();
  expect(screen.getByText('signIn.pointPrivate')).toBeTruthy();
  expect(screen.getByText('signIn.pointMedical')).toBeTruthy();
});

test('the opening state says what it is doing', async () => {
  await render(<OpeningScreen />);
  expect(screen.getByText('signIn.opening')).toBeTruthy();
});
