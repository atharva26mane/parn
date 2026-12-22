import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { WeightSheet } from './WeightSheet';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../db', () => ({ getDb: async () => ({}) }));
jest.mock('../db/diary', () => ({ loadDiary: async () => ({}) }));
const mockSave = jest.fn(async () => []);
jest.mock('../home/saveCards', () => ({ saveOps: (...a: unknown[]) => mockSave(...(a as [])) }));

it('saves a weight line from More and says so', async () => {
  await render(
    <GestureHandlerRootView>
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <WeightSheet visible onClose={jest.fn()} userId="u1" />
        </ThemeProvider>
      </MotionProvider>
    </GestureHandlerRootView>,
  );
  await fireEvent.changeText(screen.getByTestId('weight-kg'), '72.5');
  await fireEvent.press(screen.getByTestId('weight-save'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith('u1', [expect.objectContaining({ table: 'entry', cat: 'weight' })]));
  expect(await screen.findByText('Weight saved')).toBeTruthy();
});
