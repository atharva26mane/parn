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
