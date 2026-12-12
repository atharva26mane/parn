// How much water a typed line says. Ported from Daily Log (parseWaterAmount, extractWaterMl).

export const WATER_MIN_ML = 20;
export const WATER_MAX_ML = 3000;

export type WaterUnits = { glass: number; cup: number; katori: number; /** 0 = not set */ bottle: number };
export const DEFAULT_UNITS: WaterUnits = { glass: 200, cup: 250, katori: 100, bottle: 0 };

/** Clean up saved sizes: glass, cup and katori 10 to 2000 ml; bottle 100 to 5000 ml or 0. */
export function waterUnits(saved?: Partial<WaterUnits> | null): WaterUnits {
  const out = { ...DEFAULT_UNITS };
  for (const k of ['glass', 'cup', 'katori'] as const) {
    const v = Number(saved?.[k]);
    if (v >= 10 && v <= 2000) out[k] = Math.round(v);
  }
  const b = Number(saved?.bottle);
  out.bottle = b >= 100 && b <= 5000 ? Math.round(b) : 0;
  return out;
}

/** '' = fine; none = no amount; unit = a small number with no unit; range = too much or too little; bottle = bottle size not set. */
export type WaterWhy = '' | 'none' | 'unit' | 'range' | 'bottle';
export type WaterAmount = { ml: number; ok: boolean; why: WaterWhy };

const NUMW: Record<string, number> = {
  a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4,
  five: 5, paanch: 5, panch: 5, half: 0.5, aadha: 0.5, adha: 0.5,
};

export function parseWaterAmount(text: string, units: WaterUnits = DEFAULT_UNITS): WaterAmount {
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
    const word = m[2];
    const u = /^m/.test(word) ? 'ml' : /^(l|lit|ltr)/.test(word) ? 'l' : /^g/.test(word) ? 'glass' : /^c/.test(word) ? 'cup' : /^k/.test(word) ? 'katori' : 'bottle';
    const n = m[1] == null ? null : NUMW[m[1]] != null ? NUMW[m[1]] : parseFloat(m[1]);
    if (u === 'ml' || u === 'l') {
      // "a ml" means nothing; "half l" is fine.
      if (n == null || (NUMW[m[1]] != null && m[1] !== 'half')) continue;
      total += u === 'ml' ? n : n * 1000;
      found = true;
    } else {
      if (u === 'bottle' && !units.bottle) return { ml: 0, ok: false, why: 'bottle' };
      total += (n == null ? 1 : n) * units[u];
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

/** The ml written in a saved water entry's text ("water 250ml", "1.5 l", "2 glass"). 0 if none. */
export function extractWaterMl(text: string): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  let total = 0;
  let explicit = false;
  let m: RegExpExecArray | null;
  const litre = /(\d+(?:\.\d+)?)\s*(?:litres?|liters?|l)\b/g;
  while ((m = litre.exec(lower))) {
    total += Math.round(parseFloat(m[1]) * 1000);
    explicit = true;
  }
  const ml = /(\d+(?:\.\d+)?)\s*ml\b/g;
  while ((m = ml.exec(lower))) {
    total += Math.round(parseFloat(m[1]));
    explicit = true;
  }
  if (!explicit) {
    const bare = lower.replace(/\b\d{1,2}:\d{2}\b/g, ' ').match(/\b(\d{2,4})\b/);
    if (bare) {
      const n = parseInt(bare[1], 10);
      if (n >= 20 && n <= 5000) total += n;
    }
  }
  if (total === 0) {
    const g = lower.match(/(\d+)\s*glass/);
    if (g) total = parseInt(g[1], 10) * 200;
    else if (/\bglass\b/.test(lower)) total = 200;
  }
  return total;
}
