import { todoClock, todayTodos } from './todayTodos';

const now = new Date(2026, 11, 13, 10, 0);
const td = (id: string, extra: Partial<{ due_day_key: string; done: number; done_at: string | null; time: string | null; daily_id: string | null }> = {}) => ({ id, title: id, due_day_key: '2026-12-13', done: 0, done_at: null, time: null, daily_id: null, ...extra });

describe("Today's to-dos", () => {
  it('nothing to show is null', () => {
    expect(todayTodos([td('later', { due_day_key: '2026-12-14' })], '2026-12-13', now)).toBeNull();
  });

  it('open ones first, earlier days first and then by time; the words under each say why', () => {
    const v = todayTodos([
      td('plain'), td('eleven', { time: '11:00' }), td('nine', { time: '09:00' }), td('old', { due_day_key: '2026-12-11' }),
      td('daily', { daily_id: 'd1', time: '12:00' }), td('done', { done: 1, done_at: new Date(2026, 11, 13, 8).toISOString() }),
    ], '2026-12-13', now)!;
    expect(v.rows.map((r) => [r.id, r.sub, r.late])).toEqual([
      ['old', 'earlierDay', true], ['nine', 'wasDue', true], ['eleven', 'todo', false], ['daily', 'daily', false], ['plain', 'todo', false], ['done', 'done', false],
    ]);
    expect(v.more).toBe(0);
  });

  it('six open at most, then no done ones; See all counts the rest', () => {
    const many = Array.from({ length: 8 }, (_, i) => td(`t${i}`));
    const v = todayTodos([...many, td('d', { done: 1, done_at: now.toISOString() })], '2026-12-13', now)!;
    expect(v.rows).toHaveLength(6);
    expect(v.total).toBe(9);
    expect(v.more).toBe(3);
  });

  it('a done to-do with no done time is not counted as done today (Daily Log Next)', () => {
    expect(todayTodos([td('x', { done: 1 })], '2026-12-13', now)).toBeNull();
  });

  it('a to-do done on another day is left out', () => {
    expect(todayTodos([td('x', { done: 1, done_at: new Date(2026, 11, 12, 20).toISOString() })], '2026-12-13', now)).toBeNull();
  });

  test('to-do times read as in Daily Log Next: 12-hour with am or pm', () => {
    expect(todoClock(9 * 60)).toBe('9:00 am');
    expect(todoClock(0)).toBe('12:00 am');
    expect(todoClock(12 * 60 + 5)).toBe('12:05 pm');
    expect(todoClock(17 * 60 + 30)).toBe('5:30 pm');
  });
});
