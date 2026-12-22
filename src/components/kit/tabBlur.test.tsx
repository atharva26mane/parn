import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Platform, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { BLUR_LAYERS, TabBar, TabBlurTarget } from './TabBar';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('expo-blur', () => {
  const { createElement, forwardRef } = jest.requireActual('react') as typeof import('react');
  const V = (jest.requireActual('react-native') as { View: React.ComponentType<Record<string, unknown>> }).View;
  return {
    BlurView: (p: Record<string, unknown>) => createElement(V, { testID: p.testID, intensity: p.intensity, style: p.style }),
    BlurTargetView: forwardRef<unknown, { children?: React.ReactNode }>((p, ref) => createElement(V, { ref, testID: 'blur-target' }, p.children)),
  };
});

const theme = buildTheme({ name: 'forest', dark: false });
const show = async (ui: ReactElement) => render(<GestureHandlerRootView><ThemeProvider theme={theme}>{ui}</ThemeProvider></GestureHandlerRootView>);
const bar = <TabBar current="Home" onTab={() => undefined} onPlus={() => undefined} plusLabel="Add" tabs={[{ key: 'Home', label: 'Home' }, { key: 'Water', label: 'Water' }]} />;
const realOS = Platform.OS;
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

afterEach(() => setOS(realOS));

describe('tab bar blur (DLN .edge-blur)', () => {
  it('keeps the plain fade off Android, with no blur target wrapper', async () => {
    setOS('ios');
    await show(<><TabBlurTarget><Text>page</Text></TabBlurTarget>{bar}</>);
    expect(screen.getByText('page')).toBeTruthy();
    expect(screen.queryByTestId('blur-target')).toBeNull();
    expect(screen.queryByTestId('tab-blur-14')).toBeNull();
  });

  it('on Android draws the four blur layers over the focused screen, strongest at the bottom', async () => {
    setOS('android');
    await show(<><TabBlurTarget><Text>page</Text></TabBlurTarget>{bar}</>);
    expect(screen.getByTestId('blur-target')).toBeTruthy();
    const fade = 118 + 20;
    for (const l of BLUR_LAYERS) {
      const v = screen.getByTestId(`tab-blur-${l.px}`);
      expect(v.props.intensity).toBe(l.px);
      expect(JSON.stringify(v.props.style)).toContain(`"height":${Math.round(fade * l.h)}`);
    }
  });

  it('on Android without a wrapped screen shows only the fade', async () => {
    setOS('android');
    await show(bar);
    expect(screen.queryByTestId('tab-blur-1.5')).toBeNull();
  });
});
