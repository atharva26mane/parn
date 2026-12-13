// Categories and keyword sorting, as in Daily Log Next (src/lib/categories/base.ts and categories.ts):
// the built-in categories, their words, the order words are tried in, colours, and your own changes
// (renamed, hidden, your own categories with their words). Names and hints are looked up in i18n (`categories.<id>`)
// unless you renamed the category.
import { C } from '../dln/design/jsPalette';

/** Words per built-in category (Daily Log Next BASE_KEYWORDS). */
export const BASE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  gudlax: ['gudlax', 'syrup'],
  fibre: ['sunfiber', 'trulo', 'isabgol', 'psyllium', 'chia', 'lactifiber'],
  stool: ['stool', 'toilet', 'motion', 'potty', 'round'],
  medicines: ['iron', 'elwin', 'escot', 'tablet', 'tab', 'ointment', 'cream', 'vitamin', 'tetrafol', 'ace blend', 'probiotic', 'vsl'],
  water: ['water', 'ml of water', 'glass', 'bottle', 'sip', 'litre'],
  symptoms: ['ulcer', 'tongue', 'acne', 'gas', 'bloating', 'itch', 'pain', 'burn', 'blood', 'headache', 'dry throat'],
  sleep: ['sleep', 'slept', 'woke', 'wake'],
  weight: ['kg', 'weight'],
  food: [
    'breakfast', 'lunch', 'dinner', 'snack', 'idli', 'dosa', 'rice', 'dal', 'roti', 'chapati', 'sabzi',
    'sambar', 'poha', 'upma', 'fruit', 'apple', 'banana', 'guava', 'curd', 'milk', 'ice cream',
  ],
};

/** If a line matches more than one category, the first in this order wins (Daily Log Next BASE_PRIORITY). */
export const BASE_PRIORITY: readonly string[] = ['gudlax', 'fibre', 'stool', 'medicines', 'water', 'symptoms', 'sleep', 'weight', 'food'];

/** Built-in categories in Daily Log Next's order. */
export const BASE_IDS = ['water', 'food', 'fibre', 'gudlax', 'stool', 'medicines', 'symptoms', 'sleep', 'weight', 'notes'] as const;
export type BaseId = (typeof BASE_IDS)[number];

/** Hidden for someone new: these three were Daily Log's owner's own (PARITY 71). Settings can show them. */
export const NEW_USER_HIDDEN: readonly string[] = ['gudlax', 'fibre', 'stool'];

/** Colours of the built-in categories (Daily Log Next BASE_CAT_COLORS), the same in every theme. */
export const BASE_CAT_COLORS: Readonly<Record<string, string>> = {
  water: C.c_4f8ea8,
  food: C.c_b99470,
  fibre: C.c_609966,
  gudlax: C.c_8a7bb5,
  stool: C.c_8a6a4a,
  medicines: C.c_c0707f,
  symptoms: C.c_c4584c,
  sleep: C.c_5a76b8,
  weight: C.c_4f8ea8,
  notes: C.c_5f6f52,
};

/** Colour of an unknown category or one of your own with no colour. */
export const FALLBACK_CAT_COLOR = C.c_b4c2c0;

/** Anything with no match goes here. */
export const FALLBACK_CATEGORY = 'food';

export type CustomCategory = { id: string; name: string; keywords: string[]; color?: string };
/** What you changed: the same shape as the server's category_prefs row. */
export type CategoryPrefs = { names: Record<string, string>; hidden: string[]; custom: CustomCategory[] };

export const NEW_USER_PREFS: CategoryPrefs = { names: {}, hidden: [...NEW_USER_HIDDEN], custom: [] };

export type Category = {
  id: string;
  /** Your own name, or null for the built-in name (i18n `categories.<id>.name`). */
  name: string | null;
  hidden: boolean;
  custom?: true;
  /** Your own category's words, shown as its hint. */
  hint?: string;
};

export type CategoryState = {
  /** Built-in first (in order), then your own. Hidden ones are included with hidden: true. */
  categories: Category[];
  keywords: Record<string, string[]>;
  /** Order words are tried in: your own visible categories with words first, then the visible built-in ones. */
  priority: string[];
  colors: Record<string, string>;
};

/** Daily Log Next's categoryState, from your changes. Water can never be hidden. */
export function categoryState(prefs: CategoryPrefs = NEW_USER_PREFS): CategoryState {
  const { names, hidden, custom } = prefs;
  const isHidden = (id: string) => hidden.includes(id) && id !== 'water';
  const categories: Category[] = [
    ...BASE_IDS.map((id) => ({ id, name: names[id] || null, hidden: isHidden(id) })),
    ...custom.map((c) => ({ id: c.id, name: names[c.id] || c.name, hidden: isHidden(c.id), custom: true as const, hint: c.keywords.filter(Boolean).join(', ') })),
  ];
  const keywords: Record<string, string[]> = {};
  for (const id of Object.keys(BASE_KEYWORDS)) keywords[id] = [...BASE_KEYWORDS[id]];
  const colors: Record<string, string> = { ...BASE_CAT_COLORS };
  for (const c of custom) {
    keywords[c.id] = c.keywords.filter(Boolean);
    colors[c.id] = c.color || FALLBACK_CAT_COLOR;
  }
  // Parn skips hidden categories here too, so a hidden one is never picked while typing (Daily Log Next did pick them).
  const priority = [...custom.filter((c) => !isHidden(c.id) && keywords[c.id].length).map((c) => c.id), ...BASE_PRIORITY.filter((id) => !isHidden(id))];
  return { categories, keywords, priority, colors };
}

export const DEFAULT_STATE = categoryState();

export function visibleCategories(st: CategoryState): Category[] {
  return st.categories.filter((c) => !c.hidden);
}

export function findCategory(st: CategoryState, id: string): Category | undefined {
  return st.categories.find((c) => c.id === id);
}

export function categoryColor(st: CategoryState, id: string): string {
  return st.colors[id] || FALLBACK_CAT_COLOR;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Does `keyword` match `text`? "tab", "vsl", "sip" match whole words only; "kg" matches "65kg" and "65 kg";
 * other words match the start of a word ("burn" matches "burning").
 */
export function keywordMatches(text: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const esc = escapeRegex(kw);
  if (kw === 'tab' || kw === 'vsl' || kw === 'sip') return new RegExp(`\\b${esc}\\b`, 'i').test(text);
  if (kw === 'kg') return /(?:^|[^a-z])kg(?![a-z])/i.test(text);
  return new RegExp(`\\b${esc}`, 'i').test(text);
}

function targetFor(catId: string, clean: string): string {
  // "ice cream" never counts as the medicine "cream".
  return catId === 'medicines' ? clean.replace(/\bice\s+cream\b/g, ' ') : clean;
}

/** Every category whose words match this line, in priority order. */
export function matchedCats(text: string | null | undefined, st: CategoryState = DEFAULT_STATE): string[] {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean) return [];
  return st.priority.filter((id) => (st.keywords[id] || []).some((kw) => keywordMatches(targetFor(id, clean), kw)));
}

/** Category by words. Empty text or no match: food. */
export function detectCategory(text: string | null | undefined, st: CategoryState = DEFAULT_STATE): string {
  return matchedCats(text, st)[0] ?? FALLBACK_CATEGORY;
}

/** Sentences about feelings or cause and effect are left to the AI. */
export const REL_RE = /\b(felt|feel|feeling|after|before|because|while|since|during|due to|made me|makes me)\b/i;

/** A category only when exactly one visible category matches a short plain line (160 characters at most). Else null. */
export function localCat(text: unknown, st: CategoryState = DEFAULT_STATE): string | null {
  const t = String(text || '').trim();
  if (!t || t.length > 160 || REL_RE.test(t)) return null;
  const cats = matchedCats(t, st);
  return cats.length === 1 ? cats[0] : null;
}
