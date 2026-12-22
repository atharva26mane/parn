// First-run questionnaire (onboarding), ported from Daily Log Next `src/lib/settings/onboarding.ts`.
// Kept close to the original: answers, steps, the water goal it suggests, which categories it shows,
// the Next/Back/Skip rules, the plan stepper and the AI plan's prompt and answer parse.
// Parn differences (tasks/parity-notes/onboarding.md):
// - Text lives in the i18n files; here only ids and English words for the AI prompt.
// - Emojis became kit icon names.
// - Parn adds its own steps (language, privacy, notifications) around DLN's; see `parnSteps`.
// - "Start tracking" returns the Parn profile changes plus a phone-only record (`onbResult`),
//   instead of a new DLN Settings object.

export const GOALS = [
  ['water', 'drop', 'Drink more water'],
  ['gain', 'arrow-up', 'Gain weight'],
  ['lose', 'arrow-down', 'Lose weight'],
  ['food', 'food', 'Eat better'],
  ['digestion', 'leaf', 'Better digestion'],
  ['sleep', 'moon', 'Sleep better'],
  ['meds', 'pill', 'Remember medicines'],
  ['diary', 'note', 'Just a daily diary'],
] as const;
export type GoalId = (typeof GOALS)[number][0];

export const ACTIVITY = [
  ['light', 'book'],
  ['moderate', 'walk'],
  ['active', 'barbell'],
] as const;
export type ActivityId = (typeof ACTIVITY)[number][0];

/** The ids of the ready-made categories (DLN BASE_CATEGORIES order). */
export const BASE_CAT_IDS = ['water', 'food', 'fibre', 'gudlax', 'stool', 'medicines', 'symptoms', 'sleep', 'weight', 'notes'] as const;

export interface AiCat {
  name: string;
  keywords: string[];
  off?: boolean;
}

export interface OnbAnswers {
  name: string;
  goals: string[];
  age: number;
  height: number;
  weight: number;
  activity: string;
  wake: string;
  bed: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  extra: string;
  aiCats: AiCat[];
  aiPlan?: Record<string, boolean> | null;
  /** Switches the person flipped on the plan step. */
  show?: Record<string, boolean>;
  /** Water goal on the plan step (null after body/activity changed). */
  water?: number | null;
  touched: { weight?: 1; age?: 1; height?: 1; water?: number };
}

/** What Parn already knows: the profile (synced) and the plan record kept on this phone. */
export interface OnbSource {
  name?: string | null;
  age?: number | null;
  wake?: string | null;
  bed?: string | null;
  breakfast?: string | null;
  lunch?: string | null;
  dinner?: string | null;
  goals?: string[] | null;
  height?: number | null;
  weight?: number | null;
  activity?: string | null;
  extra?: string | null;
}

export function onbDefaults(s: OnbSource): OnbAnswers {
  return {
    name: s.name || '',
    goals: s.goals || [],
    age: s.age || 25,
    height: s.height || 170,
    weight: s.weight || 65,
    activity: s.activity || 'moderate',
    wake: s.wake || '06:30',
    bed: s.bed || '23:00',
    breakfast: s.breakfast || '08:30',
    lunch: s.lunch || '13:00',
    dinner: s.dinner || '20:30',
    extra: s.extra || '',
    aiCats: [],
    touched: {},
  };
}

/** 35 ml per kg in 250 ml steps, +500 very active / +250 moderate, kept within 1500..4000. */
export function calcWater(weight: number | string, activity: string): number {
  let w = Math.round((+weight * 35) / 250) * 250;
  w += activity === 'active' ? 500 : activity === 'moderate' ? 250 : 0;
  return Math.min(4000, Math.max(1500, w));
}

/** Which categories the plan turns on (from the AI answer, else from the goals). */
export function visibleCats(P: Pick<OnbAnswers, 'goals' | 'aiPlan'>): Record<string, 1> {
  if (P.aiPlan) {
    const ap: Record<string, 1> = { water: 1, notes: 1 };
    Object.keys(P.aiPlan).forEach((k) => {
      if (P.aiPlan && P.aiPlan[k]) ap[k] = 1;
    });
    return ap;
  }
  const g = P.goals;
  const show: Record<string, 1> = { water: 1, food: 1, notes: 1 };
  if (!g.length || g.indexOf('diary') >= 0) ['medicines', 'sleep', 'weight'].forEach((c) => (show[c] = 1));
  if (g.indexOf('digestion') >= 0) show.fibre = show.stool = show.symptoms = 1;
  if (g.indexOf('sleep') >= 0) show.sleep = 1;
  if (g.indexOf('meds') >= 0) show.medicines = 1;
  if (g.indexOf('gain') >= 0 || g.indexOf('lose') >= 0) show.weight = 1;
  return show;
}

export const ONB_STEPS = ['welcome', 'goals', 'rank', 'body', 'activity', 'rhythm', 'extra', 'plan'] as const;
export type OnbStep = (typeof ONB_STEPS)[number];

/** The "rank" step only shows with more than one goal. */
export function liveSteps(goals: readonly string[]): OnbStep[] {
  return ONB_STEPS.filter((s) => s !== 'rank' || goals.length > 1);
}

/** Parn's own steps, placed around DLN's: language and privacy before the questions, notifications after the day's rhythm. */
export type ParnStep = OnbStep | 'language' | 'privacy' | 'notify';
export type OnbMode = 'first' | 'redo';

/**
 * First run: language, welcome, privacy, goals, (rank), body, activity, rhythm, notify, extra, plan.
 * Redo (Settings, My plan): starts at goals and does not repeat language, welcome, privacy or notifications.
 */
export function parnSteps(mode: OnbMode, goals: readonly string[]): ParnStep[] {
  const dln = liveSteps(goals);
  if (mode === 'redo') return dln.filter((s) => s !== 'welcome');
  const out: ParnStep[] = ['language'];
  dln.forEach((s) => {
    out.push(s);
    if (s === 'welcome') out.push('privacy');
    if (s === 'rhythm') out.push('notify');
  });
  return out;
}

/** After the goals change, keep the person on the same step (by id), or the nearest one before it. */
export function stepIndexOf(steps: readonly ParnStep[], id: ParnStep, fallback: number): number {
  const i = steps.indexOf(id);
  return i >= 0 ? i : Math.max(0, Math.min(fallback, steps.length - 1));
}

export interface OnbButtons {
  back: boolean;
  skip: boolean;
  skipAll: boolean;
  next: 'start' | 'go' | 'continue' | 'understand' | 'allow';
}

/**
 * DLN's button rules, plus Parn's: language, privacy and notifications have no Skip (privacy must be read,
 * notifications has its own "Not now"), and "Skip all" waits until privacy has been read.
 */
export function onbButtons(stepIndex: number, id: ParnStep, mode: OnbMode = 'first', privacyRead = true): OnbButtons {
  const ownStep = id === 'language' || id === 'privacy' || id === 'notify';
  return {
    back: stepIndex !== 0,
    skip: !(id === 'plan' || id === 'welcome' || ownStep),
    skipAll: id !== 'plan' && (mode === 'redo' || (privacyRead && id !== 'language' && id !== 'privacy')),
    next:
      id === 'plan'
        ? 'start'
        : id === 'welcome'
          ? 'go'
          : id === 'privacy'
            ? 'understand'
            : id === 'notify'
              ? 'allow'
              : 'continue',
  };
}

/** Progress dots: 'on' for the current step, 'done' before it. */
export function onbDots(count: number, step: number): ('on' | 'done' | '')[] {
  return Array.from({ length: count }, (_, i) => (i === step ? 'on' : i < step ? 'done' : ''));
}

/** DLN's Next rules for the answers: leaving body marks the weight as given; body or activity resets the plan's water. */
export function onbNextAnswers(P: OnbAnswers, id: ParnStep): OnbAnswers {
  const out: OnbAnswers = { ...P, touched: { ...P.touched } };
  if (id === 'body') out.touched.weight = 1;
  if (id === 'body' || id === 'activity') out.water = null;
  return out;
}

/** Next on a step that is not "plan" (DLN `onbNext`, by step list). */
export function onbNext(P: OnbAnswers, step: number, mode: OnbMode = 'first'): { P: OnbAnswers; step: number } {
  const id = parnSteps(mode, P.goals)[step];
  const out = onbNextAnswers(P, id);
  return { P: out, step: Math.min(step + 1, parnSteps(mode, out.goals).length - 1) };
}
export function onbBack(step: number): number {
  return Math.max(0, step - 1);
}
export function onbSkip(goals: readonly string[], step: number, mode: OnbMode = 'first'): number {
  return Math.min(step + 1, parnSteps(mode, goals).length - 1);
}

/** Toggle a goal chip. */
export function toggleGoal(goals: readonly string[], g: string): string[] {
  const i = goals.indexOf(g);
  return i >= 0 ? goals.filter((_, k) => k !== i) : goals.concat([g]);
}

/** Move a goal from one place to another (the rank drag, and its Move up / Move down actions). */
export function moveGoal(goals: readonly string[], from: number, to: number): string[] {
  if (from < 0 || from >= goals.length) return goals.slice();
  const t = Math.max(0, Math.min(goals.length - 1, to));
  const out = goals.slice();
  const [g] = out.splice(from, 1);
  out.splice(t, 0, g);
  return out;
}

export interface PlanView {
  water: number;
  waterNote: 'fromWeight' | 'standard';
  catsHead: 'picked' | 'see';
}

/** The plan step: fills in the water goal the first time. */
export function planView(P: OnbAnswers): PlanView {
  const w = P.touched.water || calcWater(P.weight, P.activity);
  return {
    water: P.water || w,
    waterNote: P.touched.weight ? 'fromWeight' : 'standard',
    catsHead: P.aiPlan ? 'picked' : 'see',
  };
}

/** Plan stepper: clamp 500..6000. */
export function planWater(v: number): number {
  return Math.min(6000, Math.max(500, v));
}

/** Categories listed on the plan step (not gudlax; with an AI plan only water + picked). */
export function planCats(P: Pick<OnbAnswers, 'goals' | 'aiPlan'>): string[] {
  const show = visibleCats(P);
  return BASE_CAT_IDS.filter((id) => id !== 'gudlax' && (!P.aiPlan || id === 'water' || !!show[id]));
}

/** Whether a category's switch is on: the person's flip wins, else the plan's pick. */
export function catOn(P: Pick<OnbAnswers, 'goals' | 'aiPlan' | 'show'>, id: string): boolean {
  if (id === 'water') return true;
  const flip = P.show?.[id];
  return flip === undefined ? !!visibleCats(P)[id] : flip;
}

/** Slider ranges on the body step. */
export const BODY_RANGES = { age: [10, 90], height: [120, 220], weight: [30, 160] } as const;
export const NAME_MAX = 24;
export const EXTRA_MAX = 400;

/** The question sent to the AI (only after the person taps the AI card on the plan step). */
export function aiPlanPrompt(P: OnbAnswers): string {
  const goals =
    P.goals
      .map((g) => {
        const d = GOALS.filter((x) => x[0] === g)[0];
        return d ? d[2] : g;
      })
      .join(', ') || 'none picked';
  return (
    'A person is setting up a personal daily tracking diary. Choose which tracking categories suit THIS person only. ' +
    'Their goals, most important first: ' +
    goals +
    '. Age ' +
    P.age +
    ', height ' +
    P.height +
    ' cm, weight ' +
    P.weight +
    ' kg, activity: ' +
    P.activity +
    '. Wake ' +
    P.wake +
    ', bed ' +
    P.bed +
    '. ' +
    'In their own words: "' +
    (P.extra || 'nothing added').replace(/"/g, "'") +
    '". ' +
    'Ready-made categories you may keep (use these exact ids): food (meals and snacks), fibre (fibre supplements), stool (bowel movements), medicines (tablets, vitamins, supplements), symptoms (headache, gas, pain, anything off), sleep (sleep and wake times), weight (body weight). ' +
    'Rules: keep only categories that clearly fit what they said or their goals. Do NOT include stool, fibre or symptoms unless they asked about digestion, gut, stomach, constipation, pain or similar. Include medicines only if they mention tablets, vitamins, supplements or the medicines goal. Include sleep only for the sleep goal or if they mention sleep. Include weight only for gain or lose weight goals or if they mention it. Water and notes are always on, do not list them. ' +
    'Also suggest 0 to 4 extra custom categories that fit their own words (name 1 to 2 words, plus 3 to 6 lowercase keywords that would appear in diary lines for it, for example coffee, study, workout, mood). Do not repeat the ready-made ones. This is not medical advice.'
  );
}

const AI_KEEP_IDS = ['food', 'fibre', 'stool', 'medicines', 'symptoms', 'sleep', 'weight'] as const;

/** Read the AI answer (JSON text). Bad JSON -> no plan. */
export function parseAiPlan(raw: string): { aiPlan: Record<string, boolean> | null; aiCats: AiCat[] } {
  try {
    const j = JSON.parse(raw) as { keep?: unknown; categories?: unknown };
    if (!j || typeof j !== 'object') return { aiPlan: null, aiCats: [] };
    const keep = (Array.isArray(j.keep) ? j.keep : []).map((x) => String(x).toLowerCase());
    const plan: Record<string, boolean> = { food: false };
    AI_KEEP_IDS.forEach((id) => (plan[id] = keep.indexOf(id) >= 0));
    if (!AI_KEEP_IDS.some((id) => plan[id])) plan.food = true;
    const cats = (Array.isArray(j.categories) ? j.categories : []) as unknown[];
    const aiCats = cats
      .slice(0, 4)
      .filter((c): c is { name: unknown; keywords?: unknown } => !!c && typeof c === 'object' && !!(c as { name?: unknown }).name)
      .map((c) => ({
        name: String(c.name).slice(0, 24),
        keywords: (Array.isArray(c.keywords) ? c.keywords : []).map((k) => String(k).toLowerCase()).slice(0, 8),
      }));
    return { aiPlan: plan, aiCats };
  } catch {
    return { aiPlan: null, aiCats: [] };
  }
}

/** The AI request body (prompt + JSON answer schema, temperature 0.3), in the shape Parn's AI function takes. */
export function aiPlanRequest(P: OnbAnswers) {
  return {
    contents: [{ role: 'user', parts: [{ text: aiPlanPrompt(P) }] }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          keep: { type: 'ARRAY', items: { type: 'STRING' } },
          categories: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { name: { type: 'STRING' }, keywords: { type: 'ARRAY', items: { type: 'STRING' } } },
              required: ['name', 'keywords'],
            },
          },
        },
        required: ['keep', 'categories'],
      },
    },
  };
}
export const AI_PLAN_TIMEOUT_MS = 20000;

/** Start of the AI ask: the old AI picks are cleared. */
export function clearAiPlan(P: OnbAnswers): OnbAnswers {
  return { ...P, aiPlan: null, aiCats: [] };
}

/** End of the AI ask: read the answer (null = no answer). A good answer also clears the plan-step switches. */
export function withAiPlan(P: OnbAnswers, raw: string | null): OnbAnswers {
  const r = parseAiPlan(raw == null ? 'null' : raw);
  if (!r.aiPlan) return { ...P, aiPlan: null, aiCats: [] };
  return { ...P, aiPlan: r.aiPlan, aiCats: r.aiCats, show: {} };
}

/** What is kept on this phone only (never synced): body, goals, activity and the plan's categories. */
export interface OnbStored {
  goals: string[];
  height: number;
  weight: number;
  activity: string;
  extra: string;
  /** Category ids the plan turned on (water always). For a later categories store; Home does not read it yet. */
  cats: string[];
}

export interface OnbResult {
  /** Changes for Parn's profile (synced): the same fields the old onboarding filled. */
  profile: {
    name?: string;
    age: number;
    wake_time: string;
    sleep_time: string;
    daily_goal_ml: number;
    breakfast_time: string;
    lunch_time: string;
    dinner_time: string;
  };
  stored: OnbStored;
}

/** "Start tracking": DLN `finishOnboarding`, returning Parn's profile changes and the phone-only record. */
export function onbResult(P: OnbAnswers): OnbResult {
  const cats = BASE_CAT_IDS.filter((id) => id !== 'gudlax' && catOn(P, id));
  const name = P.name.trim().slice(0, NAME_MAX);
  return {
    profile: {
      ...(name ? { name } : {}),
      age: Math.round(P.age),
      wake_time: P.wake,
      sleep_time: P.bed,
      daily_goal_ml: planWater(P.water || calcWater(P.weight, P.activity)),
      breakfast_time: P.breakfast,
      lunch_time: P.lunch,
      dinner_time: P.dinner,
    },
    stored: {
      goals: P.goals.slice(),
      height: Math.round(P.height),
      weight: Math.round(P.weight),
      activity: P.activity,
      extra: P.extra.slice(0, EXTRA_MAX),
      cats,
    },
  };
}

/** Reads the phone-only record back; anything broken is dropped. */
export function readStored(raw: string | null): Partial<OnbStored> {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    if (!j || typeof j !== 'object') return {};
    const num = (v: unknown, r: readonly [number, number]) => (typeof v === 'number' && v >= r[0] && v <= r[1] ? v : undefined);
    const goalIds = GOALS.map((g) => g[0] as string);
    const out: Partial<OnbStored> = {};
    if (Array.isArray(j.goals)) out.goals = j.goals.filter((g): g is string => typeof g === 'string' && goalIds.includes(g));
    const h = num(j.height, BODY_RANGES.height);
    if (h !== undefined) out.height = h;
    const w = num(j.weight, BODY_RANGES.weight);
    if (w !== undefined) out.weight = w;
    if (typeof j.activity === 'string' && ACTIVITY.some((a) => a[0] === j.activity)) out.activity = j.activity;
    if (typeof j.extra === 'string') out.extra = j.extra.slice(0, EXTRA_MAX);
    if (Array.isArray(j.cats)) out.cats = j.cats.filter((c): c is string => typeof c === 'string');
    return out;
  } catch {
    return {};
  }
}

/** A half-done first run, kept so the app can resume it after a restart. */
export interface OnbDraft {
  P: OnbAnswers;
  stepId: ParnStep;
  privacyRead: boolean;
}

const STEP_IDS: readonly ParnStep[] = ['language', 'privacy', 'notify', ...ONB_STEPS];

export function readDraft(raw: string | null): OnbDraft | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<OnbDraft>;
    if (!j || typeof j !== 'object' || !j.P || typeof j.P !== 'object') return null;
    if (!STEP_IDS.includes(j.stepId as ParnStep)) return null;
    const base = onbDefaults({});
    const p = j.P as Partial<OnbAnswers>;
    const P: OnbAnswers = {
      ...base,
      ...p,
      goals: Array.isArray(p.goals) ? p.goals.filter((g) => typeof g === 'string') : [],
      aiCats: Array.isArray(p.aiCats) ? p.aiCats : [],
      touched: p.touched && typeof p.touched === 'object' ? p.touched : {},
    };
    return { P, stepId: j.stepId as ParnStep, privacyRead: !!j.privacyRead };
  } catch {
    return null;
  }
}

/** Rhythm check, like Settings: wake and bed must differ. */
export function rhythmError(P: Pick<OnbAnswers, 'wake' | 'bed'>): 'sameTimes' | null {
  return P.wake === P.bed ? 'sameTimes' : null;
}
