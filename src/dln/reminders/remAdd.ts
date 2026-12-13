// Reminders made from chat / check-in cards. Ports `window.__remAdd` and `rem()` (index.html ~8585-8604).
// Pure: returns the new custom list, an optional to-do to add (one-off reminders become to-dos) and the toast.
import type { CustomReminder } from '../storage/types';
import { getTodayKey, shiftDateKey } from '../time/day';

export interface RemProposal {
  text: string;
  time?: string;
  repeat?: 'daily' | 'weekdays' | 'weekends' | 'today' | 'tomorrow' | string;
  replaces?: string;
  remove?: boolean;
  due?: string;
  once?: boolean;
}

export interface RemAddCtx {
  now: Date;
  /** old `alertsOn()`: native -> daily_log_push_v1 === '1'; web -> Notification permission granted */
  alertsOn: boolean;
  /** id maker; default base-36 time + 2 random letters */
  newId?: () => string;
}

export interface RemAddResult {
  custom: CustomReminder[];
  /** a one-off: call todoAdd(text, 'today', time, due) */
  todo: { text: string; when: 'today'; time: string | undefined; due: string } | null;
  toast: string;
  /** the custom list changed (save settings, redraw, reschedule) */
  changed: boolean;
}

/**
 * OLD-BUG (FEATURES 40, kept on purpose): labels match by substring BOTH ways, so a short label inside a longer one
 * (or an empty label, which is inside everything) can update or delete the wrong reminder.
 */
function sameName(label: string | undefined, key: string): boolean {
  const l = (label || '').toLowerCase();
  return l === key || l.indexOf(key) >= 0 || key.indexOf(l) >= 0;
}

export function remAdd(custom: readonly CustomReminder[] | undefined, p: RemProposal, c: RemAddCtx): RemAddResult {
  const list = (custom || []).map((x) => ({ ...x }));
  if (p.remove) {
    const k0 = (p.replaces || p.text).toLowerCase();
    const n0 = list.length;
    const left = list.filter((x) => !sameName(x.label, k0));
    // the old code saves and reschedules even when nothing matched
    return {
      custom: left,
      todo: null,
      toast: left.length < n0 ? 'Reminder removed' : 'No reminder with that name',
      changed: true,
    };
  }
  const once = p.repeat === 'today' || p.repeat === 'tomorrow' || p.due || p.once;
  if (once) {
    const today = getTodayKey(c.now);
    const due = p.due || (p.repeat === 'tomorrow' ? shiftDateKey(today, 1) : today);
    return {
      custom: list,
      todo: { text: p.text, when: 'today', time: p.time, due },
      toast: c.alertsOn
        ? 'Reminder set for ' + p.time
        : 'Saved. Turn on alerts in Settings > Reminders to get notified',
      changed: false,
    };
  }
  const days = p.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : p.repeat === 'weekends' ? [0, 6] : [];
  const key = (p.replaces || p.text).toLowerCase();
  const ex = list.filter((x) => sameName(x.label, key))[0];
  if (ex) {
    ex.time = p.time as string;
    ex.days = days;
    ex.on = true;
    if (p.replaces) ex.label = p.text;
  } else {
    const id = c.newId ? c.newId() : c.now.getTime().toString(36) + Math.random().toString(36).slice(2, 4);
    list.push({ id, label: p.text, time: p.time as string, days, on: true, src: 'ai' });
  }
  return {
    custom: list,
    todo: null,
    toast: ex
      ? 'Reminder updated'
      : c.alertsOn
        ? 'Reminder added'
        : 'Added. Turn on alerts in Settings > Reminders to get notified',
    changed: true,
  };
}
