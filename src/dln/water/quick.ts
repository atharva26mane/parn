// Quick water buttons, new water entries, Settings > Water sizes, the water sound switch,
// and water added from the phone widget while the app was closed.
// Ports from old index.html: addQuickWater (~5060), DEF_Q / qs / drawQuick / Change-this-button sheet
// (~9944-9975), Water sizes sheet (~3598-3619), soundOn / sound row (~9902, 9918),
// widget takeWater (~13627-13641).
import type { Entry, Settings } from '../storage/types';
import { dateToKey, getCurrentHHMM, pad2, type DayKey } from '../time/day';
import { WSZ_DEFAULT, waterUnits } from './amount';

/** 5 random base-36 letters, like `Math.random().toString(36).slice(2, 7)`. */
export type RandFn = () => number;
function rand36(rand: RandFn, n: number): string {
  return rand()
    .toString(36)
    .slice(2, 2 + n);
}

/** New water entry exactly like the old `addQuickWater(ml)`: "water N ml" at the current time. */
export function quickWaterEntry(ml: number, now: Date, rand: RandFn = Math.random): Entry {
  return {
    id: now.getTime() + '-' + rand36(rand, 5),
    text: 'water ' + ml + 'ml',
    cat: 'water',
    time: getCurrentHHMM(now),
    createdAt: now.getTime(),
  };
}

/** Toast after a quick add. */
export function quickWaterToast(ml: number): string {
  return 'Added ' + ml + ' ml';
}

export const DEF_Q: readonly number[] = [100, 200, 250, 500];
/** Presets in the "Change this button" sheet. */
export const QK_PRESETS: readonly number[] = [50, 100, 150, 200, 250, 300, 350, 400, 500, 750, 1000];

/** The four quick buttons: SETTINGS.quickMl when it is exactly 4 values of 10-2000, else the defaults. */
export function quickButtons(settings: Settings): number[] {
  const q = settings.quickMl;
  return Array.isArray(q) && q.length === 4 && q.every((x) => x >= 10 && x <= 2000) ? q : DEF_Q.slice();
}

/** -/+ in the sheet: step 10 under 100 ml, else 50; kept in 10-2000. */
export function stepQuick(value: number, dir: '+' | '-'): number {
  const st = value < 100 ? 10 : 50;
  return Math.max(10, Math.min(2000, value + (dir === '+' ? st : -st)));
}

/** Save one button: the new quickMl list and the toast. */
export function setQuickButton(settings: Settings, index: number, value: number): { quickMl: number[]; toast: string } {
  const q = quickButtons(settings).slice();
  q[index] = value;
  return { quickMl: q, toast: 'Button set to +' + value + ' ml' };
}

export const QUICK_RESET_TOAST = 'Buttons reset';

/** aria label of a quick button. */
export function quickLabel(ml: number): string {
  return 'Add ' + ml + ' ml. Press and hold to change';
}

/** Long press opens the sheet after 550 ms; moving more than 12 px (|dx|+|dy|) cancels it. */
export const QUICK_LONG_PRESS_MS = 550;
export const QUICK_MOVE_CANCEL_PX = 12;

/** Settings row value: "Glass 200 · Cup 250 · Katori 100". */
export function waterSizesLabel(settings: Settings): string {
  const u = waterUnits(settings);
  return 'Glass ' + u.glass + ' · Cup ' + u.cup + ' · Katori ' + u.katori;
}

export type WaterSizesResult =
  { ok: true; sizes: { glass: number; cup: number; katori: number }; toast: string } | { ok: false; toast: string };

/** Save in the Water sizes sheet: every box rounded and 10-2000, else nothing is saved. */
export function validateWaterSizes(input: Partial<Record<keyof typeof WSZ_DEFAULT, unknown>>): WaterSizesResult {
  const next: Record<string, number> = {};
  let bad = false;
  (['glass', 'cup', 'katori'] as const).forEach((k) => {
    const v = Math.round(Number(input[k]));
    if (!(v >= 10 && v <= 2000)) bad = true;
    next[k] = v;
  });
  if (bad) return { ok: false, toast: 'Each size must be between 10 and 2000 ml' };
  return { ok: true, sizes: { glass: next.glass, cup: next.cup, katori: next.katori }, toast: 'Water sizes saved' };
}

/** daily_log_sound_v1 holds "on" when the water sound is on (off by default). */
export function soundOn(raw: string | null | undefined): boolean {
  return raw === 'on';
}
/** The value written when the Water sound row is tapped. */
export function toggleSound(raw: string | null | undefined): 'on' | 'off' {
  return soundOn(raw) ? 'off' : 'on';
}
/** The plop plays when today's total goes up, not in the first 3 s after start, not on a past day. */
export function shouldPlop(lastTotal: number | null, total: number, msSinceBoot: number, past: boolean): boolean {
  return lastTotal !== null && total > lastTotal && msSinceBoot > 3000 && !past;
}

/** Water from the widget: `[ms, ml]` pairs (plus an old-style `ml` with no time, logged at now). */
export interface WidgetWaterAdd {
  key: DayKey;
  entry: Entry;
}
export function widgetWaterEntries(
  pendingMl: unknown,
  list: unknown,
  nowMs: number,
  rand: RandFn = Math.random,
): { adds: WidgetWaterAdd[]; total: number; toast: string | null } {
  const ml = Math.round(+(pendingMl as number) || 0);
  const items: unknown[] = Array.isArray(list) ? list.slice() : [];
  if (ml > 0) items.push([nowMs, ml]);
  const adds: WidgetWaterAdd[] = [];
  let total = 0;
  items.forEach((it, i) => {
    const pair = Array.isArray(it) ? it : [];
    const at = +pair[0];
    const v = Math.round(+pair[1] || 0);
    if (!(at > 0) || !(v > 0)) return;
    const d = new Date(at);
    const key = dateToKey(new Date(at - 4 * 3600000));
    adds.push({
      key,
      entry: {
        id: at + '-w' + i + rand36(rand, 3),
        text: 'water ' + v + 'ml',
        cat: 'water',
        time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
        createdAt: at,
      },
    });
    total += v;
  });
  return { adds, total, toast: total > 0 ? 'Added ' + total + ' ml from your widget' : null };
}
