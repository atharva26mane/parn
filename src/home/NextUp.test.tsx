import { fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { homeModel } from './model';
import { NextUpCard } from './NextUp';
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const day = '2026-12-12';
const now = new Date(2026, 11, 12, 11, 0);

describe('Next up with a bottle open', () => {
  it('names the mark and time, and its one main button logs that step', async () => {
    const model = homeModel({ now, today: day, plan: null, todos: [], reminders: [], bottle: { at: new Date(2026, 11, 12, 11, 30), ml: 150, mark: 2, due: false } });
    const onLog = jest.fn();
    await render(
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <NextUpCard model={model} now={now} onLog={onLog} onDone={jest.fn()} onOpenWater={jest.fn()} />
        </ThemeProvider>
      </MotionProvider>,
    );
    expect(screen.getByText(/^Drink to mark 2 by 11:30/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Log 150 ml'));
    expect(onLog).toHaveBeenCalledWith(150);
  });
});
