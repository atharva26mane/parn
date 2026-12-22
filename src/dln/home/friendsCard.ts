// Friends card on Home. Ports the home-friends block (old index.html ~2457-2538): `monday`, `person`, `draw`.
// Reads the cached lb_me (`daily_log_lb_me_v1`) and board cache (`daily_log_lb_cache_v1`); the caller passes them.
import type { LbRow } from '../social/rpc';
import { nameHash, ord, type LbCache } from '../social/leaderboard';
import { mondayOf } from '../time/day';

export interface FriendPerson {
  me: boolean;
  /** Avatar letter ("?" for anonymous). */
  letter: string;
  color: string;
  /** "You" for me. */
  name: string;
  /** "3rd · 120 pts" */
  sub: string;
}

export interface FriendsCard {
  label: 'Friends' | 'Friends this week';
  go: 'Join' | 'Open' | 'See all';
  /** Big line: points, or "You are 3rd" / "Not on the board yet". */
  big: string;
  small: string;
  /** Text when there are no people to show. */
  empty: string | null;
  people: FriendPerson[];
}

/** Avatar colours of the Home card: category tokens since the Home restyle (old PR #15; the board sheet keeps its own). */
export const HOME_AVATAR_COLORS: readonly string[] = [
  'var(--cat-water)',
  'var(--cat-food)',
  'var(--cat-meds)',
  'var(--cat-move)',
  'var(--cat-sleep)',
  'var(--cat-body)',
  'var(--accent)',
  'var(--good)',
];
export const HOME_ANON_COLOR = 'var(--text-3)';

export function friendPerson(r: LbRow): FriendPerson {
  const nm = r.anon ? 'Anonymous' : (r.name || '?').trim();
  return {
    me: !!r.is_me,
    letter: r.anon ? '?' : nm.charAt(0).toUpperCase(),
    color: r.anon ? HOME_ANON_COLOR : HOME_AVATAR_COLORS[nameHash(nm) % HOME_AVATAR_COLORS.length],
    name: r.is_me ? 'You' : nm,
    sub: (r.rank ? r.rank + ord(r.rank) + ' · ' : '') + (r.points || 0) + ' pts',
  };
}

/**
 * @param me cached lb_me (or null)
 * @param cache cached boards (or null)
 * @param points this week's points from weekScore (0 when it fails)
 */
export function friendsCard(
  me: { member?: boolean } | null,
  cache: LbCache | null,
  points: number,
  todayKey: string,
): FriendsCard {
  const g = (cache || {}).global;
  const rows = g && g.week === mondayOf(todayKey) ? g.rows || [] : null;
  if (!(me || {}).member)
    return {
      label: 'Friends',
      go: 'Join',
      big: String(points),
      small: 'points this week',
      empty: 'Join the leaderboard to see where you stand with your friends. You can stay anonymous.',
      people: [],
    };
  if (!rows || !rows.length)
    return {
      label: 'Friends this week',
      go: 'Open',
      big: String(points),
      small: 'points so far',
      empty: 'Open the board once to load where everyone stands.',
      people: [],
    };
  const mine = rows.filter((r) => r.is_me)[0];
  return {
    label: 'Friends this week',
    go: 'See all',
    big: mine ? 'You are ' + mine.rank + ord(mine.rank) : 'Not on the board yet',
    small: (mine ? mine.points : points) + ' pts',
    empty: null,
    people: rows.slice(0, 3).map(friendPerson),
  };
}

export const FRIENDS_REDRAW_MS = 30000;
