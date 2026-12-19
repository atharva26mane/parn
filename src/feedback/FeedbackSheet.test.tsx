import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import type { FeedbackRow } from './feedback';
import { FeedbackSheet } from './FeedbackSheet';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

const show = async (insert: (r: FeedbackRow) => Promise<string | null>, onClose = jest.fn()) => {
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <ToastProvider><FeedbackSheet visible userId="u" onClose={onClose} insert={insert} /></ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
  return onClose;
};

it('asks for a message first, then sends an idea or a problem and closes', async () => {
  const rows: FeedbackRow[] = [];
  const onClose = await show(async (r) => { rows.push(r); return null; });
  await fireEvent.press(screen.getByTestId('feedback-send'));
  expect(await screen.findByText('Write a message first')).toBeTruthy();
  await fireEvent.press(screen.getByText('Problem'));
  await fireEvent.changeText(screen.getByTestId('feedback-text'), 'Reminder came late');
  await fireEvent.press(screen.getByTestId('feedback-send'));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(rows[0]).toMatchObject({ user_id: 'u', kind: 'bug', message: 'Reminder came late' });
  expect(await screen.findByText('Thank you. Sent.')).toBeTruthy();
});

it('keeps the message when sending fails', async () => {
  const onClose = await show(async () => 'offline');
  await fireEvent.changeText(screen.getByTestId('feedback-text'), 'More themes please');
  await fireEvent.press(screen.getByTestId('feedback-send'));
  expect(await screen.findByText('Could not send. Try again.')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByTestId('feedback-text').props.value ?? screen.getByDisplayValue('More themes please')).toBeTruthy();
});
