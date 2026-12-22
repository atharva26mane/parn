import type { Med } from '../dln/track/meds';
import { doseAt, medAlertId, nextDayKey, planMedAlerts } from './medAlerts';

const med = (over: Partial<Med> = {}): Med => ({ id: 'a', name: 'Iron', dose: '1 tablet', times: ['09:00', '21:00'], days: [], stock: null, low: null, on: true, ...over });
const words = (m: Med, time: string, low: boolean) => ({ head: m.name, body: `${time}${low ? ' low' : ''}` });
// Monday 14 Dec 2026, 10:00
const now = new Date(2026, 11, 14, 10, 0);

describe('medicine dose alerts', () => {
  it('rings each dose still ahead today and tomorrow, one id per dose per day', () => {
    const plan = planMedAlerts([med()], {}, '2026-12-14', now, words, 2);
    expect(plan.map((p) => p.id)).toEqual([medAlertId('a', '21:00', '2026-12-14'), medAlertId('a', '09:00', '2026-12-15'), medAlertId('a', '21:00', '2026-12-15')]);
    expect(plan[0].id).toBe('custom:ma-2100@2026-12-14');
    expect(plan[0].kind === 'date' && plan[0].at).toEqual(new Date(2026, 11, 14, 21, 0));
    expect(plan[0].style).toBeNull();
  });

  it('skips a dose already taken and a medicine that is off', () => {
    const taken = { '2026-12-15': new Set(['a@09:00']) };
    expect(planMedAlerts([med()], taken, '2026-12-14', now, words).map((p) => p.id)).not.toContain(medAlertId('a', '09:00', '2026-12-15'));
    expect(planMedAlerts([med({ on: false })], {}, '2026-12-14', now, words)).toEqual([]);
  });

  it('only rings on the picked days', () => {
    // Tuesday is 2: only tomorrow's doses
    const plan = planMedAlerts([med({ days: [2] })], {}, '2026-12-14', now, words, 2);
    expect(plan.map((p) => p.id)).toEqual([medAlertId('a', '09:00', '2026-12-15'), medAlertId('a', '21:00', '2026-12-15')]);
  });

  it('says when the medicine is running low', () => {
    const plan = planMedAlerts([med({ stock: 3, low: 5 })], {}, '2026-12-14', now, words);
    expect(plan[0]).toMatchObject({ head: 'Iron', body: '21:00 low', go: 'meds', rid: 'ma' });
  });

  it('sets a week of doses ahead, so they keep coming without opening the app', () => {
    const plan = planMedAlerts([med({ times: ['09:00'] })], {}, '2026-12-14', now, words);
    expect(plan.map((p) => p.id)).toEqual(['15', '16', '17', '18', '19', '20'].map((d) => medAlertId('a', '09:00', `2026-12-${d}`)));
    // Picked days still count: Tuesdays only means one dose this week.
    expect(planMedAlerts([med({ times: ['09:00'], days: [2] })], {}, '2026-12-14', now, words)).toHaveLength(1);
  });

  it('keeps the 4 AM rule: a 1:00 dose is in the night after its day', () => {
    expect(doseAt('2026-12-14', '01:00')).toEqual(new Date(2026, 11, 15, 1, 0));
    expect(nextDayKey('2026-12-31')).toBe('2027-01-01');
  });
});
