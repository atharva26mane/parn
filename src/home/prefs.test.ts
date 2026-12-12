import { createTestDb } from '../db/testDb';
import { getSlots, lineOfDay, markSlot } from './prefs';

it('keeps the same line all day and does not repeat it the next day', async () => {
  const db = await createTestDb();
  const a = await lineOfDay(db, 'u', '2026-12-12', 64);
  expect(await lineOfDay(db, 'u', '2026-12-12', 64)).toBe(a);
  const lines = new Set([a]);
  for (let d = 13; d <= 31; d++) lines.add(await lineOfDay(db, 'u', `2026-12-${d}`, 64));
  expect(lines.size).toBe(20);
});

it('remembers answered check-ins per day', async () => {
  const db = await createTestDb();
  expect(await getSlots(db, 'u', '2026-12-12')).toEqual({ done: {} });
  await markSlot(db, 'u', '2026-12-12', 'lunch');
  expect((await getSlots(db, 'u', '2026-12-12')).done).toEqual({ lunch: true });
  expect(await getSlots(db, 'u', '2026-12-13')).toEqual({ done: {} });
});
