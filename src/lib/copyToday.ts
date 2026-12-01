import type { TFunction } from 'i18next';
import { summaryLine } from '../checkin/summaryText';
import type { CheckIn, FoodLog, Note, SupplementLog, Todo } from '../db/types';

export type TodaySummaryInput = {
  dayKey: string;
  waterMl: number;
  goalMl: number;
  food: FoodLog[];
  supplements: SupplementLog[];
  notes: Note[];
  todos: Todo[];
  checkIn: CheckIn | null;
};

/** Plain text for the clipboard. Only what the person logged today, in their language. */
export function buildTodaySummary(t: TFunction, d: TodaySummaryInput): string {
  const lines: string[] = [`${t('app.name')} - ${d.dayKey}`, t('copy.water', { total: d.waterMl, goal: d.goalMl })];
  if (d.food.length) {
    lines.push(t('copy.food'));
    for (const f of d.food) lines.push(`- ${t(`food.meals.${f.meal}`)}${f.late ? ` (${t('food.late')})` : ''}: ${f.text}`);
  }
  if (d.supplements.length) {
    lines.push(t('copy.supplements'));
    for (const s of d.supplements) lines.push(`- ${s.dose ? `${s.name}, ${s.dose}` : s.name}`);
  }
  if (d.notes.length) {
    lines.push(t('copy.notes'));
    for (const n of d.notes) lines.push(`- ${n.text}`);
  }
  if (d.todos.length) {
    lines.push(t('copy.todos'));
    for (const td of d.todos) lines.push(`- [${td.done ? 'x' : ' '}] ${td.title}`);
  }
  const check = summaryLine(t, d.checkIn);
  if (check && d.checkIn?.status === 'done') lines.push(t('copy.checkin'), `- ${check}`);
  return lines.join('\n');
}
