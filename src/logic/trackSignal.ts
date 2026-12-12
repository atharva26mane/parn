// Track signal: log how you feel right now. Water signals go to the water plan, everything is saved
// as one symptoms entry, and simple rule-based tips come straight away (no AI needed).
// Returns codes only; i18n turns them into words (signal.*).
import type { BodySignal } from '../plan/engine';
import { URINE_TO_PLAN } from './checkinSlots';

export const URINE_SHADES = 8;
export const NOTE_MAX = 300;

/** Choices per row: the number of levels each one has. */
export const BODY_ROWS = { thirst: 3, headache: 3, tired: 3, weak: 3, lips: 2, sweat: 3, dizzy: 2, cramps: 2 } as const;
export const MIND_ROWS = { stress: 3, sweet: 3, salty: 2, hunger: 3 } as const;
export const MOODS = ['low', 'meh', 'okay', 'good', 'great'] as const;

export type BodyRow = keyof typeof BODY_ROWS;
export type MindRow = keyof typeof MIND_ROWS;
export type SignalAnswers = Partial<Record<BodyRow | MindRow, number>> & { urine?: number; mood?: number; note?: string };

export function answerCount(a: SignalAnswers): number {
  const n = Object.entries(a).filter(([k, v]) => k !== 'note' && v != null).length;
  return n + (a.note?.trim() ? 1 : 0);
}

/** What the water plan should hear. */
export function planSignals(a: SignalAnswers, at: Date): BodySignal[] {
  const out: BodySignal[] = [];
  if (a.urine != null) out.push({ kind: 'urine', level: URINE_TO_PLAN[a.urine] ?? 0, at });
  if (a.thirst != null) out.push({ kind: 'thirst', level: a.thirst, at });
  if (a.headache != null) out.push({ kind: 'headache', level: a.headache ? 1 : 0, at });
  if (a.tired != null || a.weak != null) out.push({ kind: 'tired', level: a.tired || a.weak ? 1 : 0, at });
  if (a.lips != null) out.push({ kind: 'lips', level: a.lips, at });
  if (a.sweat != null) out.push({ kind: 'sweat', level: a.sweat, at });
  return out;
}

/** Words for the saved entry, as i18n keys with the level: e.g. { row: 'thirst', level: 2 }. */
export type SignalWord = { row: BodyRow | MindRow | 'urine' | 'mood'; level: number };

export function signalWords(a: SignalAnswers): SignalWord[] {
  const out: SignalWord[] = [];
  if (a.urine != null) out.push({ row: 'urine', level: a.urine });
  for (const row of [...Object.keys(BODY_ROWS), ...Object.keys(MIND_ROWS)] as (BodyRow | MindRow)[]) {
    const v = a[row];
    if (v != null && v > 0) out.push({ row, level: v });
  }
  if (a.mood != null) out.push({ row: 'mood', level: a.mood });
  return out;
}

export type TipTone = 'water' | 'warn' | 'calm' | 'food' | 'fine';
export type Tip = { code: string; tone: TipTone };

/** Quick tips from simple rules, in Daily Log's order. Always at least one. */
export function signalTips(a: SignalAnswers): Tip[] {
  const g = (k: BodyRow | MindRow) => a[k] ?? 0;
  const t: Tip[] = [];
  const u = a.urine;
  if (u != null && u <= 1) t.push({ code: 'urineClear', tone: 'water' });
  else if (u === 7) t.push({ code: 'urineBrown', tone: 'warn' });
  else if (u != null && u >= 4) t.push({ code: 'urineDark', tone: 'water' });
  else if (g('thirst') === 2 || g('lips')) t.push({ code: 'drinkNow', tone: 'water' });
  if (g('headache')) t.push({ code: g('headache') === 2 ? 'headacheStrong' : 'headache', tone: 'warn' });
  if (g('dizzy')) t.push({ code: 'dizzy', tone: 'warn' });
  if (g('tired') || g('weak')) t.push({ code: 'tired', tone: 'calm' });
  if (g('sweat') === 2) t.push({ code: 'sweat', tone: 'water' });
  if (g('cramps')) t.push({ code: 'cramps', tone: 'water' });
  if (g('sweet')) t.push({ code: 'sweet', tone: 'food' });
  if (g('salty') && g('sweat') < 2) t.push({ code: 'salty', tone: 'water' });
  if (g('hunger') === 2) t.push({ code: 'hunger', tone: 'food' });
  if (g('stress') === 2) t.push({ code: 'stress', tone: 'calm' });
  if (a.mood != null && a.mood <= 1) t.push({ code: 'lowMood', tone: 'calm' });
  if (!t.length) t.push({ code: 'allFine', tone: 'fine' });
  return t;
}
