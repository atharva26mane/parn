import { bellBadge, bellCount, dueSoon, seenNow } from './updates';
import type { HomeReminder } from './model';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);
const rem = (id: string, time: string, extra: Partial<HomeReminder> = {}): HomeReminder => ({ id, title: id, time, repeat: 'daily', once_day_key: null, ...extra });

describe('bell and Updates sheet', () => {
  it('lists the reminders still to come today, soonest first, and marks the ones within the hour', () => {
    const list = dueSoon([rem('late', '21:00'), rem('soon', '10:40'), rem('past', '09:00'), rem('hour', '11:10')], '2026-12-13', at(10, 10));
    expect(list.map((x) => [x.id, x.mins, x.soon])).toEqual([['soon', 30, true], ['hour', 60, true], ['late', 650, false]]);
    expect(bellCount(list)).toBe(2);
  });

  it('a one-time reminder counts only on its own day; a skipped meal reminder does not count', () => {
    const list = dueSoon([
      rem('other day', '10:30', { repeat: 'once', once_day_key: '2026-12-14' }),
      rem('today once', '10:30', { repeat: 'once', once_day_key: '2026-12-13' }),
      rem('skipped', '10:30', { why: { meal: 'lunch', side: 'before', gap: 15, skipped: true } as HomeReminder['why'] }),
    ], '2026-12-13', at(10));
    expect(list.map((x) => x.id)).toEqual(['today once']);
  });

  it('a meal-linked reminder counts at the time its meal moved it to', () => {
    const list = dueSoon([rem('iron', '13:45', { why: { meal: 'lunch', side: 'after', gap: 30, at: at(13, 5) } as HomeReminder['why'] })], '2026-12-13', at(12, 30));
    expect(list[0]).toMatchObject({ id: 'iron', mins: 35, soon: true });
  });

  it('badge: hidden at 0, the number up to 9, then 9+', () => {
    expect(bellBadge(0)).toEqual({ hidden: true, text: '0' });
    expect(bellBadge(3)).toEqual({ hidden: false, text: '3' });
    expect(bellBadge(12)).toEqual({ hidden: false, text: '9+' });
  });

  it('opening Updates clears the bell until another reminder comes within the hour', () => {
    const at10 = dueSoon([rem('a', '10:20'), rem('b', '11:30')], '2026-12-13', at(10));
    const seen = seenNow(at10);
    expect(bellCount(at10, seen)).toBe(0);
    const at1040 = dueSoon([rem('a', '10:20'), rem('b', '11:30')], '2026-12-13', at(10, 40));
    expect(bellCount(at1040, seen)).toBe(1);
  });
});
