import type { Db } from '../db/types';
import { createTestDb } from '../db/testDb';
import { getWaterSoundOn, playPlop, resetWaterSoundForTests, setWaterSoundOn, shouldPlop, soundOn } from './sound';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
const mockPlay = jest.fn();
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: jest.fn(() => ({ seekTo: jest.fn(async () => undefined), play: mockPlay })),
}));

beforeEach(async () => {
  mockDb = await createTestDb();
  resetWaterSoundForTests();
  mockPlay.mockClear();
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
});
