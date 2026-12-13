// The selected-day panel under the calendar (text only). Ports `renderDay` (index.html ~10373-10385).
import type { AllData, Entry } from '../storage/types';
import { shortDate, sortEntries, weekdayLong } from '../time/day';
import { dayEntries, plural } from './days';
import { EDIT_DAYS, canEdit } from './editLimit';
import { getWaterTotal, type WaterTotalFn } from './water';

export interface DayPanel {
  head: string;
  sub: string;
  entries: Entry[];
  empty: string | null;
  viewOnly: string | null;
  button: 'Open day' | 'View day';
}

export function dayPanel(
  sel: string,
  data: AllData,
  now: Date = new Date(),
  waterTotal: WaterTotalFn = getWaterTotal,
): DayPanel {
  const es = sortEntries(dayEntries(data, sel));
  const ml = waterTotal(es);
  const ok = canEdit(sel, now);
  return {
    head: weekdayLong(sel) + ' ' + shortDate(sel),
    sub: ml + ' ml · ' + plural(es.length, 'entry').replace('entrys', 'entries'),
    entries: es,
    empty: es.length ? null : 'Nothing was logged on this day.',
    viewOnly: ok ? null : 'Older than ' + EDIT_DAYS + ' days: view only.',
    button: ok ? 'Open day' : 'View day',
  };
}
