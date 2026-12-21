import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { shells } from '../water/walk';
import { emitShoreAnim, onScreen, seaY, tide } from './shore';
import { ShoreStrip } from './ShoreStrip';

jest.mock('../db', () => ({ getDb: async () => ({}) }));
jest.mock('../db/profile', () => ({ getSetting: async () => null, setSetting: async () => undefined }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const reanimated = require('react-native-reanimated') as { useReducedMotion: () => boolean };
afterEach(() => jest.restoreAllMocks());

const moving = (props: { motion?: boolean; active?: boolean; total?: number } = {}) =>
  render(
    <MotionProvider enabled={props.motion ?? true}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ShoreStrip userId="u" list={shells({ '2026-12-19': props.total ?? 1000 }, '2026-12-19', 2500)} total={props.total ?? 1000} goal={2500} now={new Date(2026, 11, 19, 10)} onOpenDay={jest.fn()} active={props.active} />
      </ThemeProvider>
    </MotionProvider>,
  );
const crab = () => screen.getByTestId(/^home-crab-/).props.nativeID as string;

const show = (total: number, onOpenDay = jest.fn()) =>
  render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ShoreStrip userId="u" list={shells({ '2026-12-18': 2600, '2026-12-19': total }, '2026-12-19', 2500)} total={total} goal={2500} now={new Date(2026, 11, 19, 10)} onOpenDay={onOpenDay} />
      </ThemeProvider>
    </MotionProvider>,
  );

it('shows seven shells that open their day, and a crab that matches the tide', async () => {
  const onOpenDay = jest.fn();
  await show(1000, onOpenDay);
  expect(screen.getByTestId('home-shore')).toBeTruthy();
  expect(screen.getAllByTestId(/^home-shell-/)).toHaveLength(7);
  expect(screen.getByTestId('home-crab-walk')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-shell-2026-12-18'));
  expect(onOpenDay).toHaveBeenCalledWith('2026-12-18');
});

it('has the crab dance at the goal and dig before any water', async () => {
  await show(2600);
  expect(screen.getByTestId('home-crab-dance')).toBeTruthy();
  await show(0);
  expect(screen.getByTestId('home-crab-dig')).toBeTruthy();
});

it('never takes Home down: an error shows a short line instead', async () => {
  const err = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
        <ShoreStrip userId="u" list={null as never} total={0} goal={2500} now={new Date(2026, 11, 19, 10)} onOpenDay={jest.fn()} />
      </ThemeProvider>
    </MotionProvider>,
  );
  expect(screen.getByTestId('home-shore-off')).toBeTruthy();
  err.mockRestore();
});

it('moves only while it can be seen, with motion allowed and the Settings switch on', async () => {
  await moving();
  expect(crab()).toBe('shore-moving');
  await moving({ active: false });
  expect(crab()).toBe('shore-still');
  await moving({ motion: false });
  expect(crab()).toBe('shore-still');
  const reduce = jest.spyOn(reanimated, 'useReducedMotion').mockReturnValue(true);
  await moving();
  expect(crab()).toBe('shore-still');
  reduce.mockRestore();
  await moving();
  await act(async () => emitShoreAnim(false));
  expect(crab()).toBe('shore-still');
  await act(async () => emitShoreAnim(true));
  expect(crab()).toBe('shore-moving');
});

it('raises the sea with today\'s water', async () => {
  await moving({ total: 500 });
  const low = screen.getByTestId('home-shore-sea').props.d as string;
  expect(low.startsWith(`M0 ${seaY(tide(500, 2500))} `)).toBe(true);
  await moving({ total: 2000 });
  const high = screen.getByTestId('home-shore-sea').props.d as string;
  expect(high.startsWith(`M0 ${seaY(tide(2000, 2500))} `)).toBe(true);
  expect(seaY(tide(2000, 2500))).toBeLessThan(seaY(tide(500, 2500)));
});

it('counts the shore as off screen once it is scrolled out of view', () => {
  const box = { y: 600, h: 200 };
  expect(onScreen(box, { y: 0, h: 800 })).toBe(true);
  expect(onScreen(box, { y: 0, h: 500 })).toBe(false);
  expect(onScreen(box, { y: 900, h: 800 })).toBe(false);
  expect(onScreen(null, { y: 0, h: 800 })).toBe(true);
  expect(onScreen(box, { y: 0, h: 0 })).toBe(true);
});
