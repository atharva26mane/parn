import { dayKey } from '../lib/day';
import { buildPlan, URINE_DARK_GOAL_PCT, type PlanExtras, type PlanLog, type PlanSettings } from '../plan';
import type { UrineNudge } from '../logic/urine';

// Pure: turns the water plan into the list of reminders that should exist. No notification, screen or storage code.
export const REMINDER_PREFIX = 'water:';
export const SNOOZE_PREFIX = 'water:snooze:';
/** Snooze length for every kind, as Daily Log Next (ReminderCore.snoozeMin). */
export const SNOOZE_MINUTES = 10;
/** A snooze within this much of the next planned sip is dropped: that one alert is enough (ReminderCore.mergesInto). */
export const MERGE_MINUTES = 5;
/** A snooze this late is dropped instead of ringing (ReminderCore LATE_SNOOZE_MS). */
export const LATE_SNOOZE_MS = 60 * 60 * 1000;

/** The plan's reason, said on the first sip alert of today: a urine colour moved the sip, or the check-in moved the goal. */
export type ReminderNote = { kind: 'urine'; nudge: UrineNudge } | { kind: 'checkin'; pct: number; goalMl: number };

export type Reminder = {
  /** Stable per slot, so scheduling the same slot again replaces it and can never duplicate it. */
  id: string;
  at: Date;
  ml: number;
  dayKey: string;
  /** No reminder for this day may fire after this time (the cut-off before bed). */
  notAfter: Date;
  /** The slot holds a meal: "Meal hour: sips only." */
  meal?: boolean;
  /** Only on today's first alert. */
  note?: ReminderNote;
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

/** True when one of the 'HH:MM' meal times falls inside the slot that starts at `at` (that day, or the night after). */
export function slotHasMeal(at: Date, slotMinutes: number, meals: readonly string[] | undefined): boolean {
  const s = at.getTime();
  const e = s + slotMinutes * 60_000;
  return (meals ?? []).some((m) => {
    const hit = /^(\d{1,2}):(\d{2})$/.exec(m);
    if (!hit) return false;
    return [-1, 0, 1].some((d) => {
      const t = new Date(at.getFullYear(), at.getMonth(), at.getDate() + d, Number(hit[1]), Number(hit[2]), 0, 0).getTime();
      return t >= s && t < e;
    });
  });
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
      const r: Reminder = { id: slotId(key, slot.at), at: slot.at, ml: slot.ml, dayKey: key, notAfter: notAfter ?? slot.at };
      if (slotHasMeal(slot.at, settings.slotMinutes, extras?.meals)) r.meal = true;
      reminders.push(r);
    }
  };
  add(today.slots, today.dayKey, today.cutoffAt);
  // Today's first alert says why the plan changed, as Daily Log Next does (urine first, then the check-in).
  const ciPct = today.goalPct - (today.urine?.dir === 'sooner' ? URINE_DARK_GOAL_PCT : 0);
  if (reminders[0]) {
    if (today.urine) reminders[0].note = { kind: 'urine', nudge: today.urine };
    else if (ciPct) reminders[0].note = { kind: 'checkin', pct: ciPct, goalMl: today.goalMl };
  }

  // Tomorrow: a fresh plan from wake time, so reminders continue if the app is not opened.
  const start = tomorrowStart(today.dayKey);
  const tomorrow = buildPlan({ now: start, settings, logs: [] });
  if (tomorrow.state !== 'invalid') add(tomorrow.slots, dayKey(start), tomorrow.cutoffAt);

  return { reminders, keepSnoozes };
}
