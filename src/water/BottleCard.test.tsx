import { render, screen } from '@testing-library/react-native';
import '../i18n';
import { catchUp, startBottle } from '../logic/bottle';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { BottleCard } from './BottleCard';
import type { BottleData } from './bottleStore';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);
const theme = buildTheme({ name: 'forest', dark: false });
const show = (bottle: BottleData, now: Date) =>
  render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <BottleCard bottle={bottle} day="2026-12-13" now={now} onSetup={jest.fn()} onStart={jest.fn()} onDone={jest.fn()} onFinishIn={jest.fn()} onFinish={jest.fn()} onUndo={jest.fn()} />
      </ThemeProvider>
    </MotionProvider>,
  );

describe('bottle card', () => {
  it('says the new finish time when the plan moved later', async () => {
    const open = catchUp(startBottle(1000, at(12).getTime(), 0), at(15).getTime(), 0, at(23).getTime(), 20);
    await show({ size: 1000, open, last: null, loggedMl: 0 }, at(15));
    expect(screen.getByText(/^New finish /)).toBeTruthy();
    expect(screen.getByText(/finish moved later/)).toBeTruthy();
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
