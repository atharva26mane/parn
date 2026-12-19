import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MoreScreen } from './MoreScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../db', () => ({ getDb: async () => ({}), getDailyGoal: async () => 2500 }));
jest.mock('../share/ShareSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return { ShareSheet: ({ visible }: { visible: boolean }) => (visible ? <Text>share open</Text> : null) };
});
jest.mock('../history/InsightsSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return { InsightsSheet: ({ visible }: { visible: boolean }) => (visible ? <Text>insights open</Text> : null) };
});

it('lists the places and Settings, each opening its own sheet or page', async () => {
  const p = { onOpenPlans: jest.fn(), onOpenReminders: jest.fn(), onOpenTrack: jest.fn(), onOpenWeight: jest.fn(), onOpenDay: jest.fn(), onOpenSettings: jest.fn() };
  await render(<ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}><MoreScreen userId="u" {...p} /></ThemeProvider>);
  expect(screen.getByText('More')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tile-plans'));
  await fireEvent.press(screen.getByTestId('tile-reminders'));
  await fireEvent.press(screen.getByTestId('tile-habits'));
  await fireEvent.press(screen.getByTestId('tile-weight'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  expect(p.onOpenPlans).toHaveBeenCalled();
  expect(p.onOpenReminders).toHaveBeenCalled();
  expect(p.onOpenTrack).toHaveBeenCalledWith('habits');
  expect(p.onOpenWeight).toHaveBeenCalled();
  expect(p.onOpenSettings).toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('tile-insights'));
  expect(await screen.findByText('insights open')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('more-share'));
  expect(await screen.findByText('share open')).toBeTruthy();
});
