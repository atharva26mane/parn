import { fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { ScheduledRemindersScreen } from './ScheduledRemindersScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockResync = jest.fn(async () => undefined);
jest.mock('../reminders', () => ({ emitRemindersChanged: () => undefined, onRemindersChanged: () => () => undefined, resyncReminders: () => mockResync() }));
jest.mock('../lib/waterEvents', () => ({ onWaterChanged: () => () => undefined }));
const mockOverview = { match: false, emptyReason: null as string | null, today: [{ id: 'a', at: new Date(2026, 11, 14, 9, 0), ml: 250, snoozed: true }], tomorrow: [] as unknown[] };
jest.mock('../reminders/overviewData', () => ({ loadRemindersOverview: async () => mockOverview }));

it('shows the match line, the queued alerts with a Snoozed tag, and Fix now', async () => {
  await render(
    <GestureHandlerRootView><MotionProvider enabled={false}><ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
      <ScheduledRemindersScreen visible userId="u" onClose={() => undefined} />
    </ThemeProvider></MotionProvider></GestureHandlerRootView>,
  );
  expect(await screen.findByText('Reminders do not match your plan')).toBeTruthy();
  expect(screen.getByText('09:00, 250 ml')).toBeTruthy();
  expect(screen.getByText('Snoozed')).toBeTruthy();
  expect(screen.getByText('No reminders')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('scheduled-fix'));
  expect(mockResync).toHaveBeenCalled();
});
