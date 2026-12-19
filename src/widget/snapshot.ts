import { dayKey } from '../lib/day';
import type { Plan } from '../plan/engine';
import { slotId } from '../reminders/planner';
import { THEME_NAMES, type ThemeName } from '../theme/palettes';

/** Widget snapshot. Water only: no check-in answers, no health data, no name. Stored encrypted (expo-secure-store). */
export type WidgetState = 'normal' | 'goalReached' | 'beforeWake' | 'noMore' | 'invalid';
export type WidgetSnapshot = {
  v: 1;
  /** Opaque account id. Needed so "Log next sip" can log without the app, the same way the notification Done button does. */
  u: string;
  /** Plan day ('YYYY-MM-DD', 4 AM day change). */
  d: string;
  /** Today's total and goal, in ml. */
  t: number;
  g: number;
  s: WidgetState;
  /** Next planned sip: ml, 'HH:MM', and its reminder slot id (so a notification Done and the widget never double-log one sip). */
  n: { ml: number; at: string; slot: string } | null;
  /** First sip of the day, 'HH:MM'. */
  w: string;
  /** Last three of today's logs, newest first: [ 'HH:MM', ml ]. */
  l: [string, number][];
  /** App language. */
  k: 'en' | 'hi' | 'mr';
  /** Written at, ms since epoch. */
  at: number;
  /** The app's colour theme, so the widget matches it. Missing in older snapshots: forest. */
  th?: ThemeName;
  /** Quick water widget: the person's glass, cup and katori, in ml. */
  q?: [number, number, number];
  /** Today widget: today's to-dos [done, total]. Counts only, no titles. */
  td?: [number, number];
  /** Today widget: hours slept last night (one decimal), or null when not logged. */
  sl?: number | null;
};

export const MAX_SNAPSHOT_BYTES = 1500; // SecureStore values should stay well under 2 KB
export const MAX_LOGS = 3;

const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export type SnapshotLog = { loggedAt: Date; ml: number };

/** The open bottle's next step, which the widget shows instead of the plan's next sip. */
export type SnapshotBottle = { at: Date; ml: number; start: number; step: number };

/** The widget slot for a bottle step: the day stays second, like a water slot, so stale links are still caught. */
export function bottleSlot(now: Date, b: SnapshotBottle): string {
  return `bottle:${dayKey(now)}:${b.start}.${b.step}`;
}

export function buildSnapshot(input: { userId: string; plan: Plan; logs: SnapshotLog[]; lang: string; now: Date; theme?: string | null; bottle?: SnapshotBottle | null; units?: { glass: number; cup: number; katori: number } | null; todos?: { done: number; total: number } | null; sleepHours?: number | null }): WidgetSnapshot {
  const { userId, plan, logs, lang, now, theme, bottle, units, todos, sleepHours } = input;
  const planState: WidgetState = plan.state === 'goalReached' ? 'goalReached' : plan.state === 'beforeWake' ? 'beforeWake' : plan.state === 'active' && plan.nextSip ? 'normal' : plan.state === 'invalid' ? 'invalid' : 'noMore';
  const state: WidgetState = bottle ? 'normal' : planState;
  const next = plan.nextSip;
  const recent = [...logs].sort((a, b) => b.loggedAt.getTime() - a.loggedAt.getTime()).slice(0, MAX_LOGS);
  return {
    v: 1,
    u: userId,
    d: plan.dayKey,
    t: plan.consumedMl,
    g: plan.goalMl,
    s: state,
    n: bottle
      ? { ml: bottle.ml, at: clock(bottle.at), slot: bottleSlot(now, bottle) }
      : next ? { ml: next.ml, at: clock(next.at), slot: slotId(dayKey(next.at), next.at) } : null,
    w: plan.wakeAt ? clock(plan.wakeAt) : '',
    l: recent.map((l) => [clock(l.loggedAt), l.ml] as [string, number]),
    k: lang === 'hi' || lang === 'mr' ? lang : 'en',
    at: now.getTime(),
    th: (THEME_NAMES as readonly string[]).includes(theme ?? '') ? (theme as ThemeName) : 'forest',
    ...(units ? { q: [units.glass, units.cup, units.katori] as [number, number, number] } : {}),
    ...(todos ? { td: [todos.done, todos.total] as [number, number] } : {}),
    ...(sleepHours !== undefined ? { sl: sleepHours == null ? null : Math.round(sleepHours * 10) / 10 } : {}),
  };
}

export function encodeSnapshot(s: WidgetSnapshot): string {
  return JSON.stringify(s);
}

export function decodeSnapshot(raw: string | null): WidgetSnapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<WidgetSnapshot>;
    if (s.v !== 1 || typeof s.u !== 'string' || typeof s.d !== 'string' || typeof s.t !== 'number' || typeof s.g !== 'number' || typeof s.at !== 'number' || !Array.isArray(s.l)) return null;
    return s as WidgetSnapshot;
  } catch {
    return null;
  }
}
