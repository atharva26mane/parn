// What History keeps between openings of its sheets, like Daily Log Next's keep.ts: the search words, category and
// dates, the Best and worst range and the Insights trend tab. Also the rows that Undo is bringing back, so they rise in.
import type { RangeKind } from '../logic/history';
import type { EntryCat } from '../home/LoggedCard';

export type TrendTab = 'weight' | 'sleep' | 'stool';

export const keep: { q: string; cat: EntryCat | 'all'; from: string | null; to: string | null; bw: RangeKind; trend: TrendTab } = {
  q: '', cat: 'all', from: null, to: null, bw: 'week', trend: 'weight',
};

/** Row keys whose delete was undone: they rise back in when they show again (Daily Log Next's `restoring`). */
export const restoring = new Set<string>();
