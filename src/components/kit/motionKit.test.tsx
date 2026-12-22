import { act, render, screen } from '@testing-library/react-native';
import { buildTheme, ThemeProvider } from '../../theme/core';
import { MotionProvider } from '../../theme/motion';
import { shouldCloseOnDrag } from './BottomSheet';
import { bumpScaleAt } from './CountDot';
import { Glimmer, GLIMMER_COLORS, glimmerPieces } from './Glimmer';
import { swipeArmPx, swipeLimit } from './SwipeRow';
import { toastDuration } from './Toast';

jest.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t: (key: string) => key }) }));

describe('kit motion (Daily Log Next rules)', () => {
  test('a sheet closes past a quarter of its height, or on a quick flick after 24 px', () => {
    expect(shouldCloseOnDrag(101, 0, 400)).toBe(true);
    expect(shouldCloseOnDrag(99, 0, 400)).toBe(false);
    expect(shouldCloseOnDrag(30, 700, 400)).toBe(true);
    expect(shouldCloseOnDrag(20, 900, 400)).toBe(false);
  });

  test('a toast stays 2.6 s, or 5 s when it has an action', () => {
    expect(toastDuration({})).toBe(2600);
    expect(toastDuration({ actionLabel: 'Undo', onAction: () => undefined })).toBe(5000);
  });

  test('a swipe arms past max(80 px, 30% of the width) and follows the finger up to 85%', () => {
    expect(swipeArmPx(200)).toBe(80);
    expect(swipeArmPx(400)).toBe(120);
    expect(swipeLimit(-500, 400)).toBe(-340);
    expect(swipeLimit(50, 400)).toBe(50);
  });

  test('count dot bump: 1, 1.3 at 40%, 1', () => {
    expect(bumpScaleAt(0)).toBe(1);
    expect(bumpScaleAt(0.4)).toBeCloseTo(1.3);
    expect(bumpScaleAt(1)).toBe(1);
  });

  test('glimmer pieces: every third a star, upward bias, distances within spread..2*spread', () => {
    let i = 0;
    const seq = [0.25, 0.5, 0.5, 0.1];
    const pieces = glimmerPieces(6, 70, GLIMMER_COLORS, () => seq[i++ % seq.length]);
    expect(pieces.map((p) => p.star)).toEqual([true, false, false, true, false, false]);
    expect(pieces[0].color).toBe(GLIMMER_COLORS[0]);
    // angle 0.25 turn (straight down), distance 70 + 0.5*70 = 105, minus the 30 px lift.
    expect(pieces[0].dx).toBe(0);
    expect(pieces[0].dy).toBe(75);
    for (const p of glimmerPieces(22, 70)) {
      const d = Math.hypot(p.dx, p.dy + 30);
      expect(d).toBeGreaterThanOrEqual(69);
      expect(d).toBeLessThanOrEqual(141);
      expect(p.delay).toBeLessThanOrEqual(90);
    }
  });

  test('glimmer draws nothing with motion off and still says it is done', async () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    const theme = buildTheme({ name: 'forest', dark: false });
    await render(<ThemeProvider theme={theme}><MotionProvider enabled={false}><Glimmer x={10} y={10} onDone={onDone} /></MotionProvider></ThemeProvider>);
    expect(screen.toJSON()).toBeNull();
    await act(async () => { jest.runAllTimers(); });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
