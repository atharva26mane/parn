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
  /** Usual meal times ('HH:MM') for meal-linked reminders; null means the app default. */
  breakfast_time?: string | null;
  lunch_time?: string | null;
  dinner_time?: string | null;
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

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type TodoDue = 'today' | 'tomorrow' | 'week' | '2weeks' | 'month';
export type PresetKind = 'food' | 'supplement';
type Stamped = { id: string; user_id: string; created_at: string; updated_at: string; deleted_at: string | null };
export type FoodLog = Stamped & { day_key: string; meal: Meal; late: number; text: string; fullness: number | null; logged_at: string };
/** med_id and dose_time are set when the log is a ticked medicine dose (server migration 0015). */
export type SupplementLog = Stamped & { day_key: string; name: string; dose: string | null; logged_at: string; med_id?: string | null; dose_time?: string | null };
/** A medicine as the phone keeps it: times '09:00,21:00', days '1,3,5' (null = every day), enabled 0/1. */
export type MedicineRow = Stamped & { name: string; dose: string | null; times: string; days: string | null; stock: number | null; low: number | null; enabled: number };
/** A habit: days '1,3,5' (null = every day), start_day 'YYYY-MM-DD'. */
export type HabitRow = Stamped & { name: string; icon: string; days: string | null; start_day: string };
/** One tick of a habit on one day. Its id comes from the habit and the day, so a day has one row at most. */
export type HabitTick = Stamped & { habit_id: string; day_key: string };
export type Note = Stamped & { day_key: string; text: string; logged_at: string };
/** A free-text line with a category (Daily Log Next's entry). time is HH:MM on day_key. */
export type Entry = Stamped & { day_key: string; cat: string; text: string; time: string };
export type Todo = Stamped & { day_key: string; title: string; due: TodoDue; due_day_key: string; done: number; done_at: string | null; time?: string | null; daily_id?: string | null };
export type Preset = Stamped & { kind: PresetKind; meal: Meal | null; text: string; dose: string | null; use_count: number; last_used_at: string };

export type ActivityKind = 'walk' | 'run' | 'gym' | 'other';
export type ActivityLog = Stamped & { day_key: string; kind: ActivityKind; minutes: number; logged_at: string };

/** Daily Log's body signals. The last five feed the water plan and come from "How I feel". */
export type BodySignalName = 'energy' | 'headache' | 'stomach' | 'thirst' | 'lips' | 'urine' | 'sweat' | 'tired';
export type BodySignal = Stamped & { day_key: string; signal: BodySignalName; level: number; logged_at: string };

export type ReminderRepeat = 'once' | 'daily';
/** A reminder tied to a meal has all three meal fields; a plain one has none. `time` is the usual-day time either way.
 * alert_style: 'call' or 'normal'; null follows Settings → Alerts → Reminders.
 * days: week days it rings on ('1,3,5', 0 = Sunday); null means every day. is_on: 0 when switched off (1, or missing, is on). */
export type CustomReminder = Stamped & {
  title: string;
  time: string;
  repeat: ReminderRepeat;
  once_day_key: string | null;
  meal?: 'breakfast' | 'lunch' | 'dinner' | null;
  meal_side?: 'before' | 'after' | null;
  meal_gap_min?: number | null;
  alert_style?: 'call' | 'normal' | null;
  days?: string | null;
  is_on?: number | boolean | null;
};

export type SyncTable = 'water_logs' | 'profiles' | 'check_ins' | 'reminders' | 'body_signals' | 'activity_logs' | 'food_logs' | 'supplement_logs' | 'notes' | 'todos' | 'presets' | 'sleep_logs' | 'feel_logs' | 'entries' | 'medicines' | 'habits' | 'habit_ticks' | 'ai_memory' | 'fav_meals' | 'plans';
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
