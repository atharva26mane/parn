import { addLog } from '../db/logs';
import { getSetting, setSetting } from '../db/profile';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { requestAccountDeletion, USER_TABLES } from './account';

jest.mock('./id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const OTHER = 'user-b';
let db: Db;
const count = async (userId: string) => (await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM water_logs WHERE user_id = ?', [userId]))?.n ?? 0;

beforeEach(async () => {
  db = await createTestDb();
  const at = new Date();
  await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: at }, at);
  await addLog(db, OTHER, { drinkType: 'water', amountMl: 300, loggedAt: at }, at);
  await setSetting(db, `historyWeekHidden:${U}`, 'x');
  await setSetting(db, `historyWeekHidden:${OTHER}`, 'y');
});

describe('Account deletion', () => {
  it('keeps everything when the changes cannot be sent first', async () => {
    const request = jest.fn(async () => null);
    expect(await requestAccountDeletion(db, U, { sync: async () => ({ ok: false, error: 'offline' }), request, afterwards: async () => undefined })).toBe('offline');
    expect(request).not.toHaveBeenCalled();
    expect(await count(U)).toBe(1);
  });

  it('keeps everything when the server says no', async () => {
    expect(await requestAccountDeletion(db, U, { sync: async () => ({ ok: true }), request: async () => 'denied', afterwards: async () => undefined })).toBe('failed');
    expect(await count(U)).toBe(1);
  });

  it('removes only this person from the phone once the server has the request', async () => {
    const afterwards = jest.fn(async () => undefined);
    expect(await requestAccountDeletion(db, U, { sync: async () => ({ ok: true }), request: async () => null, afterwards })).toBe('ok');
    expect(await count(U)).toBe(0);
    expect(await count(OTHER)).toBe(1);
    expect(await getSetting(db, `historyWeekHidden:${U}`)).toBeNull();
    expect(await getSetting(db, `historyWeekHidden:${OTHER}`)).toBe('y');
    expect(afterwards).toHaveBeenCalled();
  });

  it('knows every phone table that holds a person', async () => {
    const tables = await db.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table'");
    const withUser = tables.filter((t) => /\buser_id\b/.test(t.sql)).map((t) => t.name).sort();
    expect([...USER_TABLES].sort()).toEqual(withUser);
  });
});
