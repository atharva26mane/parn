import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { BottleCard } from './BottleCard';
import type { BottleData } from './bottleStore';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);
const theme = buildTheme({ name: 'forest', dark: false });
const show = (bottle: BottleData, now: Date, extra: { onDone?: jest.Mock; onHoldDone?: jest.Mock; onStartNew?: jest.Mock; onStart?: jest.Mock; onSetup?: jest.Mock; onChangeSize?: jest.Mock } = {}) =>
  render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <BottleCard bottle={bottle} day="2026-12-13" now={now} onSetup={extra.onSetup ?? jest.fn()} onStart={extra.onStart ?? jest.fn()} onChangeSize={extra.onChangeSize} onDone={extra.onDone ?? jest.fn()} onFinishIn={jest.fn()} onFinish={jest.fn()} onUndo={jest.fn()} onHoldDone={extra.onHoldDone} onStartNew={extra.onStartNew} />
      </ThemeProvider>
    </MotionProvider>,
  );

// Its own file: a press in the test renderer leaves the kit's press stand-in behind for the next test.
describe('bottle row', () => {
  it('no bottle: Set up; a set size: Start, and a tap on the row changes the size', async () => {
    const onSetup = jest.fn();
    const onStart = jest.fn();
    const onChangeSize = jest.fn();
    const first = await show({ size: 0, open: null, last: null, loggedMl: 0 }, at(9), { onSetup });
    expect(screen.getByText('Track a whole bottle')).toBeTruthy();
    fireEvent.press(screen.getByTestId('bottle-setup'));
    expect(onSetup).toHaveBeenCalled();
    first.unmount();
    await show({ size: 750, open: null, last: null, loggedMl: 0 }, at(9), { onStart, onChangeSize });
    expect(screen.getByText('750 ml bottle')).toBeTruthy();
    expect(screen.queryByTestId('bottle-plan')).toBeNull();
    fireEvent.press(screen.getByTestId('bottle-start'));
    expect(onStart).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('bottle-row'));
    expect(onChangeSize).toHaveBeenCalled();
  });
});
