// Shapes of the stored data. Field names and meanings match the old app exactly (DATA.md 1.2, 1.3).
import type { DayKey, HHMM } from '../time/day';

export interface Entry {
  id: string;
  text: string;
  cat: string;
  time: HHMM;
  createdAt: number;
  bottle?: true;
  signal?: true;
  [extra: string]: unknown;
}

/** day key -> entries (not stored sorted). */
export type AllData = Record<DayKey, Entry[]>;

export interface Todo {
  id: string;
  text: string;
  when: 'today' | 'tomorrow' | 'week' | '2weeks' | 'month' | 'daily' | string;
  due: DayKey;
  time: HHMM | '';
  done: boolean;
  created: number;
  doneAt?: number;
  daily?: string;
}

export interface CustomCategory {
  id: string;
  name: string;
  color: string;
  keywords: string[];
}

export interface CustomReminder {
  id: string;
  label: string;
  time: HHMM;
  days: number[];
  on: boolean;
  src?: 'ai';
}

export interface PlanStep {
  id: string;
  text: string;
  due: DayKey | '';
  done: boolean;
  todoId?: string;
}

export interface Plan {
  id: string;
  title: string;
  why: string;
  how: string;
  due: DayKey | '';
  steps: PlanStep[];
  created: number;
  doneAt: number;
}

export interface Wp2Signal {
  kind: string;
  v: number;
  at: number;
}

/**
 * The SETTINGS object (daily_log_settings_v1). It is synced whole to Supabase user_data.settings.
 * Unknown fields must be kept as they are (index signature) so nothing is lost in a round trip.
 */
export interface Settings {
  name?: string;
  waterTarget?: number;
  onboarded?: 'done' | 'skipped' | 'existing';
  profile?: {
    goals?: string[];
    age?: number | string;
    height?: number | string;
    weight?: number | string;
    activity?: string;
    wake?: HHMM;
    bed?: HHMM;
    extra?: string;
  };
  mealTimes?: { breakfast?: HHMM; lunch?: HHMM; dinner?: HHMM };
  catNames?: Record<string, string>;
  catHidden?: string[];
  catCustom?: CustomCategory[];
  waterSizes?: { glass?: number; cup?: number; katori?: number };
  bottle?: { size: number };
  bottleOpen?: { start: number; size: number } | null;
  bottleLast?: { key: DayKey; ids: string[]; ml: number; n: number; at: number } | null;
  quickMl?: number[];
  reminders?: { water?: { on: boolean; mode: string }; custom?: CustomReminder[] };
  todos?: Todo[];
  todoDaily?: { id: string; text: string; time: HHMM | '' }[];
  doneLog?: Record<DayKey, string[]>;
  plans?: Plan[];
  aiNotes?: string[];
  aiTone?: 'calm' | 'coach' | 'short';
  aiLook?: 'dark' | 'light';
  aiStarters?: boolean;
  aiSpeak?: boolean;
  aiAutoWater?: boolean;
  checkinCards?: boolean;
  checkinSlots?: Partial<Record<'wake' | 'breakfast' | 'lunch' | 'dinner' | 'sleep', boolean>>;
  checkins?: Record<DayKey, Record<string, { at: number; [k: string]: unknown }>>;
  waterPlan?: Record<string, unknown>;
  wp2?: { on?: boolean; sig?: Wp2Signal[]; ci?: Record<DayKey, Record<string, unknown>> };
  badges?: {
    first?: { on: DayKey };
    streak7?: { on: DayKey };
    comeback?: { on: DayKey; n: number };
  };
  weather?: { on: boolean };
  [extra: string]: unknown;
}

export interface AuthCache {
  uid: string;
  email: string;
  name: string;
  status: 'pending' | 'approved' | 'blocked' | string;
  ai: boolean;
  admin: boolean;
}

export interface LockState {
  on: boolean;
  salt: string;
  hash: string;
  iter: number;
  bio?: boolean;
  fails?: number;
  lockUntil?: number;
  level?: number;
}
