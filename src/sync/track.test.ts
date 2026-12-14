import { pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import { habitTicksBetween, listHabits, listMeds, saveHabit, saveMed, takenDoses, toggleDose, toggleHabit } from '../db/track';
import type { SyncTable } from '../db/types';
import { pull, syncNow, trackToServer, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
});

const U = 'user-a';
const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);

class FakeRemote implements Remote {
  rows = new Map<string, Record<string, unknown>>();
  async upsert(table: SyncTable, row: Record<string, unknown>) {
    this.rows.set(`${table}:${String(row.id)}`, { ...row });
  }
  async fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]> {
    return [...this.rows.entries()].filter(([k]) => k.startsWith(`${table}:`)).map(([, r]) => r)
      .filter((r) => r.user_id === userId && (!since || String(r.updated_at) >= since)) as RemoteRow[];
  }
}

describe('medicines and habits sync', () => {
  it('sends arrays and booleans up, and a fresh phone gets the same medicines, doses, habits and ticks', async () => {
    const a = await createTestDb();
    const remote = new FakeRemote();
    const med = await saveMed(a, U, { name: 'Iron', dose: '', times: ['08:00', '20:00'], days: [], stock: 10, low: 3 }, at(7));
    await toggleDose(a, U, med, '08:00', at(8));
    const habit = await saveHabit(a, U, { name: 'Read', icon: 'book', days: [1, 5] }, at(7));
    await toggleHabit(a, U, habit, '2026-12-14', at(9));
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(await pendingCount(a, U)).toBe(0);
    expect(remote.rows.get(`medicines:${med}`)).toMatchObject({ times: ['08:00', '20:00'], days: [], enabled: true, stock: 9 });
    expect(remote.rows.get(`habits:${habit}`)).toMatchObject({ days: [1, 5], start_day: '2026-12-14' });

    const b = await createTestDb();
    expect((await pull(b, remote, U)).ok).toBe(true);
    expect(await listMeds(b, U)).toEqual([{ id: med, name: 'Iron', dose: '', times: ['08:00', '20:00'], days: [], stock: 9, low: 3, on: true }]);
    expect(await takenDoses(b, U, '2026-12-14')).toEqual(new Set([`${med}@08:00`]));
    expect(await listHabits(b, U)).toEqual([{ id: habit, name: 'Read', icon: 'book', days: [1, 5], created: '2026-12-14' }]);
    expect(await habitTicksBetween(b, U, '2026-12-14', '2026-12-14')).toEqual([{ habit_id: habit, day_key: '2026-12-14' }]);
  });

  it('turns any text left in a payload into the server shape', () => {
    expect(trackToServer('medicines', { id: 'm', times: '09:00,21:00', days: '1,3', enabled: 0 })).toEqual({ id: 'm', times: ['09:00', '21:00'], days: [1, 3], enabled: false });
    expect(trackToServer('habits', { id: 'h', days: null })).toEqual({ id: 'h', days: [] });
    expect(trackToServer('notes', { id: 'n', days: '1' })).toEqual({ id: 'n', days: '1' });
  });
});
