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

describe('Next up after a urine log', () => {
  const show = (model: ReturnType<typeof homeModel>) =>
    render(
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <NextUpCard model={model} now={now} onLog={jest.fn()} onDone={jest.fn()} onOpenWater={jest.fn()} />
        </ThemeProvider>
      </MotionProvider>,
    );
  const sip = { at: new Date(2026, 11, 12, 11, 15), ml: 200 };
  const base = { state: 'active' as const, dayKey: day, consumedMl: 0, goalMl: 2500, wakeAt: null, cutoffAt: null, slots: [sip], nextSip: sip, baseGoalMl: 2500, goalPct: 0, signalMl: 0, signalKinds: [], signalLimited: false, slowUntil: null };

  it('says the sip moved sooner and why', async () => {
    await show(homeModel({ now, today: day, plan: { ...base, urine: { dir: 'sooner', at: new Date(2026, 11, 12, 10, 50) } }, todos: [], reminders: [] }));
    expect(screen.getByText(/^Moved sooner: darker urine at 10:50/)).toBeTruthy();
  });
  it('says the sips were spaced out and why', async () => {
    await show(homeModel({ now, today: day, plan: { ...base, urine: { dir: 'later', at: new Date(2026, 11, 12, 10, 50), count: 3 } }, todos: [], reminders: [] }));
    expect(screen.getByText('Spaced out: very light urine, 3 visits in 2 hours')).toBeTruthy();
  });
  it('says nothing more when urine did not move the plan', async () => {
    await show(homeModel({ now, today: day, plan: base, todos: [], reminders: [] }));
    expect(screen.queryByText(/darker urine|Spaced out/)).toBeNull();
  });
});
