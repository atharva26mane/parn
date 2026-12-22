// Drink cards (Daily Log Next's drinkOf, drinkText and setCups in src/lib/ai/meals.ts): a food card that names a
// caffeine drink (chai, coffee, tea, cola) shows as a drink with a cups stepper, 1 to 9 cups. The saved food text
// reads "2 cups coffee", so the day's caffeine (dln/track/caffeine) still finds the drink.
import { cafOf } from '../dln/track/caffeine';

const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4 };
const COUNT_RE = /^(?:(\d{1,2}|a|an|one|two|three|four|ek|do|teen)\b\s*(?:x\s*)?(?:cups?|mugs?|glass(?:es)?|kulhads?|cutting)?\s*(?:of\s+)?)/i;
const COUNT_AFTER_RE = /\s*(?:x\s*(\d{1,2})|(\d{1,2})\s*(?:cups?|times))\s*$/i;

export const CUPS_MIN = 1;
export const CUPS_MAX = 9;

export type Drink = { name: string; cups: number; caf: string };

/** "2 cups coffee" is { name: 'coffee', cups: 2, caf: 'coffee' }; null when the words are not a caffeine drink. */
export function drinkOf(part: string): Drink | null {
  const raw = String(part || '').trim();
  const d = cafOf({ id: '', text: raw, cat: 'food', time: '00:00', createdAt: 0 });
  if (!d) return null;
  let cups = 1;
  let name = raw;
  const m = COUNT_RE.exec(name);
  if (m && m[0].trim()) {
    cups = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1].toLowerCase()] || 1;
    name = name.slice(m[0].length);
  }
  const a = COUNT_AFTER_RE.exec(name);
  if (a) {
    cups = Number(a[1] || a[2]);
    name = name.slice(0, a.index);
  }
  name = name.replace(/^(?:of|cups?|mugs?)\s+/i, '').trim();
  // "tea and toast" is a meal, not a drink card.
  if (!name || /,|\+|&|\band\b|\bwith\b/i.test(name)) return null;
  return { name, cups: clampCups(cups), caf: d.id };
}

export const clampCups = (n: number) => Math.max(CUPS_MIN, Math.min(CUPS_MAX, Math.round(n) || CUPS_MIN));

/** The saved text of a drink card: "1 cup adrak chai", "2 cups coffee". */
export function drinkText(name: string, cups: number): string {
  const n = clampCups(cups);
  return `${n} ${n === 1 ? 'cup' : 'cups'} ${name}`;
}

/** The drink name with a capital, for the card: "Adrak chai". */
export const drinkTitle = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
