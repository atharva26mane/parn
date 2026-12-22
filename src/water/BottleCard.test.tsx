import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { catchUp, startBottle } from '../logic/bottle';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { BottleCard, bottleMarks } from './BottleCard';
import { stepChoices } from './BottleSheet';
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

describe('bottle card', () => {
  it('says the new finish time when the plan moved later', async () => {
    const open = catchUp(startBottle(1000, at(12).getTime(), 0), at(15).getTime(), 0, at(23).getTime(), 20);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(15));
    // Daily Log Next's catch-up words: the label, "Drink N ml now" and the line under it.
    expect(screen.getByText('Catch up')).toBeTruthy();
    expect(screen.getByText(/^Drink \d+ ml now$/)).toBeTruthy();
    expect(screen.getByText(/^Catching up: 1,000 ml left, at most 250 ml every 20 min\. New finish .+\.$/)).toBeTruthy();
    expect(screen.queryByText(/NOW/)).toBeNull();
  });

  it('says kindly where the steps stop before bed', async () => {
    const open = catchUp(startBottle(1000, at(19).getTime(), 0), at(20).getTime(), 0, at(23).getTime(), 20);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(20));
    expect(screen.getByText(/2 hours before bed/)).toBeTruthy();
  });

  it('says that is enough for today once no step is left before bed', async () => {
    const open = catchUp(startBottle(1000, at(19).getTime(), 0), at(21, 30).getTime(), 0, at(23).getTime(), 20);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(21, 30));
    expect(screen.getByText('That is enough for today')).toBeTruthy();
  });
});

describe('bottle card, Daily Log Next PR 40 and 41', () => {
  it('shows the big bottle and how much is left', async () => {
    const open = startBottle(1000, at(9).getTime(), 0);
    await show({ size: 1000, open, last: null, loggedMl: 200 }, at(9, 40));
    expect(screen.getByTestId('bottle-big', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('800 ml left of 1,000 ml')).toBeTruthy();
    expect(screen.getByText('800')).toBeTruthy();
  });

  it('splits into a bottle row with one Finish button and the bottle plan card with "Drank it"; the steps are not repeated here', async () => {
    const open = startBottle(1000, at(9).getTime(), 0);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(9, 20));
    expect(screen.getByText('1,000 ml bottle')).toBeTruthy();
    expect(screen.getByText(/^Since .+ · 20 min$/)).toBeTruthy();
    expect(screen.getByTestId('bottle-finish')).toBeTruthy();
    expect(screen.getByTestId('bottle-plan')).toBeTruthy();
    expect(screen.getByText('Drank it')).toBeTruthy();
    expect(screen.getByText(/^Drink to mark 1 by /)).toBeTruthy();
    expect(screen.getByText(/^\d+ ml · finish by .+ · 1,000 ml left$/)).toBeTruthy();
    expect(screen.queryByTestId('bottle-steps-toggle')).toBeNull();
    expect(screen.getByTestId('bottle-finish-in')).toBeTruthy();
  });

  it('nothing left to log: Finish bottle and Start new bottle', async () => {
    const onStartNew = jest.fn();
    const open = { ...startBottle(1000, at(9).getTime(), 0), done: 99 };
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(11), { onStartNew });
    expect(screen.getByText('All sips done')).toBeTruthy();
    expect(screen.getByTestId('bottle-finish')).toBeTruthy();
    fireEvent.press(screen.getByTestId('bottle-start-new'));
    expect(onStartNew).toHaveBeenCalled();
  });

  it('marks every 100 ml, numbers every 200 ml', () => {
    expect(bottleMarks(500)).toEqual([{ ml: 100, long: false }, { ml: 200, long: true }, { ml: 300, long: false }, { ml: 400, long: true }]);
  });

  it('hold amounts: half, the plan and one and a half times', () => {
    expect(stepChoices(200)).toEqual([100, 200, 300]);
    expect(stepChoices(5)).toEqual([5, 10]);
  });
  // Last in this file: a long press in the test renderer leaves the press state of the kit's motion stand-in behind.
  it('a tap on Drank it logs the step; a hold asks for another amount', async () => {
    const onDone = jest.fn();
    const onHoldDone = jest.fn();
    const open = startBottle(1000, at(9).getTime(), 0);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(9, 20), { onDone, onHoldDone });
    fireEvent.press(screen.getByTestId('bottle-done'));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent(screen.getByTestId('bottle-done'), 'longPress');
    expect(onHoldDone).toHaveBeenCalledWith(onDone.mock.calls[0][0]);
  });

});
