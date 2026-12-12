// Changes the AI (or the local command reader) may propose. Each is checked twice: when its card
// is made and again when the user taps Apply. Nothing changes without that tap.
// Ported from Daily Log (AI_ACTIONS, ACTION_ALIAS, normalizeAction). The planning here is pure:
// it reads a snapshot of the app state and returns the change or a reason code; the app applies it.
import { DEFAULT_MEALS, type MealTimes } from '../checkinSlots';
import { clock, isHHMM } from '../time';
import { parseWaterAmount, extractWaterMl, type WaterUnits } from '../waterParse';
import { toMinutes } from '../dates';
import type { DueBucket } from '../todoDue';

export const SIGNAL_LEVELS = { urine: 4, thirst: 3, lips: 2, headache: 2, tired: 2, sweat: 3 } as const;
export type SignalKind = keyof typeof SIGNAL_LEVELS;

export const WHEN_OK: DueBucket[] = ['today', 'tomorrow', 'week', '2weeks', 'month'];
export const REPEAT_DAYS = { daily: [] as number[], weekdays: [1, 2, 3, 4, 5], weekends: [0, 6] };
export type RepeatName = keyof typeof REPEAT_DAYS;

/** Settings the AI may change, with their allowed values. Anything else is refused. */
export const UI_SETTINGS = {
  mode: ['system', 'light', 'dark'],
  text_size: ['normal', 'large', 'xlarge'],
  vibration: ['on', 'off'],
  water_sound: ['on', 'off'],
} as const;
export type UiSettingKey = keyof typeof UI_SETTINGS;

export type LogRef = { id: string; day: string; editable: boolean };
export type StateSnapshot = {
  categories: { id: string; name: string; hidden?: boolean; custom?: boolean }[];
  logs: (LogRef & { text: string; cat: string; time: string })[];
  todos: { id: string; text: string; when: string; time: string }[];
  reminders: { id: string; label: string; time: string; days: number[]; on: boolean }[];
  times: { wake: string; bed: string } & MealTimes;
  waterGoalMl: number;
  waterPlanOn: boolean;
  units: WaterUnits;
  bottleOpen: boolean;
  name: string;
  ui: Record<UiSettingKey, string>;
  customCategoryCount: number;
};

export type ActionName =
  | 'log_edit'
  | 'log_delete'
  | 'todo_edit'
  | 'todo_delete'
  | 'reminder_edit'
  | 'reminder_delete'
  | 'set_times'
  | 'set_water_goal'
  | 'water_plan'
  | 'signal_save'
  | 'setting_set'
  | 'category_rename'
  | 'category_hide'
  | 'category_add';

export const ACTION_NAMES: ActionName[] = [
  'log_edit', 'log_delete', 'todo_edit', 'todo_delete', 'reminder_edit', 'reminder_delete', 'set_times',
  'set_water_goal', 'water_plan', 'signal_save', 'setting_set', 'category_rename', 'category_hide', 'category_add',
];

/** Reason codes. The UI words them via i18n "ai.refuse.<code>" with params. */
export type Refusal = { err: string; params?: Record<string, string | number> };
/** A planned change: what it is, the values before and after, and any times it sets (checked against the AI's sentence). */
export type Planned = { action: ActionName; args: Record<string, unknown>; before: Record<string, unknown>; after: Record<string, unknown>; times: string[] };
export type PlanResult = Refusal | Planned;

const ALIAS: Record<string, [ActionName, string]> = {
  set_wake_time: ['set_times', 'wake'], change_wake_time: ['set_times', 'wake'], update_wake_time: ['set_times', 'wake'], set_wake: ['set_times', 'wake'], wake_time: ['set_times', 'wake'], set_wake_up_time: ['set_times', 'wake'],
  set_sleep_time: ['set_times', 'bed'], change_sleep_time: ['set_times', 'bed'], update_sleep_time: ['set_times', 'bed'], set_bed_time: ['set_times', 'bed'], set_bedtime: ['set_times', 'bed'], change_bedtime: ['set_times', 'bed'],
  set_breakfast_time: ['set_times', 'breakfast'], set_lunch_time: ['set_times', 'lunch'], set_dinner_time: ['set_times', 'dinner'],
  set_meal_times: ['set_times', ''], set_meal_time: ['set_times', ''], change_times: ['set_times', ''], update_times: ['set_times', ''], set_time: ['set_times', ''], change_time: ['set_times', ''],
  set_water_target: ['set_water_goal', 'ml'], change_water_goal: ['set_water_goal', 'ml'], update_water_goal: ['set_water_goal', 'ml'], set_goal: ['set_water_goal', 'ml'],
  toggle_water_plan: ['water_plan', 'on'], set_water_plan: ['water_plan', 'on'], set_dynamic_water_plan: ['water_plan', 'on'],
  edit_log: ['log_edit', ''], update_log: ['log_edit', ''], edit_entry: ['log_edit', ''], delete_log: ['log_delete', ''], remove_log: ['log_delete', ''], delete_entry: ['log_delete', ''], remove_entry: ['log_delete', ''],
  edit_todo: ['todo_edit', ''], update_todo: ['todo_edit', ''], delete_todo: ['todo_delete', ''], remove_todo: ['todo_delete', ''],
  edit_reminder: ['reminder_edit', ''], update_reminder: ['reminder_edit', ''], delete_reminder: ['reminder_delete', ''], remove_reminder: ['reminder_delete', ''],
  update_setting: ['setting_set', ''], change_setting: ['setting_set', ''], set_setting: ['setting_set', ''],
};

export const TIME_FIELDS: Record<string, 'wake' | 'bed' | 'breakfast' | 'lunch' | 'dinner'> = {
  wake: 'wake', wake_time: 'wake', waketime: 'wake', wake_up: 'wake', wakeup: 'wake', wake_up_time: 'wake',
  sleep: 'bed', sleep_time: 'bed', sleeptime: 'bed', bed: 'bed', bedtime: 'bed', bed_time: 'bed', go_to_sleep: 'bed',
  breakfast: 'breakfast', breakfast_time: 'breakfast', lunch: 'lunch', lunch_time: 'lunch', dinner: 'dinner', dinner_time: 'dinner',
};

const first = (...v: unknown[]) => v.find((x) => x !== undefined && x !== null && x !== '');
const ON_RE = /^(on|true|yes|enable|enabled|show)$/i;
const OFF_RE = /^(off|false|no|disable|disabled|hide)$/i;
const toBool = (v: unknown): boolean | unknown => (v === true || ON_RE.test(String(v)) ? true : v === false || OFF_RE.test(String(v)) ? false : v);

/** Tidy the AI's names and arguments. Never widens what is allowed. */
export function normalizeAction(a: unknown): { name: string; args: Record<string, unknown> } {
  const raw = a && typeof a === 'object' ? (a as { name?: unknown; args?: unknown }) : {};
  let name = String(raw.name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  let args: Record<string, unknown> = { ...(raw.args && typeof raw.args === 'object' && !Array.isArray(raw.args) ? (raw.args as object) : {}) };
  const al = ALIAS[name];
  if (al) {
    name = al[0];
    if (al[1] && args[al[1]] === undefined) args[al[1]] = first(args.value, args.time, args.to, args.new_value, args.state);
  }
  if (name === 'setting_set') {
    const key = String(args.key == null ? first(args.name, args.setting) || '' : args.key).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const val = first(args.value, args.val, args.to, args.time);
    if (TIME_FIELDS[key]) {
      name = 'set_times';
      args = { [TIME_FIELDS[key]]: val };
    } else if (key === 'water_goal' || key === 'daily_water_goal') {
      name = 'set_water_goal';
      args = { ml: val };
    } else if (key === 'water_plan' || key === 'dynamic_water_plan') {
      name = 'water_plan';
      args = { on: val };
    } else {
      args.key = key;
      args.value = val;
    }
  }
  if (name === 'set_times')
    for (const k of Object.keys(args)) {
      const f = TIME_FIELDS[k];
      if (f && f !== k && args[f] === undefined) args[f] = args[k];
    }
  if (name === 'set_water_goal' && args.ml === undefined) args.ml = first(args.goal, args.value, args.amount, args.target);
  if (name === 'water_plan') args.on = toBool(first(args.on, args.enabled, args.value, args.state));
  if (name === 'signal_save') {
    if (args.kind === undefined) args.kind = first(args.signal, args.name);
    if (args.level === undefined) args.level = first(args.value, args.state);
  }
  return { name, args };
}

const has = (v: unknown) => v != null && String(v).trim() !== '';
const NF: Refusal = { err: 'notFound' };

function planOne(name: ActionName, a: Record<string, unknown>, s: StateSnapshot): PlanResult {
  const visibleIds = s.categories.filter((c) => !c.hidden).map((c) => c.id);
  const done = (before: Record<string, unknown>, after: Record<string, unknown>, times: string[] = []): PlanResult => {
    const changed = Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    if (!changed.length) return { err: 'alreadySo' };
    const b: Record<string, unknown> = {};
    const n: Record<string, unknown> = {};
    for (const k of changed) {
      b[k] = before[k];
      n[k] = after[k];
    }
    return { action: name, args: a, before: b, after: n, times };
  };

  switch (name) {
    case 'log_edit': {
      const e = s.logs.find((x) => x.id === a.id);
      if (!e || !e.editable) return NF;
      if (!has(a.text) && !has(a.category) && !has(a.time)) return { err: 'nothingToChange' };
      if (has(a.category) && !visibleIds.includes(String(a.category))) return { err: 'category' };
      const time = has(a.time) ? clock(a.time) : e.time;
      if (!time) return { err: 'time' };
      let text = has(a.text) ? String(a.text).trim() : e.text;
      const cat = has(a.category) ? String(a.category) : e.cat;
      if (text.length > 200) return { err: 'tooLong', params: { max: 200 } };
      if (cat === 'water') {
        const w = parseWaterAmount(text, s.units);
        if (!w.ok) return { err: 'water', params: { why: w.why || 'none' } };
        if (extractWaterMl(text) !== w.ml) text = `water ${w.ml}ml`;
      }
      return done({ text: e.text, cat: e.cat, time: e.time }, { text, cat, time }, has(a.time) ? [time] : []);
    }
    case 'log_delete': {
      const e = s.logs.find((x) => x.id === a.id);
      if (!e || !e.editable) return NF;
      return { action: name, args: a, before: { text: e.text, cat: e.cat, time: e.time }, after: {}, times: [] };
    }
    case 'todo_edit': {
      const t = s.todos.find((x) => x.id === a.id);
      if (!t) return NF;
      if (!has(a.text) && !has(a.when) && !has(a.time)) return { err: 'nothingToChange' };
      if (has(a.when) && !WHEN_OK.includes(a.when as DueBucket)) return { err: 'when' };
      const clear = has(a.time) && /^(none|no|clear|remove)$/i.test(String(a.time).trim());
      const time = has(a.time) ? (clear ? '' : clock(a.time)) : t.time;
      if (time === null) return { err: 'time' };
      const text = has(a.text) ? String(a.text).trim().slice(0, 140) : t.text;
      const when = has(a.when) ? String(a.when) : t.when;
      return done({ text: t.text, when: t.when, time: t.time }, { text, when, time }, time && has(a.time) ? [time] : []);
    }
    case 'todo_delete': {
      const t = s.todos.find((x) => x.id === a.id);
      if (!t) return NF;
      return { action: name, args: a, before: { text: t.text }, after: {}, times: [] };
    }
    case 'reminder_edit': {
      const r = s.reminders.find((x) => x.id === a.id);
      if (!r) return NF;
      const hasOn = typeof a.on === 'boolean';
      if (!has(a.label) && !has(a.time) && !has(a.repeat) && !hasOn) return { err: 'nothingToChange' };
      const time = has(a.time) ? clock(a.time) : r.time;
      if (!time) return { err: 'time' };
      if (has(a.repeat) && !(String(a.repeat) in REPEAT_DAYS)) return { err: 'repeat' };
      const label = has(a.label) ? String(a.label).trim().slice(0, 40) : r.label;
      const days = has(a.repeat) ? REPEAT_DAYS[a.repeat as RepeatName] : r.days;
      const on = hasOn ? (a.on as boolean) : r.on;
      return done({ label: r.label, time: r.time, days: r.days, on: r.on }, { label, time, days, on }, has(a.time) ? [time] : []);
    }
    case 'reminder_delete': {
      const r = s.reminders.find((x) => x.id === a.id);
      if (!r) return NF;
      return { action: name, args: a, before: { label: r.label, time: r.time }, after: {}, times: [] };
    }
    case 'set_times': {
      const keys = ['wake', 'bed', 'breakfast', 'lunch', 'dinner'] as const;
      const given = keys.filter((k) => has(a[k]));
      if (!given.length) return { err: 'whichTime' };
      const cur = { ...DEFAULT_MEALS, ...s.times };
      const next: Record<string, string> = { ...cur };
      for (const k of given) {
        const v = clock(a[k], k);
        if (!v) return { err: 'timeOf', params: { field: k } };
        next[k] = v;
      }
      if (!isHHMM(next.wake) || !isHHMM(next.bed)) return { err: 'needWakeAndBed' };
      if (next.wake === next.bed) return { err: 'wakeIsBed' };
      const wk = toMinutes(next.wake);
      const ms = (['breakfast', 'lunch', 'dinner'] as const).map((k) => {
        const t = toMinutes(next[k]);
        return t < wk ? t + 1440 : t;
      });
      if (!(ms[0] < ms[1] && ms[1] < ms[2])) return { err: 'mealOrder' };
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      for (const k of given) {
        before[k] = cur[k];
        after[k] = next[k];
      }
      return done(before, after, given.map((k) => next[k]));
    }
    case 'set_water_goal': {
      const v = Number(a.ml);
      if (!Number.isFinite(v) || Math.round(v) !== v) return { err: 'goalNumber' };
      if (v > 6000) return { err: 'goalHigh', params: { ml: v } };
      if (v < 500) return { err: 'goalLow', params: { ml: v } };
      return done({ goalMl: s.waterGoalMl }, { goalMl: v });
    }
    case 'water_plan': {
      const on = toBool(a.on);
      if (typeof on !== 'boolean') return { err: 'onOrOff' };
      if (on && !(isHHMM(s.times.wake) && isHHMM(s.times.bed) && s.times.wake !== s.times.bed)) return { err: 'needWakeAndBed' };
      return done({ on: s.waterPlanOn }, { on });
    }
    case 'signal_save': {
      const kind = String(a.kind) as SignalKind;
      if (!(kind in SIGNAL_LEVELS)) return { err: 'signalKind' };
      const lv = Number(a.level);
      if (!Number.isInteger(lv) || lv < 0 || lv >= SIGNAL_LEVELS[kind]) return { err: 'signalLevel', params: { kind } };
      return { action: name, args: { kind, level: lv }, before: {}, after: { kind, level: lv }, times: [] };
    }
    case 'setting_set': {
      const k = String(a.key || '').trim();
      if (k in UI_SETTINGS) {
        const key = k as UiSettingKey;
        let v = String(a.value ?? '').toLowerCase().replace(/[\s_-]+/g, '');
        if (key === 'text_size') v = v === 'extralarge' ? 'xlarge' : v === 'big' ? 'large' : v === 'default' ? 'normal' : v;
        else if (key !== 'mode') v = ON_RE.test(v) ? 'on' : OFF_RE.test(v) ? 'off' : v;
        if (!(UI_SETTINGS[key] as readonly string[]).includes(v)) return { err: 'settingValue', params: { key } };
        return done({ [key]: s.ui[key] }, { [key]: v });
      }
      if (k === 'your_name') {
        const v = String(a.value ?? '').trim();
        if (!v || v.length > 24) return { err: 'nameLength' };
        return done({ name: s.name }, { name: v });
      }
      if (k === 'bottle_size') {
        const v = Number(a.value);
        if (!Number.isInteger(v) || v < 100 || v > 5000) return { err: 'bottleSize' };
        if (s.bottleOpen) return { err: 'bottleOpen' };
        return done({ bottle: s.units.bottle }, { bottle: v });
      }
      const wm = /^water_size_(glass|cup|katori)$/.exec(k);
      if (wm) {
        const n = wm[1] as 'glass' | 'cup' | 'katori';
        const v = Number(a.value);
        if (!Number.isInteger(v) || v < 10 || v > 2000) return { err: 'waterSize', params: { unit: n } };
        return done({ [n]: s.units[n] }, { [n]: v });
      }
      return { err: 'notFromChat' };
    }
    case 'category_rename': {
      const c = s.categories.find((x) => x.id === a.id);
      if (!c) return { err: 'category' };
      const nm = String(a.name ?? '').trim();
      if (!nm || nm.length > 24) return { err: 'nameLength' };
      if (s.categories.some((x) => x.id !== c.id && x.name.toLowerCase() === nm.toLowerCase())) return { err: 'categoryExists' };
      return done({ name: c.name }, { name: nm });
    }
    case 'category_hide': {
      const c = s.categories.find((x) => x.id === a.id);
      if (!c) return { err: 'category' };
      if (c.id === 'water') return { err: 'waterAlwaysOn' };
      if (typeof a.hide !== 'boolean') return { err: 'hideOrShow' };
      return done({ hidden: !!c.hidden }, { hidden: a.hide });
    }
    case 'category_add': {
      const nm = String(a.name ?? '').trim();
      if (!nm || nm.length > 24) return { err: 'nameLength' };
      if (s.categories.some((x) => x.name.toLowerCase() === nm.toLowerCase())) return { err: 'categoryExists' };
      if (s.customCategoryCount >= 12) return { err: 'tooManyCategories' };
      let kws = Array.isArray(a.keywords)
        ? a.keywords.map((x) => String(x).trim().toLowerCase()).filter((x) => x.length >= 2 && x.length <= 20).slice(0, 8)
        : [];
      if (!kws.length) kws = [nm.toLowerCase()];
      return { action: name, args: a, before: {}, after: { name: nm, keywords: kws }, times: [] };
    }
  }
}

/** Check one proposed change against the current state. Call again just before applying it. */
export function planAction(raw: unknown, s: StateSnapshot): PlanResult {
  const { name, args } = normalizeAction(raw);
  if (!(ACTION_NAMES as string[]).includes(name)) return { err: 'notFromChat' };
  return planOne(name as ActionName, args, s);
}

export function isRefusal(r: PlanResult): r is Refusal {
  return 'err' in r;
}
