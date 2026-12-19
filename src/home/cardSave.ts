// Turns a card from the Ask bar (local reader now, the AI later) into one row for Parn's tables.
// Daily Log keeps every entry in one list with a category; Parn has a table per kind, so each
// category maps to the table that fits. Pure: returns what to save; saveCards.ts writes it.
import type { Card } from '../logic/localParse';
import type { SignalAnswers } from '../logic/trackSignal';
import type { SleepSrc } from '../db/wellbeing';
import type { ActivityKind, Meal, ReminderRepeat, TodoDue } from '../db/types';
import { dayMinutes, nowDayMinutes } from '../logic/checkinSlots';
import { minutesToDate } from './model';
import type { MealLink } from '../reminders/mealLink';
import type { CleanPlan } from '../dln/plans/plans';

export type SaveOp =
  | { table: 'water'; ml: number; at: Date | null }
  | { table: 'food'; meal: Meal; text: string; at: Date | null }
  | { table: 'supplement'; name: string; dose?: string; at: Date | null }
  | { table: 'activity'; kind: ActivityKind; minutes: number; at: Date | null }
  | { table: 'note'; text: string; at: Date | null }
  | { table: 'entry'; cat: string; text: string; at: Date | null }
  | { table: 'sleep'; dayKey: string; bed: string | null; wake: string | null; quality: number | null; skipped?: boolean; src: SleepSrc }
  | { table: 'feel'; answers: SignalAnswers; at: Date | null }
  | { table: 'todo'; title: string; due: TodoDue }
  | { table: 'reminder'; title: string; time: string; repeat: ReminderRepeat; link?: MealLink }
  /** From the chat ("started my bottle", "finished my bottle"): start the bottle, or finish it, logging only what is left. */
  | { table: 'bottle'; act: 'start'; size: number }
  | { table: 'bottle'; act: 'finish'; ml: number }
  /** From the chat: short facts for the AI to remember (Settings → AI → What the AI remembers). */
  | { table: 'memory'; notes: string[] }
  /** From the chat: a new plan for a big goal, or a change to one ("replaces" names it). Saved only after Add. */
  | { table: 'plan'; plan: CleanPlan };

/** A typed time earlier today, or null for now. A time still to come is not allowed for a log, so it means now. */
export function timeToday(hhmm: string | null, now: Date): Date | null {
  const atMin = dayMinutes(hhmm);
  if (atMin === null) return null;
  const nowMin = nowDayMinutes(now);
  if (atMin > nowMin) return null;
  // Day minutes count on past midnight (4 AM rule), so 23:30 at 1 AM is last night.
  return minutesToDate(atMin, now);
}

export function mealFor(text: string, at: Date): Meal {
  const t = text.toLowerCase();
  for (const meal of ['breakfast', 'lunch', 'dinner', 'snack'] as Meal[]) if (t.includes(meal)) return meal;
  const h = at.getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  return 'dinner';
}

export function activityOf(text: string): { kind: ActivityKind; minutes: number } {
  const t = text.toLowerCase();
  const kind: ActivityKind = /\bwalk/.test(t) ? 'walk' : /\brun/.test(t) ? 'run' : /\bgym\b|workout/.test(t) ? 'gym' : 'other';
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/.exec(t);
  const mins = /(\d+)\s*(?:m|min|mins|minute|minutes)\b/.exec(t);
  let minutes = 30;
  if (hours) minutes = Math.round(+hours[1] * 60);
  else if (mins) minutes = +mins[1];
  return { kind, minutes: Math.min(600, Math.max(1, minutes)) };
}

const DUE: Record<string, TodoDue> = { today: 'today', daily: 'today', tomorrow: 'tomorrow', week: 'week', '2weeks': '2weeks', month: 'month' };

/** Sentence case for a title read from words: "take iron" becomes "Take iron". The rest stays as typed. */
export const sentence = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export function saveOp(card: Card, now: Date): SaveOp {
  if (card.kind === 'todo') return { table: 'todo', title: sentence(card.text), due: DUE[card.when] ?? 'today' };
  if (card.kind === 'reminder') return { table: 'reminder', title: sentence(card.text), time: card.time, repeat: card.repeat === 'daily' ? 'daily' : 'once', ...(card.link ? { link: card.link } : {}) };
  const at = timeToday(card.time, now);
  const when = at ?? now;
  switch (card.cat) {
    case 'water':
      return { table: 'water', ml: card.ml ?? 0, at };
    case 'food':
      return { table: 'food', meal: mealFor(card.text, when), text: card.text, at };
    case 'medicines':
      return { table: 'supplement', name: card.text, at };
    case 'activity':
      return { table: 'activity', ...activityOf(card.text), at };
    default:
      // Symptoms, sleep, weight and the person's own categories are kept as a note with their words.
      return { table: 'note', text: card.text, at };
  }
}
