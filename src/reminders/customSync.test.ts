import '../i18n';
import { addReminder, editReminder } from '../db/dailyLogs';
import { setSetting } from '../db/profile';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { setAlertStyle } from './alerts';
import { setCallNativeForTests } from './call';
import { resyncCustomReminders } from './customSync';
import { installFakeCallNative } from './fakeCallNative';

let mockDb: Db;
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
const mockScheduled: string[] = [];
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  getAllScheduledNotificationsAsync: async () => mockScheduled.map((identifier) => ({ identifier })),
  cancelScheduledNotificationAsync: async (id: string) => { mockScheduled.splice(mockScheduled.indexOf(id), 1); },
  scheduleNotificationAsync: async (r: { identifier: string }) => { mockScheduled.push(r.identifier); },
}));
jest.mock('./alarm', () => ({ ...jest.requireActual('./alarm'), mirrorBuzzes: jest.fn() }));

beforeEach(async () => {
  mockDb = await createTestDb();
  mockScheduled.length = 0;
  await setSetting(mockDb, 'language:u', 'en');
});
afterEach(() => setCallNativeForTests(null));

describe('custom reminders follow their alert style', () => {
  it('a reminder with no choice follows Settings (call-like by default); its own choice wins', async () => {
    const fake = installFakeCallNative();
    const a = await addReminder(mockDb, 'u', { title: 'Vitamins', time: '09:00', repeat: 'daily' });
    const b = await addReminder(mockDb, 'u', { title: 'Stretch', time: '10:00', repeat: 'daily' });
    await editReminder(mockDb, 'u', b.id, { alertStyle: 'normal' });
    await resyncCustomReminders('u');
    expect([...fake.calls.keys()]).toEqual([`custom:${a.id}`]);
    expect(fake.calls.get(`custom:${a.id}`)).toMatchObject({ daily: true, spec: { body: 'Vitamins' } });
    expect(mockScheduled).toEqual([`custom:${b.id}`]);
  });

  it('switching Settings to normal moves the reminders without a choice back to plain notifications', async () => {
    const fake = installFakeCallNative();
    const a = await addReminder(mockDb, 'u', { title: 'Vitamins', time: '09:00', repeat: 'daily' });
    const b = await addReminder(mockDb, 'u', { title: 'Call mum', time: '10:00', repeat: 'daily' });
    await editReminder(mockDb, 'u', b.id, { alertStyle: 'call' });
    await resyncCustomReminders('u');
    await setAlertStyle(mockDb, 'u', 'reminder', 'normal');
    await resyncCustomReminders('u');
    expect([...fake.calls.keys()]).toEqual([`custom:${b.id}`]);
    expect(mockScheduled).toEqual([`custom:${a.id}`]);
  });

  it('meal-linked reminders follow the same choice, one alert per day, with the meal in the words', async () => {
    const fake = installFakeCallNative();
    const a = await addReminder(mockDb, 'u', { title: 'Iron tablet', time: '', repeat: 'daily', link: { meal: 'lunch', side: 'after', gap: 30 } });
    const b = await addReminder(mockDb, 'u', { title: 'Evening pill', time: '', repeat: 'daily', link: { meal: 'dinner', side: 'before', gap: 15 } });
    await editReminder(mockDb, 'u', b.id, { alertStyle: 'normal' });
    await resyncCustomReminders('u');
    const calls = [...fake.calls.entries()];
    expect(calls.length).toBeGreaterThanOrEqual(6);
    for (const [id, c] of calls) {
      expect(id.startsWith(`custom:${a.id}:`)).toBe(true);
      expect(c).toMatchObject({ daily: false });
      expect(c.spec.body).toMatch(/Iron tablet.*after lunch/);
    }
    expect(mockScheduled.length).toBeGreaterThanOrEqual(6);
    expect(mockScheduled.every((id) => id.startsWith(`custom:${b.id}:`))).toBe(true);
  });

  it('without the native part (not Android) every reminder is a plain notification', async () => {
    setCallNativeForTests(null);
    const a = await addReminder(mockDb, 'u', { title: 'Vitamins', time: '09:00', repeat: 'daily' });
    await resyncCustomReminders('u');
    expect(mockScheduled).toEqual([`custom:${a.id}`]);
  });
});
