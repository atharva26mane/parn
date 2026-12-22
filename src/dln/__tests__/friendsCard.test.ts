// Ported from Daily Log Next tests/unit/home.test.ts (friends card).
import type { LbRow } from '../social/rpc';
import { friendsCard, friendPerson } from '../home/friendsCard';

const DAY = '2026-12-11';

describe('friends card', () => {
  const row = (o: Partial<LbRow>): LbRow => ({
    rank: 1,
    name: 'Ravi',
    anon: false,
    points: 120,
    daily: null,
    perfect: 0,
    is_me: false,
    ...o,
  });
  it('not a member -> Join', () => {
    const c = friendsCard(null, null, 35, DAY);
    expect(c.go).toBe('Join');
    expect(c.big).toBe('35');
    expect(c.empty).toMatch(/Join the leaderboard/);
  });
  it('person rows', () => {
    expect(friendPerson(row({ rank: 3 }))).toMatchObject({ letter: 'R', name: 'Ravi', sub: '3rd · 120 pts' });
    expect(friendPerson(row({ anon: true, is_me: true }))).toMatchObject({ letter: '?', name: 'You' });
  });
  it('member with a cached board of this week', () => {
    const c = friendsCard(
      { member: true },
      { global: { week: '2026-12-07', rows: [row({}), row({ rank: 2, name: 'Me', is_me: true })] } },
      50,
      DAY,
    );
    expect(c.people.length).toBeGreaterThan(0);
    const stale = friendsCard({ member: true }, { global: { week: '2026-11-30', rows: [row({})] } }, 50, DAY);
    expect(stale.people.length).toBe(0);
  });
});
