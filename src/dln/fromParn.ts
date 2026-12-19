// Turns Parn's typed records into Daily Log's diary shape ({ "YYYY-MM-DD": [{id, text, cat, time, createdAt}] }),
// so the logic ported from daily-log-react (src/dln) runs on Parn's data unchanged: history scoring, insights,
// copy text, badges, the weekly summary and the v1 water plan. Read-only: nothing is written back.
// The words follow Daily Log's own entries ("water 250ml", "slept 23:00 woke 06:30", "urine dark yellow"), because
// its logic reads amounts, times and colours out of the text.
import type { ActivityLog, BodySignal, Entry as ParnEntry, FoodLog, Note, SupplementLog, WaterLog } from '../db/types';
import type { AllData, Entry } from './storage/types';

export type ParnSleep = { id: string; day_key: string; bed: string | null; wake: string | null; skipped: number; created_at: string; deleted_at?: string | null };

export type ParnRecords = {
  water?: (Pick<WaterLog, 'id' | 'drink_type' | 'amount_ml' | 'logged_at'> & { deleted_at?: string | null; day_key: string })[];
  food?: Pick<FoodLog, 'id' | 'day_key' | 'meal' | 'text' | 'logged_at' | 'deleted_at'>[];
  supplements?: Pick<SupplementLog, 'id' | 'day_key' | 'name' | 'dose' | 'logged_at' | 'deleted_at'>[];
  notes?: Pick<Note, 'id' | 'day_key' | 'text' | 'logged_at' | 'deleted_at'>[];
  activity?: Pick<ActivityLog, 'id' | 'day_key' | 'kind' | 'minutes' | 'logged_at' | 'deleted_at'>[];
  signals?: Pick<BodySignal, 'id' | 'day_key' | 'signal' | 'level' | 'logged_at' | 'deleted_at'>[];
  sleep?: ParnSleep[];
  /** Lines saved by category (weight, stool, fibre, symptoms, your own categories), already in Daily Log's words. */
  entries?: Pick<ParnEntry, 'id' | 'day_key' | 'cat' | 'text' | 'time' | 'created_at' | 'deleted_at'>[];
};

/** Parn's urine colour (0 to 3) in Daily Log's words, so "dark" and "pale" checks read the same. */
export const URINE_WORDS = ['clear', 'pale yellow', 'yellow', 'dark yellow'] as const;
const LEVEL_WORDS = ['none', 'a little', 'a lot'] as const;

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Local clock time "HH:MM" of a UTC ISO time, as the phone shows it. */
export function localHHMM(iso: string): string {
  const d = new Date(iso);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function push(out: AllData, key: string, e: Entry): void {
  (out[key] ??= []).push(e);
}

function stamp(id: string, iso: string): Pick<Entry, 'id' | 'time' | 'createdAt'> {
  return { id, time: localHHMM(iso), createdAt: new Date(iso).getTime() };
}

export function waterText(drink: string, ml: number): string {
  return (drink === 'water' ? 'water' : drink.replace(/_/g, ' ')) + ' ' + ml + 'ml';
}

/** Every live (not deleted) record as a diary entry, grouped by Parn's day key (4 AM rule) and sorted by time. */
export function toAllData(r: ParnRecords): AllData {
  const out: AllData = {};
  const live = <T extends { deleted_at?: string | null }>(xs: T[] | undefined): T[] => (xs ?? []).filter((x) => !x.deleted_at);
  for (const w of live(r.water)) push(out, w.day_key, { ...stamp(w.id, w.logged_at), cat: 'water', text: waterText(w.drink_type, w.amount_ml) });
  for (const f of live(r.food)) push(out, f.day_key, { ...stamp(f.id, f.logged_at), cat: 'food', text: f.meal + ': ' + f.text });
  for (const s of live(r.supplements)) push(out, s.day_key, { ...stamp(s.id, s.logged_at), cat: 'medicines', text: s.dose ? s.name + ' ' + s.dose : s.name });
  for (const n of live(r.notes)) push(out, n.day_key, { ...stamp(n.id, n.logged_at), cat: 'notes', text: n.text });
  for (const a of live(r.activity)) push(out, a.day_key, { ...stamp(a.id, a.logged_at), cat: 'notes', text: a.kind + ' ' + a.minutes + ' min' });
  for (const s of live(r.signals)) {
    const word = s.signal === 'urine' ? URINE_WORDS[s.level] ?? 'yellow' : LEVEL_WORDS[s.level] ?? 'a little';
    push(out, s.day_key, { ...stamp(s.id, s.logged_at), cat: 'symptoms', text: s.signal + ' ' + word, signal: true });
  }
  for (const s of live(r.sleep)) {
    if (s.skipped || (!s.bed && !s.wake)) continue;
    const parts = [s.bed ? 'slept ' + s.bed : '', s.wake ? 'woke ' + s.wake : ''].filter(Boolean);
    push(out, s.day_key, { id: s.id, cat: 'sleep', text: parts.join(' '), time: s.wake ?? s.bed ?? '00:00', createdAt: new Date(s.created_at).getTime() });
  }
  // A typed sleep line counts only on a day with no sleep record, so a night is never counted twice.
  const sleptOn = new Set(live(r.sleep).filter((s) => !s.skipped && (s.bed || s.wake)).map((s) => s.day_key));
  for (const e of live(r.entries)) {
    if (e.cat === 'sleep' && sleptOn.has(e.day_key)) continue;
    push(out, e.day_key, { id: e.id, cat: e.cat, text: e.text, time: e.time, createdAt: new Date(e.created_at).getTime() });
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
  return out;
}

/** Daily Log's categories in its display order, for the copy text (BASE_CATEGORIES in daily-log-react). */
export const COPY_CATS = [
  { id: 'water', copyLabel: 'WATER' },
  { id: 'food', copyLabel: 'FOOD' },
  { id: 'fibre', copyLabel: 'FIBRE' },
  { id: 'gudlax', copyLabel: 'GUDLAX' },
  { id: 'stool', copyLabel: 'STOOL' },
  { id: 'medicines', copyLabel: 'MEDICINES' },
  { id: 'symptoms', copyLabel: 'SYMPTOMS' },
  { id: 'sleep', copyLabel: 'SLEEP' },
  { id: 'weight', copyLabel: 'WEIGHT' },
  { id: 'notes', copyLabel: 'NOTES' },
] as const;
