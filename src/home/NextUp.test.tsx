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
          <NextUpCard model={model} now={now} onLog={onLog} onDone={jest.fn()} onOpenWater={jest.fn()} onOpenTodos={jest.fn()} onOpenReminders={jest.fn()} />
        </ThemeProvider>
      </MotionProvider>,
    );
    expect(screen.getByText(/^Drink to mark 2 by 11:30/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Drank it'));
    expect(onLog).toHaveBeenCalledWith(150);
    expect(screen.getByText('Bottle plan')).toBeTruthy();
  });
});

describe('Next up after a urine log', () => {
  const show = (model: ReturnType<typeof homeModel>) =>
    render(
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <NextUpCard model={model} now={now} onLog={jest.fn()} onDone={jest.fn()} onOpenWater={jest.fn()} onOpenTodos={jest.fn()} onOpenReminders={jest.fn()} />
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

describe('Next up as in Daily Log Next', () => {
  const show = (model: ReturnType<typeof homeModel>, on: Partial<Record<'onOpenTodos' | 'onOpenReminders' | 'onDone' | 'onOpenWater', jest.Mock>> = {}) =>
    render(
      <MotionProvider enabled={false}>
        <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
          <NextUpCard model={model} now={now} onLog={jest.fn()} onDone={on.onDone ?? jest.fn()} onOpenWater={on.onOpenWater ?? jest.fn()} onOpenTodos={on.onOpenTodos ?? jest.fn()} onOpenReminders={on.onOpenReminders ?? jest.fn()} />
        </ThemeProvider>
      </MotionProvider>,
    );
  const glass = (total: number) => ({ total, goal: 2500, wake: '07:00', bed: '23:00', glass: 250 });

  it('the first glass of the day: Due now, Drank it and Water plan', async () => {
    await show(homeModel({ now, today: day, plan: null, todos: [], reminders: [], glass: glass(0) }));
    expect(screen.getByText('Due now')).toBeTruthy();
    expect(screen.getByText('Drink 250 ml')).toBeTruthy();
    expect(screen.getByText('Your first glass of the day')).toBeTruthy();
    expect(screen.getByText('Drank it')).toBeTruthy();
    expect(screen.getByText('Water plan')).toBeTruthy();
  });

  it('a plan sip names its size in words', async () => {
    const sip = { at: new Date(2026, 11, 12, 11, 30), ml: 180 };
    const plan = { state: 'active' as const, dayKey: day, consumedMl: 0, goalMl: 2500, wakeAt: null, cutoffAt: null, slots: [sip], nextSip: sip, baseGoalMl: 2500, goalPct: 0, signalMl: 0, signalKinds: [], signalLimited: false, slowUntil: null };
    await show(homeModel({ now, today: day, plan, todos: [], reminders: [] }));
    expect(screen.getByText('A small glass')).toBeTruthy();
    expect(screen.getByText(/^11:30.*, in 30 min$/)).toBeTruthy();
  });

  it('a to-do: Mark done and To-do list', async () => {
    const onDone = jest.fn();
    const onOpenTodos = jest.fn();
    await show(homeModel({ now, today: day, plan: null, todos: [{ id: 't1', title: 'Call the bank', due_day_key: day, done: 0, time: '11:30' }], reminders: [] }), { onDone, onOpenTodos });
    expect(screen.getByText('To-do')).toBeTruthy();
    await fireEvent.press(screen.getByText('Mark done'));
    expect(onDone).toHaveBeenCalledWith('t1');
    await fireEvent.press(screen.getByText('To-do list'));
    expect(onOpenTodos).toHaveBeenCalled();
  });

  it('a reminder has only the quiet Reminders button', async () => {
    const onOpenReminders = jest.fn();
    await show(homeModel({ now, today: day, plan: null, todos: [], reminders: [{ id: 'r', title: 'Vitamin D', time: '12:00', repeat: 'daily', once_day_key: null }] }), { onOpenReminders });
    expect(screen.getByText('Reminder')).toBeTruthy();
    expect(screen.queryByText('Drank it')).toBeNull();
    await fireEvent.press(screen.getByText('Reminders'));
    expect(onOpenReminders).toHaveBeenCalled();
  });

  it('nothing left: All set', async () => {
    await show(homeModel({ now, today: day, plan: null, todos: [], reminders: [], glass: glass(2500) }));
    expect(screen.getByText('All set')).toBeTruthy();
    expect(screen.getByText('Nothing else is planned for today.')).toBeTruthy();
  });
});
