import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { ShareSheet } from './ShareSheet';
import { sharePng } from './sharePng';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../db', () => ({ getDb: async () => ({}) }));
jest.mock('../lib/useTodayKey', () => ({ useTodayKey: () => '2026-12-19' }));
jest.mock('./sharePng', () => ({ sharePng: jest.fn(async () => true), svgPng: async () => 'AAAA' }));
jest.mock('./todayCard', () => ({
  ...jest.requireActual('./todayCard'),
  loadTodayCard: async () => ({ key: '2026-12-19', name: 'Asha', waterMl: 1850, goalMl: 2500, pct: 0.74, todosDone: 2, todosTotal: 3, sleep: 7.5, streak: 1 }),
}));

it('shows today as a picture and shares it as a PNG', async () => {
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <ToastProvider><ShareSheet visible userId="u" onClose={jest.fn()} /></ToastProvider>
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
  // SVG text is not a Text element, so read the drawn words from the tree.
  await waitFor(() => expect(screen.queryByText('Making your picture…')).toBeNull());
  expect(screen.getByText('Works with WhatsApp and Instagram stories.')).toBeTruthy();
  const drawn = JSON.stringify(screen.toJSON());
  for (const w of ["Asha's day", '1,850 ml', 'of 2,500 ml', '2 of 3', '7h 30m', 'day in a row', 'Saturday']) expect(drawn).toContain(w);
  await fireEvent.press(screen.getByTestId('share-go'));
  await waitFor(() => expect(sharePng).toHaveBeenCalledWith('parn-today-2026-12-19.png', 'AAAA'));
});
