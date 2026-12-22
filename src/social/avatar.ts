// Avatar colour and letter for a board row (Daily Log Next lib/home/friendsCard HOME_AVATAR_COLORS): a colour from
// the name, picked among the theme's category colours, and a question mark for anonymous people.
import type { Palette } from '../theme/palettes';
import { nameHash } from '../dln/social/leaderboard';

const KEYS = ['catWater', 'catFood', 'catMeds', 'catMove', 'catSleep', 'catBody', 'accent', 'good'] as const;

export function avatarLook(row: { anon: boolean; name: string }, colors: Palette): { letter: string; bg: string } {
  if (row.anon) return { letter: '?', bg: colors.text3 };
  const nm = (row.name || '?').trim();
  return { letter: nm.charAt(0).toUpperCase() || '?', bg: colors[KEYS[nameHash(nm) % KEYS.length]] };
}
