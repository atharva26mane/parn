// Words for the medicine and habit rows, as Daily Log Next writes them.
import type { TFunction } from 'i18next';
import { DAY_KEYS } from '../reminders/sheet';
import { todoClock } from '../home/todayTodos';

/** "Every day" or "Mon, Wed" (Daily Log Next's daysText in the track sheets). */
export function trackDays(t: TFunction, days: readonly number[]): string {
  if (!days.length || days.length === 7) return t('track.everyDay');
  return days.map((d) => t(`remSheet.day.${DAY_KEYS[d]}`)).join(', ');
}

/** "09:00" -> "9:00 am". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return todoClock(h * 60 + m);
}
