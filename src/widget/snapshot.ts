import { dayKey } from '../lib/day';
import type { Plan } from '../plan/engine';
import { slotId } from '../reminders/planner';

/** Widget snapshot. Water plus the titles of up to 3 open to-dos; no check-in answers, no health data, no name. Stored encrypted (expo-secure-store). */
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
  /** Top open to-dos for today: [title (max 40 chars), done 0/1], plus how many more. Optional for older snapshots. */
  o?: [string, number][];
  m?: number;
  /** App language. */
  k: 'en' | 'hi' | 'mr';
  /** Written at, ms since epoch. */
  at: number;
};

export const MAX_SNAPSHOT_BYTES = 1500; // SecureStore values should stay well under 2 KB
export const MAX_LOGS = 3;

const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export type SnapshotLog = { loggedAt: Date; ml: number };

export const MAX_TODOS = 3;
export const TODO_CHARS = 40;
export type SnapshotTodo = { title: string; done: boolean };

export function buildSnapshot(input: { userId: string; plan: Plan; logs: SnapshotLog[]; lang: string; now: Date; todos?: SnapshotTodo[] }): WidgetSnapshot {
  const { userId, plan, logs, lang, now } = input;
  const todos = input.todos ?? [];
  const state: WidgetState = plan.state === 'goalReached' ? 'goalReached' : plan.state === 'beforeWake' ? 'beforeWake' : plan.state === 'active' && plan.nextSip ? 'normal' : plan.state === 'invalid' ? 'invalid' : 'noMore';
  const next = plan.nextSip;
  const recent = [...logs].sort((a, b) => b.loggedAt.getTime() - a.loggedAt.getTime()).slice(0, MAX_LOGS);
  return {
    v: 1,
    u: userId,
    d: plan.dayKey,
    t: plan.consumedMl,
    g: plan.goalMl,
    s: state,
    n: next ? { ml: next.ml, at: clock(next.at), slot: slotId(dayKey(next.at), next.at) } : null,
    w: plan.wakeAt ? clock(plan.wakeAt) : '',
    l: recent.map((l) => [clock(l.loggedAt), l.ml] as [string, number]),
    o: todos.slice(0, MAX_TODOS).map((x) => [x.title.length > TODO_CHARS ? `${x.title.slice(0, TODO_CHARS - 1)}…` : x.title, x.done ? 1 : 0] as [string, number]),
    m: Math.max(0, todos.length - MAX_TODOS),
    k: lang === 'hi' || lang === 'mr' ? lang : 'en',
    at: now.getTime(),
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
