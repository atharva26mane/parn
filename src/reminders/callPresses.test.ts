import { setCallNativeForTests } from './call';
import { handleCallPresses } from './callPresses';
import { installFakeCallNative } from './fakeCallNative';

const mockCalls: string[] = [];
jest.mock('../db/expoDb', () => ({ getDb: async () => ({}), lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('./actions', () => ({ handleDone: async () => { mockCalls.push('water-done'); return true; }, handleSnooze: async () => { mockCalls.push('water-snooze'); return true; } }));
jest.mock('./bottleActions', () => ({
  isBottleStep: (d: { bottle?: string } | null) => !!d && typeof d.bottle === 'string',
  handleBottleDone: async () => { mockCalls.push('bottle-done'); return true; },
  handleBottleSnooze: async () => { mockCalls.push('bottle-snooze'); return true; },
}));
jest.mock('./todoAlerts', () => ({
  isTodoAlert: (d: { kind?: string } | null) => !!d && d.kind === 'todo',
  todoScheduler: async () => async () => undefined,
  handleTodoDone: async () => { mockCalls.push('todo-done'); return true; },
  handleTodoSnooze: async () => { throw new Error('broken'); },
}));
jest.mock('./sync', () => ({ deps: () => ({}), bottleDeps: () => ({}), waterApiFor: async () => ({}), bottleSchedulerFor: async () => async () => undefined }));
jest.mock('./callSpec', () => ({ callLook: async () => ({}) }));
jest.mock('./customSync', () => ({
  isCustomAlert: (d: { kind?: string } | null) => !!d && d.kind === 'custom',
  scheduleCustomCall: (_l: unknown, id: string) => { mockCalls.push(`custom-snooze ${id}`); },
}));
const mockWater = jest.fn();
const mockDay = jest.fn();
jest.mock('../lib/waterEvents', () => ({ emitWaterChanged: () => mockWater() }));
jest.mock('../lib/dayEvents', () => ({ emitDayChanged: () => mockDay() }));

afterEach(() => { setCallNativeForTests(null); mockCalls.length = 0; mockWater.mockReset(); mockDay.mockReset(); });

describe('presses on call-like alerts', () => {
  it('sends each press to the right handler, once, and tells open screens', async () => {
    const fake = installFakeCallNative();
    fake.press('water:1', 'done', { userId: 'u', slot: 'water:1', ml: 150, lang: 'en' });
    fake.press('bottle:1', 'snooze', { bottle: 'b1', userId: 'u' });
    fake.press('todo:1', 'done', { kind: 'todo', userId: 'u', todoId: 't' });
    fake.press('custom:1', 'snooze', { kind: 'custom', userId: 'u', id: 'custom:1', title: 'x', lang: 'en' });
    fake.press('custom:2', 'done', { kind: 'custom', userId: 'u', id: 'custom:2', title: 'x', lang: 'en' });
    fake.press('odd', 'done', { what: 1 });
    expect(await handleCallPresses()).toBe(6);
    expect(mockCalls).toEqual(['water-done', 'bottle-snooze', 'todo-done', 'custom-snooze customsnooze:custom:1']);
    expect(mockWater).toHaveBeenCalledTimes(1);
    expect(mockDay).toHaveBeenCalledTimes(1);
    expect(await handleCallPresses()).toBe(0);
  });

  it('one failing press does not stop the others', async () => {
    const fake = installFakeCallNative();
    fake.press('todo:1', 'snooze', { kind: 'todo', userId: 'u', todoId: 't' });
    fake.press('bottle:1', 'done', { bottle: 'b1', userId: 'u' });
    expect(await handleCallPresses()).toBe(2);
    expect(mockCalls).toEqual(['bottle-done']);
  });
});
