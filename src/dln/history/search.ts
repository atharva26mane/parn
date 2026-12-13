// History search. Ports `search`, `MAXRES` and the count text of `runSearch` (index.html ~10355-10371, 10426-10440).
import type { AllData, Entry } from '../storage/types';
import { shortDate, timeToSortMinutes, weekdayLong } from '../time/day';
import { isKey, plural } from './days';

export const MAXRES = 200;
export const SEARCH_HINT = 'Type a word, or pick a category or dates.';

export interface SearchHit {
  k: string;
  e: Entry;
}

/** All words must be in the text (any case); category and from/to dates (swapped if reversed). Newest first. */
export function search(data: AllData, q: string, cat?: string, from?: string, to?: string): SearchHit[] {
  const words = String(q || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const out: SearchHit[] = [];
  if (from && to && from > to) {
    const s = from;
    from = to;
    to = s;
  }
  Object.keys(data).forEach((k) => {
    const day = data[k];
    if (!isKey(k) || !Array.isArray(day)) return;
    if ((from && k < from) || (to && k > to)) return;
    day.forEach((e) => {
      if (!e || typeof e.text !== 'string') return;
      if (cat && e.cat !== cat) return;
      const hay = e.text.toLowerCase();
      if (words.every((w) => hay.indexOf(w) >= 0)) out.push({ k, e });
    });
  });
  out.sort((a, b) =>
    a.k === b.k
      ? timeToSortMinutes(b.e.time) - timeToSortMinutes(a.e.time) || (b.e.createdAt || 0) - (a.e.createdAt || 0)
      : a.k < b.k
        ? 1
        : -1,
  );
  return out;
}

/** Is any search field filled (else the hint shows and no search runs). */
export function searchActive(q: string, cat?: string, from?: string, to?: string): boolean {
  return !!(q.trim() || cat || from || to);
}

/** The count line under the search box. */
export function searchCountText(n: number): string {
  return n ? (n > MAXRES ? 'Showing the newest ' + MAXRES + ' of ' + n : plural(n, 'result')) : 'Nothing found.';
}

/** Date label of a result: "Mon 9 Mar 2026". */
export function hitWhen(k: string): string {
  return weekdayLong(k).slice(0, 3) + ' ' + shortDate(k);
}
