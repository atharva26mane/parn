/** Minimal async DB interface so queries run on expo-sqlite (app) and node:sqlite (tests). */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  first<T>(sql: string, params?: unknown[]): Promise<T | null>;
  /** All-or-nothing. Calls are serialised so writes never interleave. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

export const DRINK_TYPES = [
  'water',
  'chai',
  'coffee',
  'juice',
  'milk',
  'coconut_water',
  'buttermilk',
  'soft_drink',
] as const;
export type DrinkType = (typeof DRINK_TYPES)[number];

export type WaterLog = {
  id: string;
  user_id: string;
  drink_type: DrinkType;
  amount_ml: number;
  logged_at: string; // UTC ISO
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Profile = {
  user_id: string;
  name: string | null;
  age: number | null;
  language: 'en' | 'hi' | 'mr';
  wake_time: string | null;
  sleep_time: string | null;
  daily_goal_ml: number;
  preferred_unit: 'ml' | 'glass' | 'cup' | 'katori';
  created_at: string;
  updated_at: string;
};

export type Breakfast = 'yes' | 'not_yet' | 'skipping';
export type CheckInStatus = 'in_progress' | 'done' | 'skipped';

/** One row per user per day. day_key follows the 4 AM day rule. */
export type CheckIn = {
  user_id: string;
  day_key: string;
  sleep_quality: number | null; // 0-10
  night_wakeups: number | null; // 0-4, 4 means "4 or more"
  breakfast: Breakfast | null;
  energy: number | null; // 0-10
  status: CheckInStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type TodoDue = 'today' | 'tomorrow' | 'week';
export type PresetKind = 'food' | 'supplement';

/** Columns every new daily-log row has. Booleans are stored as 0/1 locally and sent as true/false. */
type DailyBase = { id: string; user_id: string; day_key: string; created_at: string; updated_at: string; deleted_at: string | null };
export type FoodLog = DailyBase & { meal: Meal; late: number; text: string; logged_at: string };
export type SupplementLog = DailyBase & { name: string; dose: string | null; logged_at: string };
export type Note = DailyBase & { text: string; logged_at: string };
export type Todo = DailyBase & { title: string; due: TodoDue; due_day_key: string; done: number; done_at: string | null };
export type Preset = DailyBase & { kind: PresetKind; meal: Meal | null; text: string; dose: string | null; use_count: number; last_used_at: string };

export type DailyTable = 'food_logs' | 'supplement_logs' | 'notes' | 'todos' | 'presets';
export type SyncTable = 'water_logs' | 'profiles' | 'check_ins' | DailyTable;
export type SyncOperation = 'insert' | 'update' | 'delete' | 'restore';

export type QueueItem = {
  id: number;
  user_id: string;
  operation: SyncOperation;
  table_name: SyncTable;
  row_id: string;
  payload: string;
  attempts: number;
  created_at: string;
};
