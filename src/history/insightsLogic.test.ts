import { gentleWaterStreak } from './insightsLogic';
import type { AllData } from '../dln/storage/types';

const water = (ml: number) => [{ id: String(ml), text: `Water ${ml}ml`, cat: 'water', time: '12:00', createdAt: 0 }];
const noon = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };

describe('gentleWaterStreak', () => {
  it('counts met days and lets one missed day a week freeze', () => {
    // Mon 7 Dec 2026 .. Sun 13 Dec: met, met, missed, met, met; today (Sat 12) not yet met.
    const data = { '2026-12-07': water(2500), '2026-12-08': water(2500), '2026-12-09': water(100), '2026-12-10': water(2500), '2026-12-11': water(2500), '2026-12-12': water(200) } as unknown as AllData;
    const s = gentleWaterStreak({ data, target: 2500 }, noon('2026-12-12'));
    expect(s.n).toBe(4);
    expect(s.frozen).toEqual(['2026-12-09']);
  });
  it('is zero with no data', () => {
    expect(gentleWaterStreak({ data: {}, target: 2500 }, noon('2026-12-12'))).toEqual({ n: 0, frozen: [] });
  });
});
