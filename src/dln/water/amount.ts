// Water amounts read from entry text, and the daily total.
// Ports from old index.html: extractWaterMl (~3475), getWaterTotal (~3517), WATER_MIN_ML/WATER_MAX_ML,
// WSZ_DEFAULT + waterUnits (~3584), waterUnitsText, waterAsk (~3593), NUMW + parseWaterAmount (~3621),
// getDayEntries (~3428).
import type { AllData, Entry, Settings } from '../storage/types';
import type { DayKey } from '../time/day';

/** Old `getDayEntries(key)`: the stored (unsorted) list, or [] when the day has none. */
export function dayEntries(data: AllData, key: DayKey): Entry[] {
  const list = data[key];
  return Array.isArray(list) ? list : [];
}

/**
 * Water amount used for every total. Litres + ml; else a bare 2-4 digit number 20-5000 (clock
 * times removed); else "N glass" x 200 or "glass" = 200. Old entries always count 200 per glass.
 */
export function extractWaterMl(text: string | null | undefined): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  let total = 0;
  let foundExplicit = false;
  const litreRegex = /(\d+(?:\.\d+)?)\s*(?:litres?|liters?|l)\b/g;
  let match: RegExpExecArray | null;
  while ((match = litreRegex.exec(lower)) !== null) {
    total += Math.round(parseFloat(match[1]) * 1000);
    foundExplicit = true;
  }
  const mlRegex = /(\d+(?:\.\d+)?)\s*ml\b/g;
  while ((match = mlRegex.exec(lower)) !== null) {
    total += Math.round(parseFloat(match[1]));
    foundExplicit = true;
  }
  if (!foundExplicit) {
    const withoutClock = lower.replace(/\b\d{1,2}:\d{2}\b/g, ' ');
    const bare = withoutClock.match(/\b(\d{2,4})\b/);
    if (bare) {
      const num = parseInt(bare[1], 10);
      if (num >= 20 && num <= 5000) total += num;
    }
  }
  if (total === 0) {
    const g = lower.match(/(\d+)\s*glass/);
    if (g) total = parseInt(g[1], 10) * 200;
    else if (/\bglass\b/.test(lower)) total = 200;
  }
  return total;
}

/** Sum of extractWaterMl over the water entries. */
export function getWaterTotal(entries: readonly Entry[]): number {
  return entries.filter((e) => e.cat === 'water').reduce((sum, e) => sum + extractWaterMl(e.text), 0);
}

/** Water total of one day of the diary. */
export function waterTotalOf(data: AllData, key: DayKey): number {
  return getWaterTotal(dayEntries(data, key));
}

/** Water entries that hold an amount (the old `cat === 'water' && extractWaterMl(text) > 0` filter). */
export function waterEntries(entries: readonly Entry[]): Entry[] {
  return entries.filter((e) => e.cat === 'water' && extractWaterMl(e.text) > 0);
}

export const WATER_MIN_ML = 20;
export const WATER_MAX_ML = 3000;

export interface WaterUnits {
  glass: number;
  cup: number;
  katori: number;
  /** 0 = My water bottle not set. */
  bottle: number;
}

export const WSZ_DEFAULT = { glass: 200, cup: 250, katori: 100 } as const;

/** Your own sizes (Settings > Water sizes, each 10-2000) and My water bottle (100-5000, 0 = not set). */
export function waterUnits(settings: Settings): WaterUnits {
  const w = (settings.waterSizes || {}) as Record<string, unknown>;
  const pick = (k: keyof typeof WSZ_DEFAULT): number => {
    const v = Number(w[k]);
    return v >= 10 && v <= 2000 ? Math.round(v) : WSZ_DEFAULT[k];
  };
  const b = Number(settings.bottle && settings.bottle.size);
  return {
    glass: pick('glass'),
    cup: pick('cup'),
    katori: pick('katori'),
    bottle: b >= 100 && b <= 5000 ? Math.round(b) : 0,
  };
}

/** The line about sizes that goes to the AI. */
export function waterUnitsText(u: WaterUnits): string {
  return (
    '1 katori = ' +
    u.katori +
    'ml, 1 glass = ' +
    u.glass +
    'ml, 1 cup = ' +
    u.cup +
    'ml' +
    (u.bottle ? ', 1 bottle = ' + u.bottle + 'ml' : ' (bottle size is not set: ask the user for the ml)')
  );
}

export type WaterWhy = '' | 'none' | 'unit' | 'range' | 'bottle';

/** The question asked back when the amount is not clear. */
export function waterAsk(why: WaterWhy, ml?: number): string {
  if (why === 'range')
    return (
      'That looks like ' +
      ml +
      ' ml, which is too much or too little for one drink. How much was it? For example "250 ml".'
    );
  if (why === 'bottle')
    return 'I do not know your bottle size yet. Say the ml (for example "500 ml"), or set it in Settings > My water bottle.';
  return 'How much water was it? For example "250 ml" or "1 glass".';
}

export const NUMW: Readonly<Record<string, number>> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  half: 0.5,
  aadha: 0.5,
  adha: 0.5,
};

export interface WaterAmount {
  ml: number;
  ok: boolean;
  why: WaterWhy;
}

/** Strict amount check used before saving a new water line (AI / local parser). */
export function parseWaterAmount(text: string | null | undefined, U: WaterUnits): WaterAmount {
  const t =
    ' ' +
    String(text || '')
      .toLowerCase()
      .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?/g, ' ')
      .replace(/\b\d{1,2}\.\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)/g, ' ')
      .replace(/\b(?:at|by|@)\s*\d{1,2}\b(?:\s*(?:am|pm))?/g, ' ')
      .replace(/\b\d{1,2}\s*(?:am|pm)\b/g, ' ') +
    ' ';
  const re =
    /(?<![a-z])(\d+(?:\.\d+)?|a|an|one|two|three|four|five|half|ek|do|teen|char|paanch|panch|aadha|adha)?\s*(ml|millilit(?:er|re)s?|lit(?:er|re)s?|ltr|l|glass(?:es)?|cups?|katoris?|bottles?)\b/g;
  let total = 0;
  let found = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const u = /^m/.test(m[2])
      ? 'ml'
      : /^(l|lit|ltr)/.test(m[2])
        ? 'l'
        : /^g/.test(m[2])
          ? 'glass'
          : /^c/.test(m[2])
            ? 'cup'
            : /^k/.test(m[2])
              ? 'katori'
              : 'bottle';
    const word = m[1];
    const n = word == null ? null : NUMW[word] != null ? NUMW[word] : parseFloat(word);
    if (u === 'ml' || u === 'l') {
      if (n == null || (NUMW[word as string] != null && word !== 'half')) continue;
      total += u === 'ml' ? n : n * 1000;
      found = true;
    } else {
      if (u === 'bottle' && !U.bottle) return { ml: 0, ok: false, why: 'bottle' };
      total += (n == null ? 1 : n) * U[u];
      found = true;
    }
  }
  if (!found) {
    const bare = /(?:^|[^\d.])(\d{1,4})(?![\d.]*\d)/.exec(t.replace(/\b\d+(?:\.\d+)?\s*(?:kg|g)\b/g, ' '));
    if (!bare) return { ml: 0, ok: false, why: 'none' };
    const n = +bare[1];
    if (n < WATER_MIN_ML) return { ml: n, ok: false, why: 'unit' };
    total = n;
  }
  total = Math.round(total);
  const ok = total >= WATER_MIN_ML && total <= WATER_MAX_ML;
  return { ml: total, ok, why: ok ? '' : 'range' };
}
