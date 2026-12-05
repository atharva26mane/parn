import { fireEvent, render } from '@testing-library/react-native';
import { Button } from './Button';
import { Chip } from './Chip';
import { Toggle } from './Toggle';
import { FacesRow, faceToScore, scoreToFace } from './FacesRow';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    useSharedValue: (v: number) => ({ value: v, set(n: number) { this.value = n; } }),
    useAnimatedStyle: () => ({}),
    useAnimatedProps: () => ({}),
    withTiming: (v: number) => v,
    Easing: { bezier: () => undefined },
    useReducedMotion: () => false,
  };
});
jest.mock('../../theme', () => {
  const { lightPalette } = jest.requireActual('../../theme/palettes');
  return {
    useTheme: () => ({ colors: lightPalette, spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 }, radius: { sm: 10, md: 16, lg: 20, sheet: 28, pill: 999 }, touchTarget: 44, font: () => 16 }),
    useMotionEnabled: () => false,
    motion: { fast: 120, base: 220, slow: 420, ring: 700, ease: undefined, spring: undefined },
  };
});

const wrap = (ui: React.ReactElement) => render(ui);

describe('ui components', () => {
  it('Button calls onPress and is labelled', async () => {
    const fn = jest.fn();
    const { getByLabelText } = await wrap(<Button label="Drank it" onPress={fn} />);
    await fireEvent.press(getByLabelText('Drank it'));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('Button does not fire when disabled', async () => {
    const fn = jest.fn();
    const { getByLabelText } = await wrap(<Button label="Go" onPress={fn} disabled />);
    await fireEvent.press(getByLabelText('Go'));
    expect(fn).not.toHaveBeenCalled();
  });
  it('Chip reports selected state', async () => {
    const { getByLabelText } = await wrap(<Chip label="Tea" selected onPress={() => {}} />);
    expect(getByLabelText('Tea').props.accessibilityState.selected).toBe(true);
  });
  it('Toggle flips the value', async () => {
    const fn = jest.fn();
    const { getByLabelText } = await wrap(<Toggle value={false} onChange={fn} accessibilityLabel="Reminders" />);
    await fireEvent.press(getByLabelText('Reminders'));
    expect(fn).toHaveBeenCalledWith(true);
  });
  it('FacesRow selects a face and maps scores 0-10', async () => {
    const fn = jest.fn();
    const labels: [string, string, string, string, string] = ['Awful', 'Low', 'Okay', 'Good', 'Great'];
    const { getByLabelText } = await wrap(<FacesRow value={null} onChange={fn} labels={labels} />);
    await fireEvent.press(getByLabelText('Good'));
    expect(fn).toHaveBeenCalledWith(3);
    expect(faceToScore(4)).toBe(10);
    expect(faceToScore(1)).toBe(2);
    expect(scoreToFace(8)).toBe(3);
    expect(scoreToFace(2)).toBe(1);
  });
});
