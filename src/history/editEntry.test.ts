import { addActivity, addEntry, addFood, addNote, listActivityForDay, listEntriesForDay, listFoodForDay, listNotesForDay } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { getSleepRecord, saveSleepRecord } from '../db/wellbeing';
import i18n from '../i18n';
import { loggedRows } from '../home/LoggedCard';
import { checkDraft, draftOf, saveEdit } from './editEntry';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const U = 'user-a';
const t = i18n.t.bind(i18n);
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const none = { water: [], food: [], meds: [], activity: [], notes: [] };
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('changing a past entry', () => {
  it('changes a meal and its time, and the undo puts both back', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'dal', loggedAt: at(10, 13) }, at(10, 13));
    const row = loggedRows(t, { ...none, food: [f] })[0];
    expect(draftOf(row)).toEqual({ table: 'food_logs', meal: 'lunch', text: 'dal', time: '13:00' });
    const undo = await saveEdit(db, U, row, '2026-11-10', { table: 'food_logs', meal: 'dinner', text: 'dal rice', time: '20:30' }, () => at(12, 9));
    expect((await listFoodForDay(db, U, '2026-11-10'))[0]).toMatchObject({ meal: 'dinner', text: 'dal rice', logged_at: at(10, 20, 30).toISOString() });
    await undo();
    expect((await listFoodForDay(db, U, '2026-11-10'))[0]).toMatchObject({ meal: 'lunch', text: 'dal', logged_at: at(10, 13).toISOString() });
  });

  it('shows a category line with its name, and changes its words and time with an undo', async () => {
    const e = await addEntry(db, U, { cat: 'symptoms', text: 'headache', at: at(10, 15) }, at(10, 15));
    const row = loggedRows(t, { ...none, entries: [e] })[0];
    expect(row).toMatchObject({ title: 'Symptoms: headache', table: 'entries', at: at(10, 15).toISOString() });
    expect(draftOf(row)).toEqual({ table: 'entries', text: 'headache', time: '15:00' });
    const undo = await saveEdit(db, U, row, '2026-11-10', { table: 'entries', text: 'mild headache', time: '14:30' }, () => at(12, 9));
    expect((await listEntriesForDay(db, U, '2026-11-10'))[0]).toMatchObject({ text: 'mild headache', time: '14:30' });
    await undo();
    expect((await listEntriesForDay(db, U, '2026-11-10'))[0]).toMatchObject({ text: 'headache', time: '15:00' });
    await expect(saveEdit(db, U, row, '2026-11-10', { table: 'entries', text: 'x', time: '23:59' }, () => at(10, 16))).rejects.toBeTruthy();
  });

  it('keeps a late-night time on the same log day', async () => {
    const n = await addNote(db, U, { text: 'late', loggedAt: at(10, 22) }, at(10, 22));
    const row = loggedRows(t, { ...none, notes: [n] })[0];
    await saveEdit(db, U, row, '2026-11-10', { table: 'notes', text: 'late', time: '01:30' }, () => at(12, 9));
    expect((await listNotesForDay(db, U, '2026-11-10'))[0].logged_at).toBe(at(11, 1, 30).toISOString());
  });

  it('changes minutes without moving the entry', async () => {
    const a = await addActivity(db, U, { kind: 'walk', minutes: 30, loggedAt: at(10, 7) }, at(10, 7));
    const row = loggedRows(t, { ...none, activity: [a] })[0];
    await saveEdit(db, U, row, '2026-11-10', { table: 'activity_logs', kind: 'run', minutes: 45, time: '07:00' }, () => at(12, 9));
    expect((await listActivityForDay(db, U, '2026-11-10'))[0]).toMatchObject({ kind: 'run', minutes: 45, logged_at: at(10, 7).toISOString() });
  });

  it('changes a sleep record and undoes it', async () => {
    const s = await saveSleepRecord(db, U, { dayKey: '2026-11-10', bed: '23:00', wake: '07:00', quality: 3, src: 'add' }, at(10, 8));
    const row = loggedRows(t, { ...none, sleep: s })[0];
    const undo = await saveEdit(db, U, row, '2026-11-10', { table: 'sleep_logs', bed: '22:30', wake: '06:30', quality: 5 }, () => at(12, 9));
    expect(await getSleepRecord(db, U, '2026-11-10')).toMatchObject({ bed: '22:30', wake: '06:30', quality: 5, hours: 8 });
    await undo();
    expect(await getSleepRecord(db, U, '2026-11-10')).toMatchObject({ bed: '23:00', wake: '07:00', quality: 3 });
  });

  it('will not change an entry older than 30 days', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'dal', loggedAt: at(1, 13) }, at(1, 13));
    const row = loggedRows(t, { ...none, food: [f] })[0];
    await expect(saveEdit(db, U, row, '2026-11-01', { table: 'food_logs', meal: 'lunch', text: 'rice', time: '13:00' }, () => new Date(2026, 11, 12))).rejects.toMatchObject({ code: 'invalid' });
  });

  it('asks for words and a real time', () => {
    expect(checkDraft({ table: 'notes', text: ' ', time: '08:00' })).toBe('required');
    expect(checkDraft({ table: 'notes', text: 'ok', time: '25:00' })).toBe('time');
    expect(checkDraft({ table: 'sleep_logs', bed: '23:00', wake: 'x', quality: 3 })).toBe('time');
  });
});
