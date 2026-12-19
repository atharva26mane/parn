// Plans (big goals). Ports from the plans block (index.html ~8268-8445): `jd`, `diff`, `okDate`, `nice`, `uid`,
// `todoOf`, `sd`, `prog`, `active`, `window.__planClean`, `window.__planAdd`, `window.__planCtx`,
// `window.__propLabelPlan`, `strip`, `card`, and the sheet actions (create, tick, to-do, delete step, add step, delete plan).
import type { Plan, PlanStep } from '../storage/types';
import { getTodayKey } from '../time/day';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A step as stored; `todoId` may be '' after un-ticking (old code). */
export type Step = Omit<PlanStep, 'todoId'> & { todoId?: string };
export type PlanItem = Omit<Plan, 'steps'> & { steps: Step[] };
/** Output of planClean (a plan proposal, not stored as is). */
export interface CleanPlan {
  title: string;
  why: string;
  how: string;
  due: string;
  replaces: string;
  steps: Step[];
}
/** The smallest to-do shape plans read. */
export interface PlanTodo {
  id: string;
  done?: boolean;
}
/** `window.__todoAdd(text, when, time, due)`; returns the new to-do or null. */
export type TodoAddFn = (text: string, when: string, time: string, due: string) => { id: string } | null;

function jd(k: string): Date {
  const p = k.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 12);
}
/** Whole days from a to b. */
export function planDiff(a: string, b: string): number {
  return Math.round((jd(b).getTime() - jd(a).getTime()) / 864e5);
}
export function okDate(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(jd(d).getTime());
}
/** "today", "tomorrow", "yesterday", a weekday (2-6 days ahead) or "12 Dec"; "" for a bad date. */
export function planNice(d: unknown, now: Date = new Date()): string {
  if (!okDate(d)) return '';
  const n = planDiff(getTodayKey(now), d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return DAYN[jd(d).getDay()];
  const x = jd(d);
  return x.getDate() + ' ' + MON[x.getMonth()];
}
/** Old `uid`: base-36 time + 4 random letters. */
export function planUid(nowMs: number = Date.now(), rand: () => number = Math.random): string {
  return nowMs.toString(36) + rand().toString(36).slice(2, 6);
}

export function todoOf(st: Step, todos: readonly PlanTodo[] | undefined): PlanTodo | null {
  return st.todoId ? (todos || []).filter((t) => t && t.id === st.todoId)[0] || null : null;
}
/**
 * Is the step done? A step whose to-do was ticked counts as done.
 * Old `sd`: it also SETS st.done = true in that case (reading progress changes the plan); kept as-is.
 */
export function stepDone(st: Step, todos: readonly PlanTodo[] | undefined): boolean {
  if (st.done) return true;
  const t = todoOf(st, todos);
  if (t && t.done) {
    st.done = true;
    return true;
  }
  return false;
}
export function progress(p: PlanItem, todos: readonly PlanTodo[] | undefined): { n: number; d: number; pct: number } {
  const n = p.steps.length;
  const d = p.steps.filter((s) => stepDone(s, todos)).length;
  return { n, d, pct: n ? Math.round((100 * d) / n) : 0 };
}
export function activePlans(plans: readonly PlanItem[]): PlanItem[] {
  return plans.filter((p) => !p.doneAt);
}
function nextStep(p: PlanItem, todos: readonly PlanTodo[] | undefined): Step | undefined {
  return p.steps.filter((x) => !stepDone(x, todos))[0];
}

/** A clean plan from AI output or the form: 2-10 steps; title 60, why 160, how 320, step text 100. Null when unusable. */
export function planClean(o: unknown, newId: () => string = () => planUid()): CleanPlan | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (typeof r.title !== 'string' || !r.title.trim()) return null;
  const steps = (Array.isArray(r.steps) ? r.steps : [])
    .filter((x): x is { text: string; due?: unknown } => !!x && typeof x.text === 'string' && !!x.text.trim())
    .slice(0, 10)
    .map((x) => ({ id: newId(), text: x.text.trim().slice(0, 100), due: okDate(x.due) ? x.due : '', done: false }));
  if (steps.length < 2) return null;
  return {
    title: r.title.trim().slice(0, 60),
    why: String(r.why || '')
      .trim()
      .slice(0, 160),
    how: String(r.how || '')
      .trim()
      .slice(0, 320),
    due: okDate(r.due) ? r.due : '',
    replaces: String(r.replaces || '').trim(),
    steps,
  };
}

export interface PlanCtx {
  now: Date;
  todos?: readonly PlanTodo[];
  newId?: () => string;
  /** adds to-dos for steps due today or tomorrow */
  todoAdd?: TodoAddFn;
}

export interface PlanAddResult {
  plans: PlanItem[];
  plan: PlanItem;
  /** steps that went into the to-dos */
  added: number;
  toast: string;
}

/**
 * `window.__planAdd`. `replaces` (same title, any case) merges into that plan and keeps done / to-do links of steps
 * with the same text. Max 12 plans (the oldest at the end are dropped). Steps due today or tomorrow become to-dos.
 */
export function planAdd(plans: readonly PlanItem[] | undefined, o: unknown, c: PlanCtx): PlanAddResult | null {
  const uid = c.newId || (() => planUid(c.now.getTime()));
  let cp: CleanPlan | null = planClean(o, uid);
  if (!cp) {
    // OLD-BUG: when cleaning fails (fewer than 2 steps, ...) the raw object is used as is, with no limits.
    const r = o as Record<string, unknown> | null;
    cp = r && r.title && Array.isArray(r.steps) ? (r as unknown as CleanPlan) : null;
    if (!cp) return null;
  }
  const c2 = cp;
  const list = (plans || []).map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s })) }));
  const ex = c2.replaces ? list.filter((p) => p.title.toLowerCase() === c2.replaces.toLowerCase())[0] : null;
  let pl: PlanItem;
  if (ex) {
    const keep: Record<string, Step> = {};
    ex.steps.forEach((st) => {
      keep[st.text.toLowerCase()] = st;
    });
    ex.steps = c2.steps.map((st) => {
      const k = keep[st.text.toLowerCase()];
      return k ? Object.assign(st, { id: k.id, done: k.done, todoId: k.todoId }) : st;
    });
    ex.title = c2.title;
    ex.why = c2.why || ex.why;
    ex.how = c2.how || ex.how;
    ex.due = c2.due || ex.due;
    ex.doneAt = 0;
    pl = ex;
  } else {
    pl = {
      id: uid(),
      title: c2.title,
      why: c2.why,
      how: c2.how,
      due: c2.due,
      steps: c2.steps,
      created: c.now.getTime(),
      doneAt: 0,
    };
    list.unshift(pl);
    if (list.length > 12) list.length = 12;
  }
  let n = 0;
  const today = getTodayKey(c.now);
  pl.steps.forEach((st) => {
    if (!st.todoId && !st.done && st.due && planDiff(today, st.due) <= 1 && planDiff(today, st.due) >= 0 && c.todoAdd) {
      const t = c.todoAdd(st.text, 'today', '', st.due);
      if (t) {
        st.todoId = t.id;
        n++;
      }
    }
  });
  return {
    plans: list,
    plan: pl,
    added: n,
    toast: 'Plan added' + (n ? ' and ' + n + (n === 1 ? ' step' : ' steps') + ' in your to-dos' : ''),
  };
}

/** `window.__planCtx`: the active plans as lines for the AI. */
export function planCtx(plans: readonly PlanItem[] | undefined, todos?: readonly PlanTodo[]): string {
  const a = activePlans(plans || []);
  if (!a.length) return 'PLANS: (none)';
  return (
    'PLANS:\n' +
    a
      .map((p) => {
        const g = progress(p, todos);
        return (
          '- "' +
          p.title +
          '" ' +
          g.d +
          '/' +
          g.n +
          ' steps done' +
          (p.due ? ', goal date ' + p.due : '') +
          '. Next: ' +
          ((nextStep(p, todos) || { text: '' }).text || 'all done')
        );
      })
      .join('\n')
  );
}

/** `window.__propLabelPlan`: label of a plan proposal card. */
export function propLabelPlan(
  p: { plan?: { steps: unknown[]; due?: string; replaces?: string } | null },
  now: Date = new Date(),
): string {
  const n = p.plan ? p.plan.steps.length : 0;
  return (
    'Plan · ' +
    n +
    ' steps' +
    (p.plan && p.plan.due ? ' · by ' + planNice(p.plan.due, now) : '') +
    (p.plan && p.plan.replaces ? ' · changes "' + p.plan.replaces + '"' : '')
  );
}

/** The Plans strip on Home. Null on a past day (hidden). */
export function planStrip(
  plans: readonly PlanItem[] | undefined,
  todos: readonly PlanTodo[] | undefined,
  pastDay = false,
): { title: string; sub: string } | null {
  if (pastDay) return null;
  const list = plans || [];
  const a = activePlans(list);
  if (!a.length)
    return { title: 'Plans', sub: list.length ? 'All plans done. Start a new goal' : 'Plan a big goal with the AI' };
  const p = a[0];
  const g = progress(p, todos);
  const nx = nextStep(p, todos);
  return {
    title: a.length === 1 ? p.title + ' · ' + g.pct + '%' : a.length + ' plans · ' + p.title + ' ' + g.pct + '%',
    sub: nx ? 'Next: ' + nx.text : 'Every step is done',
  };
}

/** The small line of a plan card in the list: "2 of 5 steps · goal tomorrow · Next: ...". */
export function planCardLine(p: PlanItem, todos: readonly PlanTodo[] | undefined, now: Date = new Date()): string {
  const g = progress(p, todos);
  const nx = nextStep(p, todos);
  return (
    g.d + ' of ' + g.n + ' steps' + (p.due ? ' · goal ' + planNice(p.due, now) : '') + (nx ? ' · Next: ' + nx.text : '')
  );
}

/** "Write my own" form: title of 2+ characters. */
export function createPlan(
  plans: readonly PlanItem[] | undefined,
  title: string,
  due: string,
  now: Date,
  newId: () => string = () => planUid(now.getTime()),
): { ok: false; toast: 'Give the plan a name' } | { ok: true; plans: PlanItem[]; plan: PlanItem } {
  const ti = title.trim();
  if (ti.length < 2) return { ok: false, toast: 'Give the plan a name' };
  const np: PlanItem = {
    id: newId(),
    title: ti.slice(0, 60),
    why: '',
    how: '',
    due: okDate(due) ? due : '',
    steps: [],
    created: now.getTime(),
    doneAt: 0,
  };
  return { ok: true, plans: [np].concat(plans || []), plan: np };
}

/** Tick / un-tick a step. Un-ticking a step whose to-do is done unlinks the to-do. Mutates `p`. */
export function toggleStep(
  p: PlanItem,
  stepId: string,
  todos: readonly PlanTodo[] | undefined,
  now: Date,
): { toast: string | null } {
  const st = p.steps.filter((x) => x.id === stepId)[0];
  if (!st) return { toast: null };
  st.done = !stepDone(st, todos) ? true : false;
  if (!st.done) {
    const td = todoOf(st, todos);
    if (td && td.done) st.todoId = '';
  }
  const g = progress(p, todos);
  let toast: string | null = null;
  if (g.n && g.d === g.n && !p.doneAt) {
    p.doneAt = now.getTime();
    toast = 'Plan complete. Well done';
  } else if (g.d < g.n) p.doneAt = 0;
  return { toast };
}

/** The "To-do" button of a step: due day = the step's due day if not past, else today. Mutates the step. */
export function stepToTodo(st: Step, now: Date, todoAdd: TodoAddFn): { toast: string } | null {
  const today = getTodayKey(now);
  const due = st.due && planDiff(today, st.due) >= 0 ? st.due : today;
  const tt = todoAdd(st.text, 'today', '', due);
  if (!tt) return null;
  st.todoId = tt.id;
  return { toast: 'Added to your to-dos for ' + planNice(due, now) };
}

/** "Add a step" (max 100). Opens the plan again. Mutates `p`. */
export function addStep(p: PlanItem, text: string, newId: () => string = () => planUid()): boolean {
  const v = text.trim();
  if (!v) return false;
  p.steps.push({ id: newId(), text: v.slice(0, 100), due: '', done: false });
  p.doneAt = 0;
  return true;
}

export function deleteStep(p: PlanItem, stepId: string): void {
  p.steps = p.steps.filter((x) => x.id !== stepId);
}

/** Second tap on "Delete plan" (the first arms it for 3 s). */
export function deletePlan(plans: readonly PlanItem[], id: string): { plans: PlanItem[]; toast: 'Plan deleted' } {
  return { plans: plans.filter((x) => x.id !== id), toast: 'Plan deleted' };
}
export const DELETE_ARM_MS = 3000;

/** Text put into the chat for "Adjust with AI". */
export function adjustPrompt(p: PlanItem): string {
  return 'Change my plan "' + p.title + '": ';
}
