// Keyword sorting: which category a typed line belongs to, without the AI.
// Ported from Daily Log (KEYWORDS, keywordMatches, detectCategory, matchedCats, localCat).
// Daily Log's lists were personal (gudlax, fibre, stool); Parn ships generic ones and
// lets people add their own categories with their own words.

export type Category = {
  id: string;
  /** Words that put a line in this category. Matched at the start of a word, any case. */
  keywords: string[];
  hidden?: boolean;
  /** Made by the user. User categories are checked before the built-in ones. */
  custom?: boolean;
};

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'medicines',
    keywords: ['tablet', 'tab', 'capsule', 'syrup', 'vitamin', 'supplement', 'probiotic', 'ointment', 'cream', 'medicine', 'iron', 'calcium'],
  },
  { id: 'water', keywords: ['water', 'paani', 'pani', 'glass', 'bottle', 'sip', 'litre', 'liter'] },
  {
    id: 'symptoms',
    keywords: ['headache', 'pain', 'gas', 'bloating', 'acidity', 'itch', 'nausea', 'fever', 'cough', 'ache', 'burn', 'acne', 'ulcer', 'dizzy'],
  },
  { id: 'sleep', keywords: ['sleep', 'slept', 'woke', 'wake', 'nap'] },
  { id: 'weight', keywords: ['kg', 'weight'] },
  { id: 'activity', keywords: ['walk', 'run', 'gym', 'yoga', 'workout', 'exercise', 'cycling', 'steps', 'swim'] },
  {
    id: 'food',
    keywords: [
      'breakfast', 'lunch', 'dinner', 'snack', 'idli', 'dosa', 'rice', 'dal', 'roti', 'chapati', 'sabzi',
      'sambar', 'poha', 'upma', 'fruit', 'apple', 'banana', 'guava', 'curd', 'milk', 'ice cream',
    ],
  },
];

/** The fallback when nothing matches. */
export const FALLBACK_CATEGORY = 'food';

/** User categories first, then built-in ones, in this order. Hidden ones and empty lists are skipped. */
export function priority(categories: Category[]): Category[] {
  const visible = categories.filter((c) => !c.hidden && c.keywords.some(Boolean));
  return [...visible.filter((c) => c.custom), ...visible.filter((c) => !c.custom)];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EXACT = new Set(['tab', 'vsl', 'sip', 'nap', 'run', 'gas']);

export function keywordMatches(text: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const esc = escapeRegex(kw);
  // Short words match whole words only, so "tab" doesn't match "table".
  if (EXACT.has(kw)) return new RegExp(`\\b${esc}\\b`, 'i').test(text);
  // "65kg" and "65 kg"
  if (kw === 'kg') return /(?:^|[^a-z])kg(?![a-z])/i.test(text);
  // Start of a word, so "burn" matches "burning".
  return new RegExp(`\\b${esc}`, 'i').test(text);
}

function targetFor(catId: string, clean: string): string {
  // "ice cream" is food, not a medicine cream.
  return catId === 'medicines' ? clean.replace(/\bice\s+cream\b/g, ' ') : clean;
}

/** Every category whose words match, in priority order. */
export function matchedCats(text: string, categories: Category[] = DEFAULT_CATEGORIES): string[] {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean) return [];
  return priority(categories)
    .filter((c) => c.keywords.some((kw) => keywordMatches(targetFor(c.id, clean), kw)))
    .map((c) => c.id);
}

/** The first matching category, or the fallback. */
export function detectCategory(
  text: string,
  categories: Category[] = DEFAULT_CATEGORIES,
  fallback: string = FALLBACK_CATEGORY,
): string {
  return matchedCats(text, categories)[0] ?? fallback;
}

/** Sentences about feelings or cause and effect go to the AI, not to keyword matching. */
export const REL_RE = /\b(felt|feel|feeling|after|before|because|while|since|during|due to|made me|makes me)\b/i;

/** A category only when exactly one visible category matches a short plain line. Otherwise null (the AI decides). */
export function localCat(text: string, categories: Category[] = DEFAULT_CATEGORIES): string | null {
  const t = String(text || '').trim();
  if (!t || t.length > 160 || REL_RE.test(t)) return null;
  const cats = matchedCats(t, categories);
  return cats.length === 1 ? cats[0] : null;
}
