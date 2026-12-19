import { COPY_CATS, toAllData, URINE_WORDS, waterText } from '../fromParn';
import { extractWaterMl, getWaterTotal } from '../water/amount';
import { sleepHours } from '../insights/trends';
import { formatDayForCopy } from '../copy/dayCopy';

const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m).toISOString();

describe('Parn records as a Daily Log diary', () => {
  const data = toAllData({
    water: [
      { id: 'w1', drink_type: 'water', amount_ml: 250, logged_at: at(9), day_key: '2026-12-12' },
      { id: 'w2', drink_type: 'water', amount_ml: 500, logged_at: at(7, 30), day_key: '2026-12-12' },
      { id: 'w3', drink_type: 'water', amount_ml: 900, logged_at: at(10), day_key: '2026-12-12', deleted_at: at(11) },
    ],
    food: [{ id: 'f1', day_key: '2026-12-12', meal: 'breakfast', text: 'poha', logged_at: at(8, 15), deleted_at: null }],
    signals: [{ id: 's1', day_key: '2026-12-12', signal: 'urine', level: 3, logged_at: at(12), deleted_at: null }],
    sleep: [{ id: 'z1', day_key: '2026-12-12', bed: '23:00', wake: '06:30', skipped: 0, created_at: at(7) }],
  });
  const day = data['2026-12-12'];

  test('live records only, sorted by time, in Daily Log words', () => {
    expect(day.map((e) => e.id)).toEqual(['z1', 'w2', 'f1', 'w1', 's1']);
    expect(day.find((e) => e.id === 'f1')).toMatchObject({ cat: 'food', text: 'breakfast: poha', time: '08:15' });
    expect(day.find((e) => e.id === 's1')).toMatchObject({ cat: 'symptoms', text: 'urine dark yellow', signal: true });
  });

  test("Daily Log's own readers get the same numbers", () => {
    expect(getWaterTotal(day)).toBe(750);
    expect(extractWaterMl(waterText('coconut_water', 200))).toBe(200);
    expect(sleepHours(data, '2026-12-12')).toBe(7.5);
    expect(URINE_WORDS).toHaveLength(4);
  });

  test('the day copies like Daily Log', () => {
    const text = formatDayForCopy(data, '2026-12-12', new Date(2026, 11, 12, 13), { waterMl: extractWaterMl, waterTotal: getWaterTotal, cats: COPY_CATS, goal: 2500 });
    expect(text).toContain('WATER');
    expect(text).toContain('750');
  });
});

describe('lines saved by category', () => {
  const at2 = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
  test('come in as their own category, and a typed sleep line counts only on a day with no sleep record', () => {
    const data = toAllData({
      sleep: [{ id: 'z1', day_key: '2026-12-12', bed: '23:00', wake: '06:30', skipped: 0, created_at: at2(12, 7) }],
      entries: [
        { id: 'e1', day_key: '2026-12-12', cat: 'weight', text: 'Weight 72.5 kg', time: '08:00', created_at: at2(12, 8), deleted_at: null },
        { id: 'e2', day_key: '2026-12-12', cat: 'sleep', text: 'slept 11pm woke 6:30am', time: '07:00', created_at: at2(12, 7), deleted_at: null },
        { id: 'e3', day_key: '2026-12-11', cat: 'sleep', text: 'slept 11pm woke 6am', time: '07:00', created_at: at2(11, 7), deleted_at: null },
        { id: 'e4', day_key: '2026-12-11', cat: 'stool', text: 'normal', time: '09:00', created_at: at2(11, 9), deleted_at: at2(11, 10) },
      ],
    });
    expect(data['2026-12-12'].map((e) => e.id)).toEqual(['z1', 'e1']);
    expect(data['2026-12-12'].find((e) => e.id === 'e1')).toMatchObject({ cat: 'weight', text: 'Weight 72.5 kg', time: '08:00' });
    expect(data['2026-12-11'].map((e) => e.id)).toEqual(['e3']);
    expect(sleepHours(data, '2026-12-11')).toBe(7);
  });
});
