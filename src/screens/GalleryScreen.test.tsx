import { fireEvent, render, screen } from '@testing-library/react-native';
import { MotionProvider } from '../theme/motion';
import { buildTheme, ThemeProvider } from '../theme/core';
import { THEME_NAMES } from '../theme/palettes';
import { GalleryScreen } from './GalleryScreen';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('design gallery', () => {
  test.each(THEME_NAMES.flatMap((n) => [[n, false], [n, true]] as const))('draws every part in %s (dark: %s)', async (name, dark) => {
    await render(<ThemeProvider theme={buildTheme({ name, dark })}><MotionProvider enabled={false}><GalleryScreen visible onClose={() => undefined} /></MotionProvider></ThemeProvider>);
    expect(screen.getByRole('header', { name: 'gallery.title' })).toBeTruthy();
    expect(screen.getByLabelText('kit.askAi')).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });

  test('switching theme and mode inside the gallery', async () => {
    await render(<ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}><MotionProvider enabled={false}><GalleryScreen visible onClose={() => undefined} /></MotionProvider></ThemeProvider>);
    await fireEvent.press(screen.getByRole('radio', { name: 'settings.paletteValues.volcano' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'gallery.dark' }));
    expect(screen.getByRole('radio', { name: 'gallery.dark' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'settings.paletteValues.volcano' }).props.accessibilityState.selected).toBe(true);
  });

  test('follows the app theme when it changes after opening', async () => {
    const view = (name: 'forest' | 'volcano', dark: boolean) => <ThemeProvider theme={buildTheme({ name, dark })}><MotionProvider enabled={false}><GalleryScreen visible onClose={() => undefined} /></MotionProvider></ThemeProvider>;
    const { rerender } = await render(view('forest', false));
    await rerender(view('volcano', true));
    expect(screen.getByRole('radio', { name: 'settings.paletteValues.volcano' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'gallery.dark' }).props.accessibilityState.selected).toBe(true);
  });
});
