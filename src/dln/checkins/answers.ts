// Answering a card. Ports the reducers in `onClick`, `onInput` and the submit handler of the check-in block
// (index.html ~12063-12088). Each returns the new answer for the card; the screen stores it and redraws.
import type { Settings } from '../storage/types';
import { type Card, type FoodAnswer } from './cards';
import { ckMeals, type Meal } from './slots';
import { ckToMin, hm } from './time';

export type Signals = Record<string, boolean | number>;
export interface MedsAnswer {
  took: string[];
}
export type MealsAnswer = Record<Meal, string>;

/** Delay before a one-tap answer moves on: swatch and battery 900 ms, others 380 ms. */
export function autoAdvanceMs(c: Card): number {
  return c.t === 'swatch' || c.t === 'battery' ? 900 : 380;
}
/** A one-tap card (data-v): faces, battery, swatch, choice, mealtime. */
export function isOneTap(c: Card): boolean {
  return c.t === 'faces' || c.t === 'battery' || c.t === 'swatch' || c.t === 'choice' || c.t === 'mealtime';
}
/** "Skipped" on a food card moves on after 450 ms. */
export const QTY_SKIP_MS = 450;
/** The card flies away for 230 ms before the next one shows. */
export const FLY_MS = 230;

/** stepper -/+ : 0..5 */
export function stepBy(a: unknown, d: number): number {
  const n = ((a as number) || 0) + d;
  return Math.max(0, Math.min(5, n));
}

/** meals -15 / +15 on one meal */
export function nudgeMeal(a: unknown, settings: Settings, meal: Meal, d: number): MealsAnswer {
  const m: MealsAnswer = Object.assign({}, (a as MealsAnswer) || ckMeals(settings));
  m[meal] = hm((ckToMin(m[meal]) ?? 0) + d);
  return m;
}
/** typing a meal time: kept only when it reads HH:MM */
export function typeMeal(a: unknown, settings: Settings, meal: Meal, value: string): MealsAnswer | null {
  const m: MealsAnswer = Object.assign({}, (a as MealsAnswer) || ckMeals(settings));
  if (/^\d{2}:\d{2}$/.test(value)) {
    m[meal] = value;
    return m;
  }
  return null;
}

function food(a: unknown): FoodAnswer {
  const f = a as FoodAnswer | undefined;
  return f ? { items: f.items.slice(), qty: f.qty } : { items: [], qty: 'normal' };
}
/** tap a food chip: toggle it; "skipped" goes back to "normal" */
export function toggleFood(a: unknown, x: string): FoodAnswer {
  const f = food(a);
  const j = f.items.indexOf(x);
  if (j >= 0) f.items.splice(j, 1);
  else f.items.push(x);
  if (f.qty === 'skipped') f.qty = 'normal';
  return f;
}
export function setQty(a: unknown, qty: string): FoodAnswer {
  const f = food(a);
  f.qty = qty;
  return f;
}
/** "Something else" typed: lower case, added once; "skipped" goes back to "normal". Empty text: null (nothing). */
export function addFood(a: unknown, text: string): FoodAnswer | null {
  let v = (text || '').trim();
  if (!v) return null;
  const f = food(a);
  v = v.toLowerCase();
  if (f.items.indexOf(v) < 0) f.items.push(v);
  if (f.qty === 'skipped') f.qty = 'normal';
  return f;
}

/** tap a signal: "fine" (All good) clears the others and toggles; any other clears "fine". */
export function toggleSignal(a: unknown, sig: string): Signals {
  let s: Signals = Object.assign({}, (a as Signals) || {});
  if (sig === 'fine') s = s.fine ? {} : { fine: 1 };
  else {
    delete s.fine;
    s[sig] = !s[sig];
  }
  return s;
}

export function toggleMed(a: unknown, med: string): MedsAnswer {
  const md: MedsAnswer = { took: ((a as MedsAnswer | undefined)?.took || []).slice() };
  const mi = md.took.indexOf(med);
  if (mi >= 0) md.took.splice(mi, 1);
  else md.took.push(med);
  return md;
}

/** The medicine reminder form: what is passed to `__remAdd` (time defaults to 09:00). Empty name: null. */
export function medReminder(text: string, time: string): { text: string; time: string; repeat: 'daily' } | null {
  const v = (text || '').trim();
  if (!v) return null;
  return { text: v, time: time || '09:00', repeat: 'daily' };
}

/** The tomorrow form: the to-do text (added with `__todoAdd(v, 'tomorrow', '')`) and the new list. Empty: null. */
export function addTomorrow(a: unknown, text: string): { todo: string; list: string[] } | null {
  const v = (text || '').trim();
  if (!v) return null;
  const tl = ((a as string[]) || []).slice();
  tl.push(v);
  return { todo: v, list: tl };
}

/** Stepper label: 5 and more read "5+". Chips: 0 = "Not once". */
export function stepLabel(n: number): string {
  return n >= 5 ? '5+' : String(n);
}
export function stepChip(v: number): string {
  return v === 0 ? 'Not once' : v === 5 ? '5+' : String(v);
}

/** Head counter: "2 of 8", or "Done" after the last card. Button: "Later" / "Close"; next: "Next" / "Finish". */
export function counter(i: number, total: number): string {
  return i < total ? i + 1 + ' of ' + total : 'Done';
}
export function nextLabel(i: number, total: number): string {
  return i === total - 1 ? 'Finish' : 'Next';
}

export interface Deck {
  i: number;
  a: Record<string, unknown>;
  done: Record<string, boolean>;
}
/** `go(dir, skip)`: skip drops the answer; done[id] = !skip; moves to the next card. */
export function goNext(d: Deck, cards: Card[], skip: boolean): Deck {
  const c = cards[d.i];
  const a = { ...d.a };
  const done = { ...d.done };
  if (c) {
    if (skip) delete a[c.id];
    done[c.id] = !skip;
  }
  return { i: d.i + 1, a, done };
}
