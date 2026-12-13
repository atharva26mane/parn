// The local parser answers plain one-line logs without calling the AI.
// Ported from Daily Log (localParse, stripWhenBits, __nlpFix). Replies are built by the UI from
// these results through i18n, so no text lives here.
import { matchedCats, REL_RE, DEFAULT_CATEGORIES, type Category } from './parseCategories';
import { dayDiff, toMinutes } from './dates';
import { findTimes, parseWhen } from './time';
import { bucket, type DueBucket } from './todoDue';
import { detectMealLink, type MealLink } from '../reminders/mealLink';
import { parseWaterAmount, DEFAULT_UNITS, type WaterUnits, type WaterWhy } from './waterParse';

export const NEG_RE =
  /\b(not|never|skip|skipped|skipping|forgot|forget|missed|miss|without|didn'?t|did not|don'?t|nahi|nahin|nhi|bhool|bhul|bhoola)\b|\bno\b/i;
export const DAYW_RE = /\b(yesterday|last night|day before|kal|parso)\b/i;
export const QUEST_RE = /\?|^\s*(how|what|when|why|which|where|should|can|could|is|are|kya|kab|kaise|kitna)\b/i;
export const CMD_RE =
  /\b(?:change|edit|set|turn|switch|move|update|delete|remove|erase|rename|cancel|hide|enable|disable|undo|correct|fix)\b|\b(?:wake|sleep|bed|breakfast|lunch|dinner)\s*(?:time|goal)\b|\bwater\s+(?:goal|plan)\b|\b(?:goal|settings?|theme|signals?|categor(?:y|ies)|text size|copy button|vibration)\b/i;
export const COMPOUND_RE = /\b(and|then|also|aur)\b|[,;&+]/i;
const REM_LEAD = /^(?:remind me to|remind me|reminder to)\s+/i;
const TODO_LEAD = /^(?:to-?do:?\s*|to do:?\s*|need to\s+|have to\s+|remember to\s+|don'?t forget to\s+)|^(?=(?:buy|call)\b)/i;
const DAILY_RE = /\b(daily|every ?day)\b/i;

/** Remove times and day words so only the thing itself is left ("call mom"). */
export function stripWhenBits(s: string): string {
  return String(s || '')
    .replace(/\b(?:at|by|@)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?/gi, ' ')
    .replace(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?/gi, ' ')
    .replace(/\b\d{1,2}\s*(?:am|pm)\b/gi, ' ')
    .replace(/\b(today|tomorrow|tmrw|tonight|daily|every ?day)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

/** Takes "after lunch", "before breakfast", "khane ke baad" out of a reminder's name; the card shows the meal itself. */
export function stripMealBits(s: string): string {
  return s
    .replace(/\b(after|before|post|pre)\s+(my\s+|the\s+)?(breakfast|lunch|dinner|supper|meals?|food|khana)\b/gi, ' ')
    .replace(/\b(breakfast|lunch|dinner|nashta|khane|khana|jevan|jevna)\s+(ke\s+)?(baad|pehle|pahle|nantar|aadhi|adhi)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
}

export type Repeat = 'today' | 'tomorrow' | 'daily';

/** With `link`, the reminder follows a meal ("after lunch") and `time` is empty until it is saved. */
export type ReminderCard = { kind: 'reminder'; text: string; time: string; repeat: Repeat; due?: string; once?: boolean; link?: MealLink };
export type TodoCard = { kind: 'todo'; text: string; when: DueBucket | 'daily'; time: string; due?: string };
export type EntryCard = { kind: 'entry'; cat: string; text: string; /** null = now */ time: string | null; ml?: number };
export type Card = ReminderCard | TodoCard | EntryCard;

export type NotSureWhy =
  | 'empty'
  | 'long'
  | 'question'
  | 'feeling'
  | 'command'
  | 'otherDay'
  | 'timeUnclear'
  | 'compound'
  | 'reminderNoTime'
  | 'reminderNoName'
  | 'todoNoName'
  | 'negation'
  | 'manyCategories'
  | 'noKeyword'
  | 'water'
  | 'weight';

export type LocalResult = { sure: true; items: Card[] } | { sure: false; why: NotSureWhy; waterWhy?: WaterWhy };

/**
 * Put the day and time the user wrote onto a to-do or reminder, using the part of the sentence
 * that names it. The AI's own time only wins when the user's time was ambiguous and the AI picked the same hour.
 */
export function applyWhen<T extends TodoCard | ReminderCard>(p: T, userText: string, count: number, today: string): T {
  const words = String(p.text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  let best: string | null = null;
  let bestScore = 0;
  for (const clause of String(userText || '').split(/,|;|\band\b|\bthen\b|\balso\b/i)) {
    const c = clause.toLowerCase();
    const score = words.filter((w) => c.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = clause;
    }
  }
  const r = parseWhen(best ?? (count === 1 ? userText : p.text), today);
  const out = { ...p };
  if (r.due) {
    out.due = r.due;
    if (out.kind === 'todo') (out as TodoCard).when = bucket(r.due, today);
    if (out.kind === 'reminder') {
      const rem = out as ReminderCard;
      if (rem.repeat === 'today' || rem.repeat === 'tomorrow') {
        const n = dayDiff(today, r.due);
        if (n <= 0) rem.repeat = 'today';
        else if (n === 1) rem.repeat = 'tomorrow';
        else rem.once = true;
      }
    }
  }
  if (r.time) {
    const aiH = out.time ? Math.floor(toMinutes(out.time) / 60) : -1;
    const userH = Math.floor(toMinutes(r.time) / 60);
    if (!(r.ambiguous && aiH >= 0 && aiH % 12 === userH % 12)) out.time = r.time;
  }
  return out;
}

export type LocalParseOptions = { today: string; categories?: Category[]; units?: WaterUnits; /** for "after food" with no meal named */ now?: Date };

/** One line to cards, or "not sure" with the reason (then the AI or a question takes over). */
export function localParse(raw: string, opts: LocalParseOptions): LocalResult {
  const categories = opts.categories ?? DEFAULT_CATEGORIES;
  const text = String(raw || '').trim().replace(/\s+/g, ' ');
  const no = (why: NotSureWhy, waterWhy?: WaterWhy): LocalResult => ({ sure: false, why, ...(waterWhy ? { waterWhy } : {}) });
  if (!text) return no('empty');
  if (text.length > 120 || text.split(' ').length > 10) return no('long');
  if (QUEST_RE.test(text)) return no('question');
  // "after lunch" in a reminder is the meal it follows, not a feeling; other lines with after/before go to the AI.
  const mealReminder = REM_LEAD.test(text) && !findTimes(text).length && !!detectMealLink(text, opts.now ?? new Date());
  if (REL_RE.test(text) && !mealReminder) return no('feeling');
  if (CMD_RE.test(text)) return no('command');
  if (DAYW_RE.test(text)) return no('otherDay');
  const times = findTimes(text);
  const distinct = Array.from(new Set(times.map((f) => f.time)));
  if (distinct.length > 1 || times.some((f) => f.ambiguous)) return no('timeUnclear');

  let m = REM_LEAD.exec(text);
  if (m) {
    if (COMPOUND_RE.test(text)) return no('compound');
    // A typed time wins; with no time, "after lunch" or "khane ke baad" ties the reminder to the meal.
    const link = distinct.length ? null : detectMealLink(text, opts.now ?? new Date());
    if (!distinct.length && !link) return no('reminderNoTime');
    const label = stripMealBits(stripWhenBits(text.slice(m[0].length))).replace(/^to\s+/i, '');
    if (!label) return no('reminderNoName');
    if (link) return { sure: true, items: [applyWhen<ReminderCard>({ kind: 'reminder', text: label.slice(0, 40), time: '', repeat: DAILY_RE.test(text) ? 'daily' : 'today', link }, text, 1, opts.today)] };
    const p: ReminderCard = { kind: 'reminder', text: label.slice(0, 40), time: distinct[0], repeat: DAILY_RE.test(text) ? 'daily' : 'today' };
    return { sure: true, items: [applyWhen(p, text, 1, opts.today)] };
  }
  m = TODO_LEAD.exec(text);
  if (m) {
    if (COMPOUND_RE.test(text) || NEG_RE.test(text)) return no('compound');
    const label = stripWhenBits(text.slice(m[0].length));
    if (label.length < 3) return no('todoNoName');
    const p: TodoCard = { kind: 'todo', text: label.slice(0, 80), when: DAILY_RE.test(text) ? 'daily' : 'today', time: distinct[0] || '' };
    return { sure: true, items: [applyWhen(p, text, 1, opts.today)] };
  }

  if (NEG_RE.test(text)) return no('negation');
  const cats = matchedCats(text, categories);
  if (cats.length !== 1) return no(cats.length ? 'manyCategories' : 'noKeyword');
  const cat = cats[0];
  const time = distinct[0] ?? null;
  if (cat === 'water') {
    const w = parseWaterAmount(text, opts.units ?? DEFAULT_UNITS);
    if (!w.ok) return no('water', w.why);
    return { sure: true, items: [{ kind: 'entry', cat, text: `water ${w.ml}ml`, time, ml: w.ml }] };
  }
  if (cat === 'weight') {
    const mw = /(\d{2,3}(?:\.\d+)?)\s*kg/i.exec(text);
    if (!mw || +mw[1] < 20 || +mw[1] > 300) return no('weight');
  }
  const body = cat === 'weight' || cat === 'sleep' ? text : stripWhenBits(text) || text;
  return { sure: true, items: [{ kind: 'entry', cat, text: body, time }] };
}
