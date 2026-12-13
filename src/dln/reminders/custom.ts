// Own reminders in Settings > Reminders (no DOM). Ports `nextFire`, `daysText`, the list order of `drawList`, the
// add / save / delete / on-off handlers and `drawRem`'s water plan row text (index.html ~6733-6840).
import type { CustomReminder } from '../storage/types';

export const DN3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
/** Day buttons in the sheet, Monday first, with their letter. */
export const DAY_BUTTONS: readonly (readonly [number, string])[] = [
  [1, 'M'],
  [2, 'T'],
  [3, 'W'],
  [4, 'T'],
  [5, 'F'],
  [6, 'S'],
  [0, 'S'],
];
export const LABEL_MAX = 40;

/** "in 25 min", "in 2h 5m", "today", "tomorrow", "Wed", or "" (nothing in the next 8 days). */
export function nextFire(x: Pick<CustomReminder, 'time' | 'days'>, now: Date = new Date()): string {
  const p = String(x.time || '0:0').split(':');
  const h = +p[0] || 0;
  const mi = +p[1] || 0;
  for (let k = 0; k < 8; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, h, mi, 0);
    if (d <= now) continue;
    if (x.days && x.days.length && x.days.indexOf(d.getDay()) < 0) continue;
    const mins = Math.round((d.getTime() - now.getTime()) / 60000);
    if (mins < 60) return 'in ' + mins + ' min';
    if (mins < 720) return 'in ' + Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '');
    return k === 0 ? 'today' : k === 1 ? 'tomorrow' : DN3[d.getDay()];
  }
  return '';
}

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed". */
export function daysText(x: Pick<CustomReminder, 'days'>): string {
  const d = x.days;
  if (!d || !d.length) return 'Every day';
  if (d.length === 5 && [1, 2, 3, 4, 5].every((v) => d.indexOf(v) >= 0)) return 'Weekdays';
  if (d.length === 2 && d.indexOf(0) >= 0 && d.indexOf(6) >= 0) return 'Weekends';
  return d.map((v) => DN3[v]).join(', ');
}

/** The small line of a row: "Weekdays · next in 2h" or "Every day · off". */
export function rowSub(x: CustomReminder, now: Date = new Date()): string {
  const on = x.on !== false;
  const nx = on ? nextFire(x, now) : '';
  return daysText(x) + (nx ? ' · next ' + nx : ' · off');
}

/** Rows are listed by time ("HH:MM" text order). */
export function sortedReminders(list: readonly CustomReminder[]): CustomReminder[] {
  return list.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/** Picked day buttons -> days array (ascending, as the old Object.keys order). */
export function pickedDays(picked: Record<string | number, boolean>): number[] {
  return Object.keys(picked)
    .filter((k) => picked[k])
    .map(Number)
    .sort((a, b) => a - b);
}

export type RemEdit =
  { ok: false; toast: 'Add a name and a time' } | { ok: true; list: CustomReminder[]; toast: string };

/** "Add" button. New id = base-36 time. */
export function addReminder(
  list: readonly CustomReminder[],
  label: string,
  time: string,
  days: number[],
  nowMs: number = Date.now(),
): RemEdit {
  label = label.trim();
  if (!label || !time) return { ok: false, toast: 'Add a name and a time' };
  return {
    ok: true,
    list: list.concat([{ id: nowMs.toString(36), label, time, days, on: true }]),
    toast: 'Reminder added',
  };
}

/** "Save" in the edit row: also turns it back on. */
export function saveReminder(
  list: readonly CustomReminder[],
  id: string,
  label: string,
  time: string,
  days: number[],
): RemEdit {
  label = label.trim();
  if (!label || !time) return { ok: false, toast: 'Add a name and a time' };
  return {
    ok: true,
    list: list.map((x) => (x.id === id ? { ...x, label, time, days, on: true } : x)),
    toast: 'Reminder saved',
  };
}

/** Second tap on Delete (the first only arms it for 3 s). */
export function deleteReminder(
  list: readonly CustomReminder[],
  id: string,
): { list: CustomReminder[]; toast: 'Reminder deleted' } {
  return { list: list.filter((x) => x.id !== id), toast: 'Reminder deleted' };
}

export const DELETE_ARM_MS = 3000;

export function setReminderOn(list: readonly CustomReminder[], id: string, on: boolean): CustomReminder[] {
  return list.map((x) => (x.id === id ? { ...x, on } : x));
}

/** Water plan v1 row value in the reminders sheet. */
export function wpRowText(wpOn: boolean, waterPlan: { remind?: string; gap?: number } | undefined): string {
  const w = waterPlan || {};
  return wpOn
    ? w.remind === 'off'
      ? 'On, no reminders'
      : 'Every ' + (w.gap || 20) + ' min' + (w.remind === 'hourly' ? ', reminds hourly' : '')
    : 'Set up';
}

export const EMPTY_LIST = 'None yet. Add one below, or tell the AI "remind me to...".';
