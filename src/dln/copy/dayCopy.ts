// Plain-text copy of a day ("Copy today", "Last 3 days", "Copy day"). Ports `formatWaterEntryForCopy`,
// `formatDayForCopy` and the day pick of the "Copy Last 3 Days" button (old index.html ~4805-4888, ~5650-5680).
// Water amounts and the category list come from the water and categories areas, so they are passed in.
import type { AllData, Entry } from '../storage/types';
import { formatDisplayDate, getCurrentHHMM, getTodayKey, shiftDateKey, sortEntries } from '../time/day';

export interface CopyCat {
  id: string;
  copyLabel: string;
}

export interface CopyDeps {
  /** ml in one entry's text (water area `extractWaterMl`). */
  waterMl: (text: string) => number;
  /** Water total of a list of entries (water area `getWaterTotal`). */
  waterTotal: (entries: readonly Entry[]) => number;
  /** Categories in display order (all of them, hidden ones too, as the old CATEGORIES list). */
  cats: readonly CopyCat[];
  goal: number;
}

function dayOf(data: AllData, key: string): Entry[] {
  const v = data[key];
  return Array.isArray(v) ? v : [];
}

/** "200ml 08:15" or "200ml (lemon) 08:15"; non-water text as "text time". */
export function formatWaterEntryForCopy(
  entry: Pick<Entry, 'text' | 'time'>,
  waterMl: (text: string) => number,
): string {
  const ml = waterMl(entry.text);
  if (ml > 0) {
    const leftover = entry.text
      .toLowerCase()
      .replace(/\b(water|of|ml|l|litre|litres|liter|liters)\b/g, '')
      .replace(/\d+(?:\.\d+)?\s*(ml|l|litres?|liters?)?/g, '')
      .replace(/[^\w]+/g, ' ')
      .trim();
    if (!leftover) return `${ml}ml ${entry.time}`;
    return `${ml}ml (${leftover}) ${entry.time}`;
  }
  return `${entry.text} ${entry.time}`;
}

/** The text block for one day. `now` decides "today" (4 AM rule) and the "time now" in the header. */
export function formatDayForCopy(data: AllData, dateKey: string, now: Date, d: CopyDeps): string {
  const entries = sortEntries(dayOf(data, dateKey));
  const yesterdayGudlax = sortEntries(dayOf(data, shiftDateKey(dateKey, -1)).filter((e) => e.cat === 'gudlax'));
  const isToday = dateKey === getTodayKey(now);
  const lines: string[] = [];
  lines.push(
    isToday
      ? `DATE: ${formatDisplayDate(dateKey)}, time now ${getCurrentHHMM(now)}`
      : `DATE: ${formatDisplayDate(dateKey)}`,
  );
  for (const cat of d.cats) {
    const catEntries = entries.filter((e) => e.cat === cat.id);
    if (cat.id === 'gudlax') {
      if (catEntries.length === 0 && yesterdayGudlax.length === 0) continue;
      const todayPart = catEntries.map((e) => `${e.text} at ${e.time}`).join(' | ');
      const lastNightPart =
        yesterdayGudlax.length > 0 ? yesterdayGudlax.map((e) => `${e.text} at ${e.time}`).join(', ') : '';
      if (todayPart && lastNightPart) lines.push(`GUDLAX: ${todayPart} (last night: ${lastNightPart})`);
      else if (todayPart) lines.push(`GUDLAX: ${todayPart}`);
      else lines.push(`GUDLAX: (last night: ${lastNightPart})`);
      continue;
    }
    if (catEntries.length === 0) continue;
    if (cat.id === 'water') {
      const total = d.waterTotal(catEntries);
      const items = catEntries.map((e) => formatWaterEntryForCopy(e, d.waterMl)).join(' | ');
      lines.push(`WATER: ${items} | TOTAL ${total} ml / ${d.goal}`);
      continue;
    }
    if (cat.id === 'sleep') {
      const items = catEntries
        .map((e) => (/\d{1,2}[:.]\d{2}/.test(e.text) ? e.text : `${e.time} ${e.text}`))
        .join(', ');
      lines.push(`SLEEP: ${items}`);
      continue;
    }
    const items = catEntries.map((e) => `${e.time} ${e.text}`).join(' | ');
    lines.push(`${cat.copyLabel}: ${items}`);
  }
  return lines.join('\n');
}

/** Days copied by "Last 3 days": the last 3 with entries (today also counts with only last night's gudlax). */
export function last3DayKeys(data: AllData, todayKey: string): string[] {
  const keys = [shiftDateKey(todayKey, -2), shiftDateKey(todayKey, -1), todayKey];
  return keys.filter(
    (k) =>
      dayOf(data, k).length > 0 || (k === todayKey && dayOf(data, shiftDateKey(k, -1)).some((e) => e.cat === 'gudlax')),
  );
}

/** The whole "Last 3 days" text, or null when there is nothing (toast COPY_3DAYS_EMPTY). */
export function last3DaysText(data: AllData, now: Date, d: CopyDeps): { text: string; days: number } | null {
  const keys = last3DayKeys(data, getTodayKey(now));
  if (!keys.length) return null;
  return { text: keys.map((k) => formatDayForCopy(data, k, now, d)).join('\n\n'), days: keys.length };
}
