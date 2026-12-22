import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import type { OpenBottle } from '../logic/bottle';
import { BOTTLE_SNOOZE_PREFIX, handleBottleDone, handleBottleSnooze, isBottleStep, type BottleActionDeps, type BottleStepData } from './bottleActions';

const now = new Date(2026, 11, 13, 15, 0);
const start = now.getTime() - 30 * 60_000;
const step: BottleStepData = { kind: 'bottle', userId: 'u', start, step: 2, mark: 3, ml: 250, last: false, lang: 'en' };
let db: Db;
let open: OpenBottle | null;
let deps: BottleActionDeps & { logWater: jest.Mock; schedule: jest.Mock; resync: jest.Mock; dismiss: jest.Mock };

beforeEach(async () => {
  db = await createTestDb();
  open = { start, size: 1000, by: start + 90 * 60_000, byAuto: true, done: 0 };
  deps = { db, logWater: jest.fn(async () => undefined), loadOpen: async () => open, schedule: jest.fn(async () => undefined), resync: jest.fn(async () => undefined), dismiss: jest.fn(async () => undefined), now: () => now };
});

describe('bottle step notification buttons', () => {
  it('knows its own data', () => {
    expect(isBottleStep(step)).toBe(true);
    expect(isBottleStep({ slot: 'x', ml: 200 })).toBe(false);
    expect(isBottleStep({ ...step, ml: 0 })).toBe(false);
  });

  it('Drank it logs the step once and moves the rest of the plan', async () => {
    expect(await handleBottleDone(step, 'n1', deps)).toBe(true);
    expect(await handleBottleDone(step, 'n1', deps)).toBe(false);
    expect(deps.logWater).toHaveBeenCalledTimes(1);
    expect(deps.logWater).toHaveBeenCalledWith('u', 250);
    expect(deps.resync).toHaveBeenCalledWith('u');
    expect(deps.dismiss).toHaveBeenCalledWith('n1');
  });

  it('Drank it on an old notification after the bottle closed logs nothing', async () => {
    open = null;
    expect(await handleBottleDone(step, 'n1', deps)).toBe(false);
    open = { start: start + 1, size: 500, by: start + 60_000, byAuto: true, done: 0 };
    expect(await handleBottleDone(step, 'n1', deps)).toBe(false);
    expect(deps.logWater).not.toHaveBeenCalled();
  });

  it('a failed save frees the step for the next tap', async () => {
    deps.logWater.mockRejectedValueOnce(new Error('disk'));
    await expect(handleBottleDone(step, 'n1', deps)).rejects.toThrow('disk');
    expect(await handleBottleDone(step, 'n1', deps)).toBe(true);
  });

  it('Snooze brings the same step back in 10 minutes, under its own id', async () => {
    expect(await handleBottleSnooze(step, 'n1', deps)).toBe(true);
    expect(deps.schedule).toHaveBeenCalledWith(`${BOTTLE_SNOOZE_PREFIX}${start}:2`, new Date(now.getTime() + 10 * 60_000), { ...step, firstAt: now.getTime() });
  });

  it('Snooze merges into the next planned step within 5 minutes', async () => {
    deps.plannedSteps = async () => [now.getTime() + 13 * 60_000];
    expect(await handleBottleSnooze(step, 'n1', deps)).toBe(false);
    deps.plannedSteps = async () => [now.getTime() + 20 * 60_000];
    expect(await handleBottleSnooze(step, 'n1', deps)).toBe(true);
  });

  it('Snooze does nothing once the step is drunk or the bottle closed', async () => {
    await handleBottleDone(step, 'n1', deps);
    expect(await handleBottleSnooze(step, 'n2', deps)).toBe(false);
    open = null;
    expect(await handleBottleSnooze({ ...step, step: 3 }, 'n3', deps)).toBe(false);
    expect(deps.schedule).not.toHaveBeenCalled();
  });
});
