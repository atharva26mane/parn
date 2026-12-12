import { render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SignInScreen } from './SignInScreen';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('../lib/auth', () => ({ signInWithGoogle: jest.fn(async () => ({ ok: false, error: 'cancelled' })) }));

test('renders with the kit even before any theme is chosen', async () => {
  await render(<GestureHandlerRootView><SignInScreen notice="sessionExpired" /></GestureHandlerRootView>);
  expect(screen.getByText('signIn.title')).toBeTruthy();
  expect(screen.getByText('signIn.sessionExpired')).toBeTruthy();
  expect(screen.getByTestId('sign-in-button')).toBeTruthy();
});
