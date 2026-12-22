import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MoreScreen } from './MoreScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../db', () => ({ getDb: async () => ({}), getDailyGoal: async () => 2500 }));
function mockSheet(name: string) {
  const { Text } = jest.requireActual('react-native');
  return function Sheet({ visible }: { visible: boolean }) { return visible ? <Text>{`${name} open`}</Text> : null; };
}
jest.mock('../share/ShareSheet', () => ({ ShareSheet: mockSheet('share') }));
jest.mock('../history/InsightsSheet', () => ({ InsightsSheet: mockSheet('insights') }));
jest.mock('../track/MedsSheet', () => ({ MedsSheet: mockSheet('meds') }));
jest.mock('../track/HabitsSheet', () => ({ HabitsSheet: mockSheet('habits') }));
jest.mock('./WeightSheet', () => ({ WeightSheet: mockSheet('weight') }));

const props = () => ({ onOpenPlans: jest.fn(), onOpenReminders: jest.fn(), onOpenTrack: jest.fn(), onOpenWeight: jest.fn(), onOpenDay: jest.fn(), onOpenSettings: jest.fn() });
const wrap = (p: ReturnType<typeof props>) => <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}><MoreScreen userId="u" {...p} /></ThemeProvider>;

it('lists the places and Settings, each opening its own sheet or page', async () => {
  const p = props();
  await render(wrap(p));
  expect(screen.getByText('More')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tile-plans'));
  await fireEvent.press(screen.getByTestId('tile-reminders'));
  await fireEvent.press(screen.getByTestId('more-settings'));
  expect(p.onOpenPlans).toHaveBeenCalled();
  expect(p.onOpenReminders).toHaveBeenCalled();
  expect(p.onOpenSettings).toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('tile-insights'));
  expect(await screen.findByText('insights open')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('more-share'));
  expect(await screen.findByText('share open')).toBeTruthy();
});

it('opens Medicines, Habits and Weight over More instead of jumping to Home', async () => {
  const p = props();
  await render(wrap(p));
  await fireEvent.press(screen.getByTestId('tile-meds'));
  expect(await screen.findByText('meds open')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tile-habits'));
  expect(await screen.findByText('habits open')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tile-weight'));
  expect(await screen.findByText('weight open')).toBeTruthy();
  expect(p.onOpenTrack).not.toHaveBeenCalled();
  expect(p.onOpenWeight).not.toHaveBeenCalled();
});

it("keeps Daily Log Next's order: tiles, then Share today above Invite a friend", async () => {
  await render(wrap(props()));
  const ids = screen.getAllByTestId(/^(tile-|more-)/).map((n) => n.props.testID as string);
  const order = ids.filter((id, i) => ids.indexOf(id) === i && id !== 'more-page');
  expect(order).toEqual(['tile-insights', 'tile-plans', 'tile-forest', 'tile-friends', 'tile-reminders', 'tile-meds', 'tile-habits', 'tile-weight', 'more-share', 'more-invite', 'more-settings']);
});
