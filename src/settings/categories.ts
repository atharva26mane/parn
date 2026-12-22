// Your categories (Settings > Categories), as in Daily Log Next's categories sheet (lib/settings/categoriesEdit.ts):
// rename any category, hide the ones you do not use, delete your own, add your own with words and a colour.
// Kept on this phone only (the settings table never syncs), so there is no database change. The shape is the same
// as the server's category_prefs row, so it can sync later without a change here.
// The + sheet chips and Add entry read useCategories(userId).state; onboarding's plan switches write the hidden list.
import { useCallback, useEffect, useState } from 'react';
import { getDb } from '../db';
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { C } from '../dln/design/jsPalette';
import { BASE_IDS, categoryState, DEFAULT_STATE, NEW_USER_PREFS, type Category, type CategoryPrefs, type CategoryState, type CustomCategory } from '../logic/categories';

/** A name is kept to 24 letters (Daily Log Next CAT_NAME_MAX). */
export const CAT_NAME_MAX = 24;
/** Most of your own categories (Daily Log Next MAX_CUSTOM_CATEGORIES, and the server's check). */
export const MAX_CUSTOM = 12;
/** Colours offered for your own categories, in order (Daily Log Next CUSTOM_COLORS). */
export const CUSTOM_COLORS: readonly string[] = [C.c_e07a5f, C.c_3d8fa6, C.c_81b29a, C.c_f2cc8f, C.c_9b7ede, C.c_d4829b, C.c_6d8f4e, C.c_c28a3a];

const key = (userId: string) => `category_prefs:${userId}`;

const isStrRecord = (v: unknown): v is Record<string, string> => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'string');
const isCustom = (v: unknown): v is CustomCategory => {
  const c = v as CustomCategory;
  return !!c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.keywords) && c.keywords.every((k) => typeof k === 'string') && (c.color === undefined || typeof c.color === 'string');
};

/** Reads the saved value. Nothing saved, or anything broken, gives the new-user defaults. */
export function parsePrefs(raw: string | null): CategoryPrefs {
  if (!raw) return NEW_USER_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<CategoryPrefs>;
    return {
      names: isStrRecord(v.names) ? v.names : {},
      hidden: Array.isArray(v.hidden) ? v.hidden.filter((x): x is string => typeof x === 'string') : [...NEW_USER_PREFS.hidden],
      custom: Array.isArray(v.custom) ? v.custom.filter(isCustom).slice(0, MAX_CUSTOM) : [],
    };
  } catch {
    return NEW_USER_PREFS;
  }
}

/** The show switch (water has none and is always on). */
export function setCatHidden(p: CategoryPrefs, id: string, show: boolean): CategoryPrefs {
  if (id === 'water') return p;
  const hidden = p.hidden.filter((x) => x !== id);
  if (!show) hidden.push(id);
  return { ...p, hidden };
}

/** A typed name: trimmed, kept to 24 letters; an empty box goes back to the built-in name. */
export function renameCat(p: CategoryPrefs, id: string, value: string): CategoryPrefs {
  const v = value.replace(/\s+/g, ' ').trim().slice(0, CAT_NAME_MAX);
  const names = { ...p.names };
  if (v) names[id] = v;
  else delete names[id];
  return { ...p, names };
}

/** Removes one of your own categories (built-in ones can only be hidden). Its name and hidden mark go too. */
export function deleteCat(p: CategoryPrefs, id: string): CategoryPrefs {
  if (!p.custom.some((c) => c.id === id)) return p;
  const names = { ...p.names };
  delete names[id];
  return { names, hidden: p.hidden.filter((x) => x !== id), custom: p.custom.filter((c) => c.id !== id) };
}

export type AddCatResult = { ok: false; reason: 'noName' | 'exists' | 'full' } | { ok: true; prefs: CategoryPrefs; name: string };

/**
 * "Add category": a name is needed and must be new (compared with every name shown, so pass the names in the person's
 * language); words split on commas, and with none the name is the word. Up to 12 of your own.
 */
export function addCat(p: CategoryPrefs, name: string, keywords: string, color: string, shownNames: readonly string[], rand: () => number = Math.random): AddCatResult {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, CAT_NAME_MAX);
  if (!n) return { ok: false, reason: 'noName' };
  if (shownNames.some((s) => s.toLocaleLowerCase() === n.toLocaleLowerCase())) return { ok: false, reason: 'exists' };
  if (p.custom.length >= MAX_CUSTOM) return { ok: false, reason: 'full' };
  let kws = keywords.split(',').map((x) => x.trim().toLocaleLowerCase()).filter(Boolean);
  if (!kws.length) kws = [n.toLocaleLowerCase()];
  const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10);
  let id = '';
  do id = `c_${slug}${Math.floor(rand() * 900 + 100)}`;
  while (p.custom.some((c) => c.id === id));
  return { ok: true, prefs: { ...p, custom: [...p.custom, { id, name: n, color, keywords: kws }] }, name: n };
}

/**
 * Onboarding's "Start tracking" (DLN finishOnboarding): each built-in category the plan switched off is hidden, the
 * ones it switched on are shown. Water is always on; gudlax keeps how it was (the plan never shows it); your own
 * categories keep their show switch, names and words.
 */
export function planHidden(p: CategoryPrefs, shown: readonly string[]): CategoryPrefs {
  const hide = BASE_IDS.filter((id) => id !== 'water' && (id === 'gudlax' ? p.hidden.includes('gudlax') : !shown.includes(id)));
  return { ...p, hidden: [...hide, ...p.hidden.filter((id) => !(BASE_IDS as readonly string[]).includes(id))] };
}

/** How many of your own (the Settings row's value). */
export const customCount = (p: CategoryPrefs) => p.custom.length;

export async function getCategoryPrefs(db: Db, userId: string): Promise<CategoryPrefs> {
  return parsePrefs(await getSetting(db, key(userId)));
}

export async function saveCategoryPrefs(db: Db, userId: string, p: CategoryPrefs): Promise<void> {
  await setSetting(db, key(userId), JSON.stringify(p));
  emitCategoriesChanged(userId, p);
}

// Every screen that shows categories hears a change at once.
type Listener = (userId: string, p: CategoryPrefs) => void;
const listeners = new Set<Listener>();
export function onCategoriesChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function emitCategoriesChanged(userId: string, p: CategoryPrefs): void {
  listeners.forEach((fn) => fn(userId, p));
}

export type UseCategories = { prefs: CategoryPrefs; state: CategoryState; loaded: boolean; save: (next: CategoryPrefs) => Promise<void> };

/** Your categories for this person: the saved changes and the state built from them. Defaults until loaded. */
export function useCategories(userId: string): UseCategories {
  const [prefs, setPrefs] = useState<{ userId: string; p: CategoryPrefs } | null>(null);
  useEffect(() => {
    let live = true;
    void getDb().then((db) => getCategoryPrefs(db, userId)).then((p) => { if (live) setPrefs({ userId, p }); }, () => undefined);
    const off = onCategoriesChanged((u, p) => { if (u === userId) setPrefs({ userId, p }); });
    return () => { live = false; off(); };
  }, [userId]);
  const save = useCallback(async (next: CategoryPrefs) => {
    setPrefs({ userId, p: next });
    await saveCategoryPrefs(await getDb(), userId, next);
  }, [userId]);
  const mine = prefs?.userId === userId ? prefs.p : null;
  return { prefs: mine ?? NEW_USER_PREFS, state: mine ? categoryState(mine) : DEFAULT_STATE, loaded: !!mine, save };
}

export type { Category };
