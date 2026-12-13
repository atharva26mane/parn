// Water plan v1 setup sheet logic: the draft, the "about N ml each time" preview, Save checks and
// what Save writes, workouts/busy times, the goal stepper, urine colour chips, and "Personalize with AI"
// (prompt, diary text, answer check).
// Ports from old index.html (~9449-9573, 9603-9621): draft, alertsOk, previewEach, setupHtml hints,
// aiHtml rows, diaryText, askAi (prompt + parse), saveSetup, logUrine, addact / gm / gp / off handlers.
import type { AllData, Entry, Settings } from '../../storage/types';
import { waterTargetOf } from '../../storage/store';
import { getCurrentHHMM, shiftDateKey, sortEntries, type DayKey } from '../../time/day';
import { dayEntries } from '../../water/amount';
import type { RandFn } from '../../water/quick';
import { build, type WpPlan } from './build';
import { gutCare, learned, wakeBed, waterPlanSettings, type WpAct } from './diary';
import { fmtMl, GAPS, hm, MEALS, r10, sipText, TIME_RE, toMin } from './util';

export interface WpDraft {
  wake: string;
  bed: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  gap: number;
  remind: 'all' | 'hourly' | 'off';
  smart: boolean;
  goal: number;
  acts: WpAct[];
  aType: 'work' | 'busy';
  aDays: 'all' | 'once';
  aName?: string;
  aTime?: string;
  aDur?: number;
}

/** The setup sheet's starting values. */
export function draft(settings: Settings, todayKey: DayKey): WpDraft {
  const w = waterPlanSettings(settings);
  const wb = wakeBed(settings);
  const mt = settings.mealTimes || {};
  return {
    wake: hm(wb.wake),
    bed: hm(wb.bed),
    breakfast: mt.breakfast || '08:30',
    lunch: mt.lunch || '13:00',
    dinner: mt.dinner || '20:30',
    gap: w.gap,
    remind: w.remind,
    smart: w.smart !== false,
    goal: waterTargetOf(settings),
    acts: JSON.parse(JSON.stringify(w.acts.filter((a) => a.days !== 'once' || a.date === todayKey))) as WpAct[],
    aType: 'work',
    aDays: 'all',
  };
}

/** Alerts reach this phone: daily_log_push_v1 is "1" and (native app, or notification permission granted). */
export function alertsOk(pushFlag: string | null, isNative: boolean, notificationGranted: boolean): boolean {
  if (pushFlag !== '1') return false;
  if (isNative) return true;
  return notificationGranted;
}

/** The plan the draft would make and the regular sip size ("About N ml each time"). */
export function previewEach(d: WpDraft, gut: boolean): { p: WpPlan; each: number } | null {
  const wake = toMin(d.wake);
  const bed = toMin(d.bed);
  if (wake === null || bed === null) return null;
  const p = build({
    wake,
    bed,
    goal: d.goal,
    gap: d.gap,
    gut,
    meals: MEALS.map((m) => ({ k: m[0], name: m[1], at: toMin(d[m[0]]), src: 'usual' as const })),
    acts: d.acts.map((a) => ({ label: a.label, at: toMin(a.time), dur: +a.dur, type: a.type })),
  });
  const reg = p.slots.filter((x) => x.kind === 'sip')[0];
  return { p, each: reg ? r10(reg.base) : 0 };
}

/** Text under "How often to drink". */
export function previewText(each: number): string {
  return each
    ? 'About ' + each + ' ml each time (' + sipText(each) + '), plus a bigger glass after waking and around meals.'
    : '';
}

/** "Your log says about 13:20 (6 days)" with a Use button, when the learned time differs by 15+ min. */
export function learnHints(
  data: AllData,
  settings: Settings,
  todayKey: DayKey,
  d: WpDraft,
): Partial<Record<'breakfast' | 'lunch' | 'dinner', { text: string; use: string }>> {
  const L = learned(data, settings, todayKey);
  const out: Partial<Record<'breakfast' | 'lunch' | 'dinner', { text: string; use: string }>> = {};
  MEALS.forEach((m) => {
    const lv = L[m[0]];
    if (lv && Math.abs(lv.at - (toMin(d[m[0]]) || 0)) >= 15)
      out[m[0]] = { text: 'Your log says about ' + hm(lv.at) + ' (' + lv.n + ' days)', use: hm(lv.at) };
  });
  return out;
}

/** Daily goal stepper: +/-250 within 500-6000. */
export function stepGoal(goal: number, dir: '+' | '-'): number {
  return Math.min(6000, Math.max(500, goal + (dir === '+' ? 250 : -250)));
}

/** "Add" a workout or busy time to the draft; null + toast when there is no start time. */
export function addAct(
  d: WpDraft,
  name: string,
  time: string,
  dur: number,
  nowMs: number,
  todayKey: DayKey,
): { acts: WpAct[] } | { toast: string } {
  const nm = (name || '').trim().slice(0, 24) || (d.aType === 'busy' ? 'Busy' : 'Workout');
  if (!TIME_RE.test(time)) return { toast: 'Pick a start time' };
  const acts = d.acts.concat([
    { id: nowMs.toString(36), label: nm, time, dur, type: d.aType, days: d.aDays, date: todayKey },
  ]);
  acts.sort((x, y) => x.time.localeCompare(y.time));
  return { acts };
}

/** Lengths offered for a workout / busy time. */
export const ACT_DURS: readonly number[] = [15, 30, 45, 60, 90, 120, 180, 240];
export function actDurLabel(m: number): string {
  return m < 60 ? m + ' min' : m / 60 + ' h';
}

export type SaveResult =
  | { ok: false; toast: string }
  | {
      ok: true;
      /** The new settings (a copy; nothing else changed). */
      settings: Settings;
      toast: string;
    };

/** Save checks and what Save writes (profile wake/bed, mealTimes, waterPlan, waterTarget). */
export function saveSetup(settings: Settings, dIn: WpDraft, todayKey: DayKey, alertsAreOk: boolean): SaveResult {
  const d = { ...dIn };
  const fallback = draft(settings, todayKey);
  (['wake', 'bed', 'breakfast', 'lunch', 'dinner'] as const).forEach((k) => {
    if (!TIME_RE.test(d[k])) d[k] = fallback[k];
  });
  if (d.wake === d.bed) return { ok: false, toast: 'Wake up and sleep cannot be the same time' };
  const wk = toMin(d.wake) as number;
  const meals = MEALS.map((m) => {
    const t = toMin(d[m[0]]) as number;
    return t < wk ? t + 1440 : t;
  });
  if (!(meals[0] < meals[1] && meals[1] < meals[2]))
    return { ok: false, toast: 'Meals should be in order: breakfast, lunch, then dinner' };
  const w = waterPlanSettings(settings);
  const next: Settings = { ...settings };
  next.profile = { ...(settings.profile || {}), wake: d.wake, bed: d.bed };
  next.mealTimes = { breakfast: d.breakfast, lunch: d.lunch, dinner: d.dinner };
  next.waterPlan = {
    ...w,
    gap: d.gap,
    remind: d.remind,
    smart: d.smart !== false,
    on: true,
    acts: d.acts.filter((a) => a.days !== 'once' || a.date === todayKey),
  };
  if (d.goal !== waterTargetOf(settings)) next.waterTarget = Math.min(6000, Math.max(500, d.goal));
  return {
    ok: true,
    settings: next,
    toast:
      d.remind === 'off'
        ? 'Plan saved'
        : alertsAreOk
          ? 'Plan saved. Reminders are set'
          : 'Plan saved. Turn on alerts to get reminders',
  };
}

/** Turn the plan off. */
export function turnOff(settings: Settings): { settings: Settings; toast: string } {
  return {
    settings: { ...settings, waterPlan: { ...waterPlanSettings(settings), on: false } },
    toast: 'Water plan turned off',
  };
}

/** A urine colour chip in the plan sheet: the notes entry and the toast. */
export function urineEntry(
  k: 'clear' | 'pale' | 'dark',
  now: Date,
  rand: RandFn = Math.random,
): { entry: Entry; toast: string } {
  return {
    entry: {
      id: now.getTime() + '-u' + rand().toString(36).slice(2, 6),
      text: k === 'dark' ? 'dark urine' : k === 'clear' ? 'clear urine' : 'pale urine',
      cat: 'notes',
      time: getCurrentHHMM(now),
      createdAt: now.getTime(),
    },
    toast:
      k === 'dark'
        ? 'Noted. More water moved into the next hour'
        : k === 'clear'
          ? 'Noted. You are well hydrated'
          : 'Noted. That is the aim',
  };
}

/** The last 7 days for the AI (water, food, stool, gudlax, fibre, notes, symptoms, sleep), max 7000 characters. */
export function diaryText(data: AllData, todayKey: DayKey): string {
  const out: string[] = [];
  for (let d = 0; d < 7; d++) {
    const k = shiftDateKey(todayKey, -d);
    const es = sortEntries(dayEntries(data, k)).filter(
      (e) => ['water', 'food', 'stool', 'gudlax', 'fibre', 'notes', 'symptoms', 'sleep'].indexOf(e.cat) >= 0,
    );
    if (es.length)
      out.push(
        k +
          (d === 0 ? ' (today)' : '') +
          ': ' +
          es.map((e) => e.time + ' ' + e.cat + ' ' + String(e.text || '').slice(0, 50)).join('; '),
      );
  }
  return out.join('\n').slice(0, 7000) || '(nothing logged in the last 7 days)';
}

/** The prompt sent to the AI for "Personalize with AI". */
export function aiPrompt(D: WpDraft, settings: Settings, diary: string): string {
  const pr = settings.profile || {};
  return (
    'You help one person plan WHEN to drink water and HOW MUCH. Use their real diary below.\n' +
    'Current plan: wake ' +
    D.wake +
    ', sleep ' +
    D.bed +
    ', breakfast ' +
    D.breakfast +
    ', lunch ' +
    D.lunch +
    ', dinner ' +
    D.dinner +
    ', a drink every ' +
    D.gap +
    ' min, daily goal ' +
    D.goal +
    ' ml.\n' +
    'Profile: age ' +
    (pr.age || '?') +
    ', weight ' +
    (pr.weight || '?') +
    ' kg, activity ' +
    (pr.activity || '?') +
    ', goals ' +
    (pr.goals || []).join(', ') +
    (pr.extra ? ', notes: ' + String(pr.extra).slice(0, 200) : '') +
    '.\n' +
    'Workouts and busy times: ' +
    (D.acts.map((a) => a.time + ' ' + a.label + ' ' + a.dur + ' min').join(', ') || 'none') +
    '.\n' +
    'Diary, last 7 days (24-hour times; a day starts at 04:00; the gudlax category is a laxative; notes may say urine colour):\n' +
    diary +
    '\n\n' +
    'Return the best settings for THIS person. Rules: use their real usual wake, meal and sleep times from the diary when they clearly differ from the plan; otherwise keep the plan time. ' +
    'gap must be one of 10, 15, 20, 30, 45, 60: smaller (10 to 20) for constipation, dark urine or someone who drinks small amounts often; bigger (30 to 60) for someone who forgets or prefers full glasses. ' +
    'goal is ml, a multiple of 250 between 1500 and 5000; keep the current goal unless the diary clearly shows dark urine often, hard stools or heavy workouts. ' +
    'tips: 0 to 3 short tips in very simple English (max 18 words each), specific to their diary, with times where useful. No medical claims, no emojis. ' +
    'Reply with JSON only: {"wake":"HH:MM","bed":"HH:MM","breakfast":"HH:MM","lunch":"HH:MM","dinner":"HH:MM","gap":20,"goal":3000,"tips":["..."]}'
  );
}

/** The JSON schema the AI must answer with (temperature 0.2, 30 s timeout). */
export const AI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    wake: { type: 'STRING' },
    bed: { type: 'STRING' },
    breakfast: { type: 'STRING' },
    lunch: { type: 'STRING' },
    dinner: { type: 'STRING' },
    gap: { type: 'NUMBER' },
    goal: { type: 'NUMBER' },
    tips: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['wake', 'bed', 'breakfast', 'lunch', 'dinner', 'gap', 'goal', 'tips'],
} as const;

export type AiChange = Partial<{
  wake: string;
  bed: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  gap: number;
  goal: number;
}>;
export type AiOut = { error: string } | { ch: AiChange; tips: string[] };

/**
 * Check the AI's answer: only valid times, a gap from the list, a goal (multiple of 250) in 1500-5000;
 * wake = bed drops both; up to 3 tips of max 140 characters (dashes become commas).
 * `raw` null = no answer.
 */
export function parseAiPlan(raw: string | null, hasOldAiKeySetup: boolean): AiOut {
  if (!raw)
    // OLD-BUG: the old code checks the old personal key setup (getAiKey) and points to "Settings > AI helper",
    // which no longer exists (FEATURES 40). The caller passes false when there is no getAiKey.
    return {
      error: hasOldAiKeySetup
        ? 'The AI helper is not set up yet. Add it in Settings > AI helper.'
        : 'The AI did not answer. Check your internet and try again.',
    };
  let j: unknown = null;
  try {
    const mm = String(raw).match(/\{[\s\S]*\}/);
    j = JSON.parse(mm ? mm[0] : raw);
  } catch {
    j = null;
  }
  if (!j || typeof j !== 'object') return { error: 'The AI answer was not clear. Try again.' };
  const o = j as Record<string, unknown>;
  const ch: AiChange = {};
  (['wake', 'bed', 'breakfast', 'lunch', 'dinner'] as const).forEach((k) => {
    let v = String(o[k] || '').trim();
    if (/^\d:\d\d$/.test(v)) v = '0' + v;
    if (TIME_RE.test(v)) ch[k] = v;
  });
  if (GAPS.indexOf(+(o.gap as number)) >= 0) ch.gap = +(o.gap as number);
  const g = Math.round((+(o.goal as number) || 0) / 250) * 250;
  if (g >= 1500 && g <= 5000) ch.goal = g;
  if (ch.wake && ch.bed && ch.wake === ch.bed) {
    delete ch.wake;
    delete ch.bed;
  }
  const tips = (Array.isArray(o.tips) ? o.tips : [])
    .map((t: unknown) =>
      String(t || '')
        .replace(/\s*[\u2014\u2013]\s*/g, ', ')
        .trim()
        .slice(0, 140),
    )
    .filter(Boolean)
    .slice(0, 3);
  return { ch, tips };
}

const AI_NAMES = {
  wake: 'Wake up',
  bed: 'Sleep',
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  gap: 'How often',
  goal: 'Daily goal',
} as const;

/** "Suggested changes" rows: [name, "from to to"], only where the value differs. */
export function aiChangeRows(D: WpDraft, ch: AiChange): [string, string][] {
  const rows: [string, string][] = [];
  (Object.keys(AI_NAMES) as (keyof typeof AI_NAMES)[]).forEach((k) => {
    if (ch[k] == null) return;
    const from = k === 'gap' ? D.gap + ' min' : k === 'goal' ? fmtMl(D.goal) + ' ml' : D[k];
    const to = k === 'gap' ? ch[k] + ' min' : k === 'goal' ? fmtMl(ch[k] as number) + ' ml' : (ch[k] as string);
    if (String(from) !== String(to)) rows.push([AI_NAMES[k], from + ' to ' + to]);
  });
  return rows;
}

/** "Use these": the draft with the AI's changes. */
export function applyAiChanges(D: WpDraft, ch: AiChange): WpDraft {
  return { ...D, ...ch };
}
export const AI_USE_TOAST = 'Changes added. Tap Save plan to keep them';

/** Gut care for the setup preview (today's key). */
export function draftGut(data: AllData, settings: Settings, todayKey: DayKey): boolean {
  return gutCare(data, settings, todayKey);
}
