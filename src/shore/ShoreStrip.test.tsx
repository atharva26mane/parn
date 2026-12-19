import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { shells } from '../water/walk';
import { ShoreStrip } from './ShoreStrip';

jest.mock('../db', () => ({ getDb: async () => ({}) }));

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
