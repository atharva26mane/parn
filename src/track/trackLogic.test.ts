import { createTestDb } from '../db/testDb';
import type { AllData, Entry } from '../dln/storage/types';
import { weightStats, weightText } from '../dln/track/weight';
import { cafSettings, cafSummary, getCafCutoff, pastCutoff, setCafCutoff, sleepFacts, weightError } from './trackLogic';

const e = (id: string, cat: string, text: string, time: string): Entry => ({ id, cat, text, time, createdAt: 0 });
const key = (d: number) => `2026-12-${String(d).padStart(2, '0')}`;

describe('weight', () => {
  it('checks the boxes like Daily Log Next, waist optional', () => {
    expect(weightError('', '')).toBe('kgEmpty');
    expect(weightError('abc', '')).toBe('kgNumber');
    expect(weightError('12', '')).toBe('kgRange');
    expect(weightError('72,5', '')).toBe('');
    expect(weightError('72.5', 'x')).toBe('waistNumber');
    expect(weightError('72.5', '300')).toBe('waistRange');
    expect(weightError('72.5', '82')).toBe('');
    expect(weightText(72.5, 82)).toBe('Weight 72.5 kg, waist 82 cm');
    expect(weightText(72.5)).toBe('Weight 72.5 kg');
  });

  it('gives the week average and the change against last month', () => {
    const data: AllData = {};
    for (let d = 1; d <= 19; d++) data[key(d)] = [e(`w${d}`, 'weight', weightText(70 + (d > 15 ? 1 : 0)), '08:00')];
    data['2026-11-10'] = [e('old', 'weight', weightText(73, 85), '08:00')];
    const st = weightStats(data, new Date(2026, 11, 19, 12));
    expect(st.week).toBeCloseTo((4 * 71 + 3 * 70) / 7);
    expect(st.month).toBeLessThan(0);
    expect(st.waist).toBe(85);
  });
});

describe('caffeine', () => {
  it('keeps the cutoff per user, 4 PM unless changed', async () => {
    const db = await createTestDb();
    expect(await getCafCutoff(db, 'u')).toBe('16:00');
    await setCafCutoff(db, 'u', '15:00');
    expect(await getCafCutoff(db, 'u')).toBe('15:00');
    expect(await getCafCutoff(db, 'v')).toBe('16:00');
  });

  it('counts a day\'s cups from food lines, with the ones past the cutoff', () => {
    const data: AllData = { [key(18)]: [e('a', 'food', 'breakfast: Chai', '08:00'), e('b', 'food', 'snack: Coffee', '17:30'), e('c', 'food', 'lunch: dal rice', '13:00'), e('d', 'food', 'snack: green tea free herbal tea', '15:00')] };
    expect(cafSummary(data, key(18), '16:00')).toEqual({ cups: 2, mg: 130, last: '17:30', late: 1 });
    expect(pastCutoff('16:30', '16:00')).toBe(true);
    expect(pastCutoff('15:59', '16:00')).toBe(false);
  });
});

describe('sleep insights', () => {
  const night = (d: number, wake: string): Entry => e(`s${d}`, 'sleep', `slept 23:00 woke ${wake}`, wake);

  it('waits for 7 nights', () => {
    const data: AllData = {};
    for (let d = 15; d <= 19; d++) data[key(d)] = [night(d, '07:00')];
    expect(sleepFacts(data, cafSettings('16:00', 2500), new Date(2026, 11, 19, 12))).toEqual({ nights: 5, left: 2, facts: [] });
  });

  it('says what goes with longer nights: water by 6 PM, and caffeine past the cutoff', () => {
    const data: AllData = {};
    for (let d = 1; d <= 19; d++) {
      const good = d % 2 === 0; // the day before an even night had water and no late coffee
      data[key(d)] = [night(d, good ? '07:30' : '06:00')];
      const prev = d - 1;
      if (prev >= 1) {
        data[key(prev)].push(e(`w${prev}`, 'water', good ? 'water 1500ml' : 'water 300ml', '12:00'));
        if (!good) data[key(prev)].push(e(`c${prev}`, 'food', 'snack: Coffee', '19:00'));
      }
    }
    const r = sleepFacts(data, cafSettings('16:00', 2500), new Date(2026, 11, 19, 12));
    expect(r.left).toBe(0);
    expect(r.facts.find((f) => f.kind === 'water')).toEqual({ kind: 'water', min: 90, more: true, litres: 1.3 });
    // The 1st has no day before it, so its short night sits with the no-caffeine nights and narrows the gap.
    expect(r.facts.find((f) => f.kind === 'caffeine')).toEqual({ kind: 'caffeine', min: 80, more: false });
  });
});
