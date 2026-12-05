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
export type NightWater = 'none' | 'sips' | 'glass' | 'more';
export type CheckInStatus = 'in_progress' | 'done' | 'skipped';

/** One row per user per day. day_key follows the 4 AM day rule. */
export type CheckIn = {
  user_id: string;
  day_key: string;
  sleep_quality: number | null; // 0-10
  night_wakeups: number | null; // 0-4, 4 means "4 or more"
  breakfast: Breakfast | null;
  energy: number | null; // 0-10
  night_water: NightWater | null;
  status: CheckInStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type SyncTable = 'water_logs' | 'profiles' | 'check_ins';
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
