import { createTestDb } from '../db/testDb';
import { addLog } from '../db/logs';
import { addFood } from '../db/dailyLogs';
import { copyButtonOn, emitCopyButtons, getCopyButtons, last3Copy, onCopyButtons, setCopyButtons, todayCopy } from './copyButtons';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';

describe('copy buttons', () => {
  it('stay off until turned on, per user', async () => {
    expect(copyButtonOn(null)).toBe(false);
    expect(copyButtonOn('on')).toBe(true);
    const db = await createTestDb();
    expect(await getCopyButtons(db, U)).toBe(false);
    await setCopyButtons(db, U, true);
    expect(await getCopyButtons(db, U)).toBe(true);
    expect(await getCopyButtons(db, 'other')).toBe(false);
    await setCopyButtons(db, U, false);
    expect(await getCopyButtons(db, U)).toBe(false);
  });

  it('tells Home when the switch changes', () => {
    const seen: boolean[] = [];
    const off = onCopyButtons((v) => seen.push(v));
    emitCopyButtons(true);
    off();
    emitCopyButtons(false);
    expect(seen).toEqual([true]);
  });

  it('copies today and the last 3 days with entries', async () => {
    const db = await createTestDb();
    const now = new Date(2026, 11, 19, 13);
    expect(await last3Copy(db, U, 2500, now)).toBeNull();
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 11, 19, 9) }, now);
    await addFood(db, U, { meal: 'lunch', text: 'dal rice', loggedAt: new Date(2026, 11, 18, 13) }, now);
    const today = await todayCopy(db, U, 2500, now);
    expect(today).toContain('250');
    expect(today).not.toContain('dal rice');
    const three = await last3Copy(db, U, 2500, now);
    expect(three?.days).toBe(2);
    expect(three?.text).toContain('dal rice');
  });
});
