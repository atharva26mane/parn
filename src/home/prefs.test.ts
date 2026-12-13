import { createTestDb } from '../db/testDb';
import { getSlots, getSlotsOff, getSnooze, lineOfDay, markSlot, setSlotsOff, setSnooze } from './prefs';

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
  expect(await getSlots(db, 'u', '2026-12-12')).toEqual({ done: {}, off: {} });
  await markSlot(db, 'u', '2026-12-12', 'lunch');
  expect((await getSlots(db, 'u', '2026-12-12')).done).toEqual({ lunch: true });
  expect(await getSlots(db, 'u', '2026-12-13')).toEqual({ done: {}, off: {} });
});

it('keeps answers per check-in and the per check-in switches for every day', async () => {
  const db = await createTestDb();
  await markSlot(db, 'u', '2026-12-12', 'wake', { thirst: 2 });
  expect((await getSlots(db, 'u', '2026-12-12')).answers).toEqual({ wake: { thirst: 2 } });
  await setSlotsOff(db, 'u', { lunch: true });
  expect(await getSlotsOff(db, 'u')).toEqual({ lunch: true });
  expect((await getSlots(db, 'u', '2026-12-20')).off).toEqual({ lunch: true });
});

it('remembers a Later snooze', async () => {
  const db = await createTestDb();
  expect(await getSnooze(db, 'u')).toBeNull();
  await setSnooze(db, 'u', { day: '2026-12-12', slot: 'wake', until: 5 });
  expect(await getSnooze(db, 'u')).toEqual({ day: '2026-12-12', slot: 'wake', until: 5 });
});
