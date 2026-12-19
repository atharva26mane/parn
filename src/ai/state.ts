// What the chat knows about the app right now: today's and yesterday's logs, open to-dos, reminders,
// times, goal and look. The AI sees short ids (L1, T1, R1); the app maps them back to real rows.
// Ported from Daily Log (buildSiteState). Pure parts are tested; loadChatState reads the phone's tables.
import type { ActivityLog, CustomReminder, FoodLog, Note, SupplementLog, Todo, WaterLog } from '../db/types';
import type { FeelRow, SleepRecord } from '../db/wellbeing';
import type { StateSnapshot, UiSettingKey } from '../logic/ai/actions';
import { DEFAULT_MEALS } from '../logic/checkinSlots';
import type { WaterUnits } from '../logic/waterParse';

export type LogTable = 'water_logs' | 'food_logs' | 'supplement_logs' | 'activity_logs' | 'notes' | 'sleep_logs' | 'feel_logs';
export type ChatLog = StateSnapshot['logs'][number] & { table: LogTable; at: number; createdAt: number };
export type IdRef = { kind: 'log' | 'todo' | 'reminder'; id: string };

export type ChatState = {
  snapshot: StateSnapshot;
  logs: ChatLog[];
  todos: Todo[];
  reminders: CustomReminder[];
  /** L1 -> a real row id, and so on. */
  ids: Record<string, IdRef>;
  today: string;
  yesterday: string;
  waterToday: number;
  /** What the AI remembers (Settings → AI → What the AI remembers). */
  memory: string[];
  /** The open plans as lines for the AI (Daily Log Next's planCtx). */
  plans: string;
};

export type DayRows = { water: WaterLog[]; food: FoodLog[]; meds: SupplementLog[]; activity: ActivityLog[]; notes: Note[]; sleep: SleepRecord | null; feel: FeelRow[] };

/** The categories the AI may use, with a plain name. Parn keeps each in its own table. */
export const CHAT_CATEGORIES = [
  { id: 'water', name: 'Water' },
  { id: 'food', name: 'Food' },
  { id: 'medicines', name: 'Medicines' },
  { id: 'activity', name: 'Activity' },
  { id: 'symptoms', name: 'Symptoms' },
  { id: 'sleep', name: 'Sleep' },
  { id: 'weight', name: 'Weight' },
  { id: 'notes', name: 'Notes' },
];

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** One day's rows as chat logs, oldest first. */
export function dayLogs(day: string, rows: DayRows): ChatLog[] {
  const one = (table: LogTable, id: string, iso: string, created: string, cat: string, text: string): ChatLog => ({
    id, table, day, cat, text, time: hhmm(iso), at: new Date(iso).getTime(), createdAt: new Date(created).getTime(), editable: true,
  });
  const out: ChatLog[] = [
    ...rows.water.map((w) => one('water_logs', w.id, w.logged_at, w.created_at, 'water', `water ${w.amount_ml}ml`)),
    ...rows.food.map((f) => one('food_logs', f.id, f.logged_at, f.created_at, 'food', `${f.meal}: ${f.text}`)),
    ...rows.meds.map((m) => one('supplement_logs', m.id, m.logged_at, m.created_at, 'medicines', m.dose ? `${m.name} ${m.dose}` : m.name)),
    ...rows.activity.map((a) => one('activity_logs', a.id, a.logged_at, a.created_at, 'activity', `${a.kind} ${a.minutes} min`)),
    ...rows.notes.map((n) => one('notes', n.id, n.logged_at, n.created_at, 'notes', n.text)),
    ...rows.feel.map((f) => one('feel_logs', f.id, f.logged_at, f.created_at, 'symptoms', 'how I feel check')),
  ];
  if (rows.sleep && !rows.sleep.skipped) {
    const s = rows.sleep;
    out.push(one('sleep_logs', s.id, s.savedAt, s.savedAt, 'sleep', s.hours != null ? `slept ${s.hours} h${s.bed && s.wake ? ` (${s.bed} to ${s.wake})` : ''}` : 'sleep record'));
  }
  return out.sort((a, b) => a.at - b.at || a.createdAt - b.createdAt);
}

export type StateInput = {
  today: string;
  yesterday: string;
  todayRows: DayRows;
  yesterdayRows: DayRows;
  todos: Todo[];
  reminders: CustomReminder[];
  wake: string | null;
  bed: string | null;
  goalMl: number;
  units: WaterUnits;
  bottleOpen: boolean;
  name: string;
  ui: Record<UiSettingKey, string>;
  memory?: string[];
  plans?: string;
};

export function buildChatState(i: StateInput): ChatState {
  const logs = [...dayLogs(i.yesterday, i.yesterdayRows), ...dayLogs(i.today, i.todayRows)];
  const todos = i.todos.filter((t) => !t.done).slice(0, 15);
  const reminders = i.reminders.slice(0, 12);
  const ids: Record<string, IdRef> = {};
  logs.slice(-30).forEach((l, n) => { ids[`L${n + 1}`] = { kind: 'log', id: l.id }; });
  todos.forEach((t, n) => { ids[`T${n + 1}`] = { kind: 'todo', id: t.id }; });
  reminders.forEach((r, n) => { ids[`R${n + 1}`] = { kind: 'reminder', id: r.id }; });
  const snapshot: StateSnapshot = {
    categories: CHAT_CATEGORIES,
    logs,
    todos: todos.map((t) => ({ id: t.id, text: t.title, when: t.due, time: t.time ?? '' })),
    reminders: reminders.map((r) => ({ id: r.id, label: r.title, time: r.time, days: [], on: true })),
    times: { wake: i.wake ?? '', bed: i.bed ?? '', ...DEFAULT_MEALS },
    waterGoalMl: i.goalMl,
    waterPlanOn: true,
    units: i.units,
    bottleOpen: i.bottleOpen,
    name: i.name,
    ui: i.ui,
    customCategoryCount: 0,
  };
  const waterToday = i.todayRows.water.reduce((s, w) => s + w.amount_ml, 0);
  return { snapshot, logs, todos, reminders, ids, today: i.today, yesterday: i.yesterday, waterToday, memory: i.memory ?? [], plans: i.plans ?? 'PLANS: (none)' };
}

/** Swap the AI's short ids (L1, T1, R1) for real ones. An id it made up stays as it is and is then not found. */
export function realIds(args: Record<string, unknown>, ids: ChatState['ids']): Record<string, unknown> {
  if (typeof args.id !== 'string') return args;
  const ref = ids[args.id.trim().toUpperCase()];
  return ref ? { ...args, id: ref.id } : args;
}

/** The short description the AI reads. */
export function describeState(s: ChatState): string {
  const p = s.snapshot;
  const back = Object.fromEntries(Object.entries(s.ids).map(([k, v]) => [v.id, k]));
  const L: string[] = ['APP STATE (what is set right now; use these ids exactly):'];
  L.push(`- name: ${p.name || 'not set'}; water goal ${p.waterGoalMl} ml; bottle ${p.units.bottle ? `${p.units.bottle} ml` : 'not set'}; glass ${p.units.glass}, cup ${p.units.cup}, katori ${p.units.katori} ml`);
  L.push(`- display: mode ${p.ui.mode}, text size ${p.ui.text_size}, vibration ${p.ui.vibration}`);
  L.push(`- times: wake ${p.times.wake || 'not set'}, sleep ${p.times.bed || 'not set'}`);
  L.push(`- reminders: ${s.reminders.length ? '' : 'none'}`);
  for (const r of s.reminders) L.push(`  ${back[r.id]} "${r.title}" at ${r.time} ${r.repeat === 'daily' ? 'every day' : 'once'}`);
  L.push(`- open to-dos: ${s.todos.length ? '' : 'none'}`);
  for (const t of s.todos) L.push(`  ${back[t.id]} "${t.title}" ${t.due}`);
  const shown = s.logs.filter((l) => back[l.id]);
  L.push(`- logs (today and yesterday): ${shown.length ? '' : 'none'}`);
  for (const l of shown) L.push(`  ${back[l.id]} ${l.day === s.today ? 'today' : 'yesterday'} ${l.time} [${l.cat}] ${l.text.slice(0, 60)}`);
  return L.join('\n');
}

/** A day key plus HH:MM as a date. Times before 4 AM belong to the next calendar day (the 4 AM day rule). */
export function atOf(day: string, hhmm: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d + (h < 4 ? 1 : 0), h, mi);
}
