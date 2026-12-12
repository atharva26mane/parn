import type { TFunction } from 'i18next';
import type { ActivityLog, CheckIn, FoodLog, Todo, WaterLog } from '../db/types';
import { summaryLine } from '../checkin/summaryText';
import { formatTime } from './water';

export type DayData = { dayLabel: string; goalMl: number; water: WaterLog[]; food: FoodLog[]; activity: ActivityLog[]; todos: Todo[]; checkIn: CheckIn | null };

/** Plain text summary of one day, for the share sheet. Body signals are left out on purpose (health data). */
export function daySummaryText(t: TFunction, d: DayData): string {
  const lines: string[] = [t('share.header', { day: d.dayLabel })];
  const total = d.water.reduce((s, w) => s + w.amount_ml, 0);
  lines.push(t('share.water', { total, goal: d.goalMl }));
  if (d.water.length) lines.push(t('share.waterLogs', { list: [...d.water].sort((a, b) => a.logged_at.localeCompare(b.logged_at)).map((w) => `${formatTime(new Date(w.logged_at))} ${w.amount_ml} ml`).join(', ') }));
  if (d.food.length) {
    lines.push('', t('share.meals'));
    for (const f of d.food) lines.push(`- ${t(`food.${f.meal}`)}${f.late ? ` (${t('food.late')})` : ''}: ${f.text}`);
  }
  if (d.activity.length) {
    lines.push('', t('share.activity'));
    for (const a of d.activity) lines.push(`- ${t(`activity.${a.kind}`)}, ${t('activity.min', { n: a.minutes })}`);
  }
  if (d.todos.length) {
    lines.push('', t('share.todos'));
    for (const td of d.todos) lines.push(`- [${td.done === 1 ? 'x' : ' '}] ${td.title}`);
  }
  const check = summaryLine(t, d.checkIn);
  if (check) lines.push('', t('share.checkin', { line: check }));
  return lines.join('\n');
}
