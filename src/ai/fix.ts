// Daily Log Next PR 27 ("Ask G"): corrections and complaints about the cards just shown change those cards and
// never make new entries. "sorry 11 am", "not lunch but snack", "make it 2", "you are adding it as Lunch",
// "wrong". Ported from daily-log-react src/lib/ai/fix.ts and meals.ts, on Parn's save cards.
// Parn changes cards that still wait for Add. A card already added is changed by the AI's normal "change"
// cards (log_edit), so nothing is saved without a tap (Parn rule 3). Returns codes; words live in i18n (ai.fix.*).
import type { Meal } from '../db/types';
import { findTimes } from '../logic/time';
import { timeToday, type SaveOp } from '../home/cardSave';

export type MealTag = Meal;

// "tiffin" is taken as a snack (the simplest default; "make it lunch" fixes a packed lunch).
const WORDS: [RegExp, MealTag][] = [
  [/\b(?:(?:mid-?day|midday|evening|morning|night|late)\s+)?snacks?\b|\btiffin\b|\bnibbles?\b|\bnaashta\b/g, 'snack'],
  [/\bbreakfast\b|\bnaa?shta\b|\bbrunch\b/g, 'breakfast'],
  [/\blunch\b|\bdopahar ka khana\b/g, 'lunch'],
  [/\bdinner\b|\bsupper\b|\braat ka khana\b/g, 'dinner'],
];

/** Words that start a correction of the cards just shown. */
export const FIX_LEAD_RE =
  /^\s*(?:sorry|sry|oops|ops|no\b|nope|nah|not\b|actually|wait|wrong|that'?s|thats|it'?s (?:wrong|not)|make it|change it|change to|it was|it is|you are|you're|youre|you added|you put|you made|you did|i said|i meant|galat)/i;
/** A complaint about what the app did ("you are adding it as Lunch"). */
export const COMPLAINT_RE =
  /\b(?:you are|you're|youre|you added|you put|you made|you did|you keep|why did you|why is it|it is wrong|it's wrong|its wrong|that'?s wrong|thats wrong|that'?s not right|not right|wrong|galat|keeps? (?:showing|adding|saying|putting|making))\b/i;
const NOT_BUT_RE = /\bnot\s+(?:a\s+)?(?:breakfast|lunch|dinner|supper|snacks?)\s+but\b/i;
const MAKE_RE = /^\s*(?:make it|change it|change to|it was|it'?s)\b/i;
const COUNT_RE = /^\s*(?:make it|change it to|change to|it was|only|just|no,?)?\s*(\d{1,2})\s*(?:cups?|pieces?|plates?|idlis?|rotis?|chapatis?)?\s*$/i;

/** Every meal word in a line, in order, with whether it is negated ("not lunch"). */
function mealHits(text: string): { tag: MealTag; at: number; not: boolean }[] {
  const t = String(text || '').toLowerCase();
  const out: { tag: MealTag; at: number; not: boolean }[] = [];
  WORDS.forEach(([re, tag]) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 8), m.index);
      out.push({ tag, at: m.index, not: /\b(?:not|no|nahi|nahin)\s+(?:a\s+|the\s+)?$/.test(before) });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}

/** The meal the user's words name ("not lunch but snack" -> snack), or null. */
export function mealWord(text: string): MealTag | null {
  const hits = mealHits(text).filter((h) => !h.not);
  return hits.length ? hits[hits.length - 1].tag : null;
}

/** The meal a complaint says is wrong ("you are adding it as Lunch" -> lunch). */
export function mealNamedWrong(text: string): MealTag | null {
  const hits = mealHits(text);
  if (COMPLAINT_RE.test(text)) return hits.length ? hits[hits.length - 1].tag : null;
  const neg = hits.filter((h) => h.not);
  return neg.length ? neg[neg.length - 1].tag : null;
}

/** Clock times in a line; "midday snack" is a meal, not 12:00. */
export function timesIn(text: string): string[] {
  return findTimes(String(text || '').replace(/\bmid-?day\s+(?=snacks?\b|tiffin\b|meal\b)/gi, '')).map((f) => f.time);
}

/** Cards this can change: logs with a time (water, food, supplements, notes, entries). */
type Timed = Extract<SaveOp, { at: Date | null }>;
const timed = (op: SaveOp): op is Timed => 'at' in op;

export type FixOutcome =
  /** The cards with the change made; they replace the waiting ones. */
  | { kind: 'changed'; ops: SaveOp[]; meal?: MealTag; time?: string; count?: number }
  /** Ask what to change, or which meal; `kept` when that was already asked (asked at most once). */
  | { kind: 'ask'; ask: 'what' | 'meal' }
  | { kind: 'kept' }
  /** A complaint names a meal the card does not have: "It's set as Snack at 11:00. Nothing new was added." */
  | { kind: 'already'; meal: MealTag; time: string };

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * A correction or complaint about the waiting cards. `cards`: the save cards of the last answer that still wait for
 * Add. `earlier`: the user's earlier messages, oldest first. `asked`: the questions (codes) the chat asked in its last
 * few answers. Null when the message is not a correction (or nothing waits), so the chat goes on as usual.
 */
export function understandFix(text: string, cards: SaveOp[], earlier: string[], asked: string[], now: Date): FixOutcome | null {
  if (!cards.length || !cards.every(timed)) return null;
  const complaint = COMPLAINT_RE.test(text);
  if (!complaint && !FIX_LEAD_RE.test(text) && !NOT_BUT_RE.test(text) && !MAKE_RE.test(text)) return null;
  const ask = (q: 'what' | 'meal'): FixOutcome => (asked.includes(q) ? { kind: 'kept' } : { kind: 'ask', ask: q });
  const food = cards.filter((op): op is Extract<SaveOp, { table: 'food' }> => op.table === 'food');

  let time: string | undefined;
  let meal: MealTag | undefined;
  let count: number | undefined;
  const distinct = Array.from(new Set(timesIn(text)));
  if (distinct.length === 1) time = distinct[0];

  if (complaint) {
    const wrong = mealNamedWrong(text);
    if (wrong && food.length) {
      if (food[0].meal !== wrong) return { kind: 'already', meal: food[0].meal, time: hhmm(food[0].at ?? now) };
      const want = lastSaidMeal(earlier, wrong);
      if (!want) return ask('meal');
      meal = want;
    } else if (!time) return ask('what');
  } else {
    meal = mealWord(text) ?? undefined;
  }
  if (!time) {
    const c = COUNT_RE.exec(text);
    if (c) count = Number(c[1]);
  }
  if (time === undefined && !meal && count === undefined) {
    // "sorry I forgot, also had a banana" is new food, not a correction.
    if (/\b(had|ate|drank|also|and)\b/i.test(text)) return null;
    return ask('what');
  }
  // A count changes one food card only ("2 idli"); water amounts are changed by typing the ml.
  if (count !== undefined && (cards.length !== 1 || cards[0].table !== 'food')) return ask('what');
  if (meal && !food.length && time === undefined && count === undefined) return ask('what');

  const at = time ? timeToday(time, now) : undefined;
  const ops = cards.map((op): SaveOp => {
    let next: SaveOp = op;
    if (at !== undefined) next = { ...next, at } as SaveOp;
    if (meal && next.table === 'food') next = { ...next, meal };
    if (count !== undefined && next.table === 'food') next = { ...next, text: /^\d+\s/.test(next.text) ? next.text.replace(/^\d+/, String(count)) : `${count} ${next.text}` };
    return next;
  });
  return { kind: 'changed', ops, ...(meal ? { meal } : {}), ...(time ? { time } : {}), ...(count !== undefined ? { count } : {}) };
}

/** The meal the user named earlier in the chat, other than the wrong one. */
function lastSaidMeal(earlier: string[], wrong: MealTag): MealTag | null {
  for (let i = earlier.length - 1; i >= 0 && i >= earlier.length - 8; i--) {
    const m = earlier[i];
    if (COMPLAINT_RE.test(m)) continue;
    const w = mealWord(m);
    if (w && w !== wrong) return w;
  }
  return null;
}

/** Is an entry the AI made really the user's own sentence about the app? Then it must never be saved. */
export function looksLikeComplaint(entryText: string, userText: string): boolean {
  const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const e = norm(entryText);
  const u = norm(userText);
  if (!e) return false;
  if (COMPLAINT_RE.test(entryText) || /^(?:not|no)\s+(?:breakfast|lunch|dinner|snack)\b/i.test(entryText)) return true;
  if (!COMPLAINT_RE.test(userText) && !FIX_LEAD_RE.test(userText)) return false;
  const ew = e.split(' ');
  const uw = new Set(u.split(' '));
  return ew.filter((w) => uw.has(w)).length / ew.length >= 0.6;
}
