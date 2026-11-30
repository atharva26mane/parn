import { SLOT_OPTIONS, STOP_HOURS_MAX, STOP_HOURS_MIN, scheduleFor, type PlanSettings } from './engine';

export type ScheduleError = 'sameTimes' | 'cutoffBeforeWake' | 'stopHours' | 'slot' | 'goal';

export const GOAL_MIN_ML = 500;
export const GOAL_MAX_ML = 6000;

/** Blocking checks for Settings. Returns null when the settings can be saved. */
export function validateSchedule(settings: PlanSettings, now: Date = new Date()): ScheduleError | null {
  if (settings.wake === settings.sleep) return 'sameTimes';
  if (!SLOT_OPTIONS.includes(settings.slotMinutes)) return 'slot';
  if (!Number.isInteger(settings.stopHours) || settings.stopHours < STOP_HOURS_MIN || settings.stopHours > STOP_HOURS_MAX) return 'stopHours';
  if (!Number.isInteger(settings.goalMl) || settings.goalMl < GOAL_MIN_ML || settings.goalMl > GOAL_MAX_ML) return 'goal';
  const s = scheduleFor(now, settings);
  if (s.cutoffAt.getTime() < s.wakeAt.getTime()) return 'cutoffBeforeWake';
  return null;
}
