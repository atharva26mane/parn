import { dayKey } from '../lib/day';
import { buildPlan, type PlanExtras, type PlanLog, type PlanSettings } from '../plan';

// Pure: turns the water plan into the list of reminders that should exist. No notification, screen or storage code.
export const REMINDER_PREFIX = 'water:';
export const SNOOZE_PREFIX = 'water:snooze:';
export const SNOOZE_MINUTES = 15;

export type Reminder = {
  /** Stable per slot, so scheduling the same slot again replaces it and can never duplicate it. */
  id: string;
  at: Date;
  ml: number;
  dayKey: string;
  /** No reminder for this day may fire after this time (the cut-off before bed). */
  notAfter: Date;
};

export type PlanReminderInputs = {
  now: Date;
  settings: PlanSettings;
  /** Logs from at least one hour before today starts. */
  logs: PlanLog[];
  /** Today's check-in and other extras, so reminders follow the same plan Home shows. */
  extras?: PlanExtras;
  enabled: boolean;
  /** While a bottle is open its steps remind instead: no regular sip reminder up to this time. */
  quietUntil?: Date | null;
};

export type ReminderPlan = {
  reminders: Reminder[];
  /** True when snoozed reminders may stay: reminders are on and today's goal is not met. */
  keepSnoozes: boolean;
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function slotId(key: string, at: Date): string {
  return `${REMINDER_PREFIX}${key}:${pad(at.getHours())}${pad(at.getMinutes())}`;
}

export function snoozeId(slot: string): string {
  return `${SNOOZE_PREFIX}${slot}`;
}

/** 04:00 local on the day after `key`: the first instant of tomorrow under the 4 AM rule. */
function tomorrowStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d + 1, 4, 0, 0, 0);
}

export function planReminders({ now, settings, logs, extras, enabled, quietUntil }: PlanReminderInputs): ReminderPlan {
  if (!enabled) return { reminders: [], keepSnoozes: false };
  const today = buildPlan({ now, settings, logs, extras });
  if (today.state === 'invalid') return { reminders: [], keepSnoozes: false };
  const keepSnoozes = today.state !== 'goalReached' && today.state !== 'nothingPlanned';

  const reminders: Reminder[] = [];
  const add = (slots: { at: Date; ml: number }[], key: string, notAfter: Date | null) => {
    for (const slot of slots) {
      if (slot.ml <= 0 || slot.at.getTime() <= now.getTime()) continue;
      if (notAfter && slot.at.getTime() > notAfter.getTime()) continue;
      if (quietUntil && slot.at.getTime() <= quietUntil.getTime()) continue;
      reminders.push({ id: slotId(key, slot.at), at: slot.at, ml: slot.ml, dayKey: key, notAfter: notAfter ?? slot.at });
    }
  };
  add(today.slots, today.dayKey, today.cutoffAt);

  // Tomorrow: a fresh plan from wake time, so reminders continue if the app is not opened.
  const start = tomorrowStart(today.dayKey);
  const tomorrow = buildPlan({ now: start, settings, logs: [] });
  if (tomorrow.state !== 'invalid') add(tomorrow.slots, dayKey(start), tomorrow.cutoffAt);

  return { reminders, keepSnoozes };
}
