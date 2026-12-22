import { handleCustomDone, handleCustomSnooze, isCustomAlert, type CustomAlertData } from './customActions';

jest.mock('expo-notifications', () => ({ SchedulableTriggerInputTypes: { DATE: 'date' } }));

const d: CustomAlertData = { kind: 'custom', userId: 'u', id: 'custom:r1', title: 'Your reminder for 9:00 am', head: 'Vitamins', lang: 'en', go: 'reminders', rid: 'r1', src: 's' };
const now = new Date(2026, 11, 22, 9, 0);

describe('Done and Snooze 10 min on a normal reminder or medicine alert', () => {
  it('knows its own data', () => {
    expect(isCustomAlert(d)).toBe(true);
    expect(isCustomAlert({ kind: 'todo', userId: 'u', id: 'x' })).toBe(false);
  });

  it('Done closes the alert and sets nothing', async () => {
    const schedule = jest.fn(async () => undefined);
    const dismiss = jest.fn(async () => undefined);
    expect(await handleCustomDone(d, 'n1', { schedule, dismiss, now: () => now })).toBe(true);
    expect(dismiss).toHaveBeenCalledWith('n1');
    expect(schedule).not.toHaveBeenCalled();
  });

  it('Snooze brings the same alert back in 10 minutes under the snooze id', async () => {
    const schedule = jest.fn(async () => undefined);
    await handleCustomSnooze(d, 'n1', { schedule, dismiss: async () => undefined, now: () => now });
    expect(schedule).toHaveBeenCalledWith('customsnooze:custom:r1', new Date(now.getTime() + 10 * 60_000), d);
  });
});
