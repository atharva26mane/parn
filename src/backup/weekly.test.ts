import { addLog } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { weeklyName } from './backup';
import { runWeeklyBackup } from './weekly';

jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
const mockStore = new Map<string, string>();
jest.mock('./files', () => ({
  listWeekly: async () => [...mockStore.keys()].map((name) => ({ name })),
  saveWeekly: async (n: string, t: string) => void mockStore.set(n, t),
  removeWeekly: async (names: string[]) => names.forEach((n) => mockStore.delete(n)),
}));

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  mockStore.clear();
});

describe('weekly backup', () => {
  it('saves nothing when nothing is logged', async () => {
    expect(await runWeeklyBackup(db, 'u1', new Date(2026, 11, 14, 10))).toBe('notDue');
    expect(mockStore.size).toBe(0);
  });

  it('saves once a week and keeps the newest 4', async () => {
    await addLog(db, 'u1', { drinkType: 'water', amountMl: 250 }, new Date(2026, 10, 1, 10));
    for (const d of [2, 9, 16, 23, 30]) expect(await runWeeklyBackup(db, 'u1', new Date(2026, 10, d, 10))).toBe('saved');
    expect(await runWeeklyBackup(db, 'u1', new Date(2026, 11, 3, 10))).toBe('notDue');
    expect([...mockStore.keys()].sort()).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'].map(weeklyName));
    expect(JSON.parse(mockStore.get(weeklyName('2026-11-30'))!).tables.water_logs).toHaveLength(1);
  });

  it('"Back up now" saves even when one is not due', async () => {
    await addLog(db, 'u1', { drinkType: 'water', amountMl: 250 }, new Date(2026, 11, 14, 9));
    await runWeeklyBackup(db, 'u1', new Date(2026, 11, 14, 10));
    expect(await runWeeklyBackup(db, 'u1', new Date(2026, 11, 15, 10), true)).toBe('saved');
    expect(mockStore.size).toBe(2);
  });
});
