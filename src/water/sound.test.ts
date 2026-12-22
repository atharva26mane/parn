import type { Db } from '../db/types';
import { createTestDb } from '../db/testDb';
import { emitWaterChanged } from '../lib/waterEvents';
import { getWaterSoundOn, playPlop, resetWaterSoundForTests, setWaterSoundOn, shouldPlop, soundOn, watchWaterPlop } from './sound';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
const mockPlay = jest.fn();
// Today's water logs as the watcher reads them.
let mockLogs: { amount_ml: number }[] = [];
jest.mock('../db/logs', () => ({ listLogsForDay: async () => mockLogs }));
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: jest.fn(() => ({ seekTo: jest.fn(async () => undefined), play: mockPlay })),
}));

beforeEach(async () => {
  mockDb = await createTestDb();
  resetWaterSoundForTests();
  mockPlay.mockClear();
  mockLogs = [];
});

describe('water sound (Daily Log Next plop)', () => {
  it('is off unless turned on', async () => {
    expect(soundOn(null)).toBe(false);
    expect(soundOn('on')).toBe(true);
    expect(await getWaterSoundOn()).toBe(false);
  });

  it('plops when today goes up, not right after start', () => {
    expect(shouldPlop(null, 250, 10_000)).toBe(false);
    expect(shouldPlop(0, 250, 1000)).toBe(false);
    expect(shouldPlop(0, 250, 10_000)).toBe(true);
    expect(shouldPlop(250, 0, 10_000)).toBe(false);
    expect(shouldPlop(0, 250, 10_000, true)).toBe(false);
  });

  it('turning it on saves it and plays the plop once; off stays quiet', async () => {
    playPlop();
    expect(mockPlay).not.toHaveBeenCalled();
    await setWaterSoundOn(true);
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockPlay).toHaveBeenCalledTimes(1);
    resetWaterSoundForTests();
    expect(await getWaterSoundOn()).toBe(true);
    await setWaterSoundOn(false);
    playPlop();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockPlay).toHaveBeenCalledTimes(1);
  });

  it('the app-wide watcher plops once for a water log made anywhere, not for undo or right after start', async () => {
    await setWaterSoundOn(true);
    await new Promise((r) => setTimeout(r, 0));
    mockPlay.mockClear();
    let clock = new Date(2026, 11, 22, 10, 0);
    const settle = () => new Promise((r) => setTimeout(r, 20));
    const stop = watchWaterPlop('u', () => clock);
    await settle();
    clock = new Date(2026, 11, 22, 10, 0, 1);
    mockLogs = [{ amount_ml: 250 }];
    emitWaterChanged();
    await settle();
    expect(mockPlay).not.toHaveBeenCalled(); // inside the first 3 s
    clock = new Date(2026, 11, 22, 10, 1);
    mockLogs = [{ amount_ml: 250 }, { amount_ml: 200 }];
    emitWaterChanged();
    await settle();
    expect(mockPlay).toHaveBeenCalledTimes(1);
    mockLogs = [{ amount_ml: 250 }]; // undo
    emitWaterChanged();
    await settle();
    expect(mockPlay).toHaveBeenCalledTimes(1);
    // A new day starts from 0: its first glass plops.
    clock = new Date(2026, 11, 23, 8, 0);
    mockLogs = [{ amount_ml: 150 }];
    emitWaterChanged();
    await settle();
    expect(mockPlay).toHaveBeenCalledTimes(2);
    stop();
    mockLogs = [{ amount_ml: 150 }, { amount_ml: 200 }];
    emitWaterChanged();
    await settle();
    expect(mockPlay).toHaveBeenCalledTimes(2);
  });
});
