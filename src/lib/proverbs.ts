/** Number of proverbs in each language file (proverbs.list). Changing the count means adding to all three files. */
export const PROVERB_COUNT = 60;

/** Days since a fixed date for a 'YYYY-MM-DD' day key (4 AM rule already applied by the key). */
function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** Which proverb to show: one per day, changing when the day key changes (4 AM). */
export function proverbIndex(key: string, count: number = PROVERB_COUNT): number {
  return ((dayNumber(key) % count) + count) % count;
}
