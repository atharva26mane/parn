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
const mockContent = new Map<string, { title?: string; body?: string; data?: Record<string, unknown>; categoryIdentifier?: string }>();
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  getAllScheduledNotificationsAsync: async () => mockScheduled.map((identifier) => ({ identifier, content: mockContent.get(identifier) ?? {} })),
  cancelScheduledNotificationAsync: async (id: string) => { mockScheduled.splice(mockScheduled.indexOf(id), 1); },
  scheduleNotificationAsync: async (r: { identifier: string; content: { title?: string } }) => { mockScheduled.push(r.identifier); mockContent.set(r.identifier, r.content); },
}));
jest.mock('./alarm', () => ({ ...jest.requireActual('./alarm'), mirrorBuzzes: jest.fn() }));

beforeEach(async () => {
  mockDb = await createTestDb();
  mockScheduled.length = 0;
  mockContent.clear();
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
    expect(fake.calls.get(`custom:${a.id}`)).toMatchObject({ daily: true, spec: { title: 'Vitamins', body: 'Your reminder for 9:00 am' } });
    expect(mockScheduled).toEqual([`custom:${b.id}`]);
    // A normal one has its own title, Done and Snooze 10 min, and opens Reminders on a tap.
    expect(mockContent.get(`custom:${b.id}`)).toMatchObject({ title: 'Stretch', body: 'Your reminder for 10:00 am', categoryIdentifier: 'parn-custom', data: { go: 'reminders', rid: b.id } });
  });

  it('drops the snooze of a reminder that changed or went, and keeps the others', async () => {
    const a = await addReminder(mockDb, 'u', { title: 'Vitamins', time: '09:00', repeat: 'daily' });
    const b = await addReminder(mockDb, 'u', { title: 'Stretch', time: '10:00', repeat: 'daily' });
    await resyncCustomReminders('u');
    const srcOf = (id: string) => mockContent.get(`custom:${id}`)?.data?.src;
    const snooze = (id: string, src: unknown) => { mockScheduled.push(`customsnooze:custom:${id}`); mockContent.set(`customsnooze:custom:${id}`, { data: { kind: 'custom', rid: id, src } }); };
    snooze(a.id, srcOf(a.id));
    snooze(b.id, srcOf(b.id));
    await editReminder(mockDb, 'u', b.id, { time: '11:00' });
    await resyncCustomReminders('u');
    expect(mockScheduled).toContain(`customsnooze:custom:${a.id}`);
    expect(mockScheduled).not.toContain(`customsnooze:custom:${b.id}`);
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
      expect(c.spec.title).toBe('Iron tablet');
      expect(c.spec.body).toMatch(/after lunch/i);
      expect(c.spec.kicker).toBe('Parn · reminder');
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
