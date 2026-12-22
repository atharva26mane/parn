// One chat turn: what the user typed in, one answer out (words and maybe cards). Nothing is saved here.
// Order, as in Daily Log: "yes" about waiting cards, then the change reader, then the log reader, and
// only then the AI (when it is on). Every AI answer is checked before a card is shown.
import type { ToneId } from '../dln/ai/tone';
import { saveOp, type SaveOp } from '../home/cardSave';
import { formatTime } from '../lib/water';
import { isRefusal, normalizeAction, planAction, type Planned, type PlanResult, type Refusal } from '../logic/ai/actions';
import { cardTimesOk, checkChatOut, type AiChatOut } from '../logic/ai/check';
import { localCommand } from '../logic/ai/localCommand';
import { localParse, stripMealBits, type NotSureWhy } from '../logic/localParse';
import { findTimes } from '../logic/time';
import { detectMealLink } from '../reminders/mealLink';
import { extractWaterMl } from '../logic/waterParse';
import { parnCheck } from './checks';
import { callAi, type Invoke } from './client';
import { chatContents, chatNeeds, chatSchema, chatSystem, type HistoryItem } from './prompt';
import { atOf, CHAT_CATEGORIES, realIds, type ChatState } from './state';
import { looksLikeComplaint, understandFix, type FixOutcome } from './fix';
import { bottleChat, type OpenBottle } from '../logic/bottle';
import { planClean } from '../dln/plans/plans';
import { newNotes } from '../db/aiMemory';

export type CardStatus = 'pending' | 'added' | 'skipped' | 'undone' | 'refused' | 'replaced';
/** `tomorrow`: a one-time reminder whose time today had gone, moved to tomorrow by "Set for tomorrow". */
export type Proposal = ({ kind: 'save'; op: SaveOp } | { kind: 'change'; planned: Planned; raw: { name: string; args: Record<string, unknown> } }) & { status: CardStatus; note?: Refusal; tomorrow?: boolean };

/** Words the app wrote itself are an i18n key; words from the AI are kept as they are. */
export type Say = { key: string; params?: Record<string, string | number> };
export type AiMsg = {
  role: 'ai';
  text?: string;
  say?: Say[];
  proposals?: Proposal[];
  open?: 'water' | 'settings';
  /** true when no AI was asked: the line is not sent back to the AI later. */
  local?: boolean;
  debug?: string;
};
/** `replacePending`: the waiting cards were changed by a correction; the new cards take their place. */
export type TurnResult = { msg: AiMsg; addPending?: boolean; replacePending?: boolean };

export type TurnContext = {
  state: ChatState;
  history: HistoryItem[];
  aiOn: boolean;
  invoke?: Invoke;
  now: Date;
  hasPending: boolean;
  /** Settings → AI → Personality. */
  tone?: ToneId;
  /** The last answer's save cards that still wait for Add: a correction changes these. */
  pending?: SaveOp[];
  /** The user's earlier messages, oldest first. */
  earlier?: string[];
  /** Questions the chat asked in its last few answers ('what', 'meal'), so one is not asked twice. */
  asked?: string[];
  /** Plan mode (the Plan chip): the AI plans a big goal; the phone's own log reader stays out of the way. */
  planMode?: boolean;
};

/**
 * The bottle answers first (Daily Log Next `bottleChat`): "started my bottle" or "finished my bottle" make one card.
 * Finishing logs only what is not logged yet, so water is never counted twice. Null when the text is not about it.
 */
export function fromBottle(text: string, s: ChatState): TurnResult | null {
  const size = s.snapshot.units.bottle ?? 0;
  const open = s.snapshot.bottleOpen ? ({ start: 0, size } as OpenBottle) : null;
  const r = bottleChat(text, { size, open });
  if (!r) return null;
  if (r.reply === 'needSize') return local([{ key: 'ai.bottle.needSize' }], 'bottle: no size');
  if (r.reply === 'alreadyOpen') return local([{ key: 'ai.bottle.alreadyOpen' }], 'bottle: already open');
  const op: SaveOp = r.reply === 'started' ? { table: 'bottle', act: 'start', size: r.size } : { table: 'bottle', act: 'finish', ml: r.act.ml };
  return { msg: { role: 'ai', say: [{ key: r.reply === 'started' ? 'ai.bottle.start' : 'ai.bottle.finish' }], proposals: [{ kind: 'save', op, status: 'pending' }], local: true, debug: 'bottle words, no AI call' } };
}

/** A correction about the waiting cards, as the chat's answer. */
export function fromFix(f: FixOutcome): TurnResult {
  if (f.kind === 'ask') return local([{ key: f.ask === 'meal' ? 'ai.fix.askMeal' : 'ai.fix.askWhat' }], `fix: ask ${f.ask}`);
  if (f.kind === 'kept') return local([{ key: 'ai.fix.kept' }], 'fix: kept');
  if (f.kind === 'already') return local([{ key: `ai.fix.already.${f.meal}`, params: { time: f.time } }], 'fix: already');
  const say: Say[] = [];
  if (f.meal) say.push({ key: `ai.fix.toMeal.${f.meal}` });
  if (f.count !== undefined) say.push({ key: 'ai.fix.count', params: { count: f.count } });
  if (f.time) say.push({ key: 'ai.fix.time', params: { time: f.time } });
  say.push({ key: 'ai.fix.tapAdd' });
  return { msg: { role: 'ai', say, proposals: f.ops.map((op) => ({ kind: 'save', op, status: 'pending' })), local: true, debug: 'fix: changed waiting cards' }, replacePending: true };
}

const YES_RE = /^(yes|yeah|yep|ok|okay|add it|add|confirm|haan|ha|kar do)[.! ]*$/i;

const local = (say: Say[], debug: string, extra: Partial<AiMsg> = {}): TurnResult => ({ msg: { role: 'ai', say, local: true, debug, ...extra } });

/** The changes the plans add up to: cards for what can be done, reasons for what cannot. */
function changeCards(plans: { plan: PlanResult; raw: { name: string; args: Record<string, unknown> } }[], s: ChatState): { cards: Proposal[]; refused: Refusal[] } {
  const cards: Proposal[] = [];
  const refused: Refusal[] = [];
  for (const { plan, raw } of plans) {
    if (isRefusal(plan)) { refused.push(plan); continue; }
    const no = parnCheck(plan, s);
    if (no) refused.push(no);
    else cards.push({ kind: 'change', planned: plan, raw, status: 'pending' });
  }
  return { cards, refused };
}

const uniq = (r: Refusal[]) => r.filter((x, i) => r.findIndex((y) => y.err === x.err) === i);
const refusalSays = (r: Refusal[]): Say[] => uniq(r).map((x) => ({ key: `ai.refuse.${x.err}`, params: x.params }));

function fromCommand(text: string, s: ChatState): TurnResult | null {
  const r = localCommand(text, s.snapshot, s.today, s.yesterday);
  if (!r) return null;
  if ('ask' in r) {
    if (r.ask === 'whichEntry') return local([{ key: 'ai.ask.whichEntry', params: { list: r.options.map((o) => `${o.time} ${o.text}`).join(', ') } }], 'local command: which entry');
    if (r.ask === 'onOrOff') return local([{ key: 'ai.ask.onOrOff' }], 'local command: on or off');
    return local([{ key: 'ai.ask.time' }], 'local command: time');
  }
  // localCommand ran planAction already; the raw form is kept so the card can be checked again before Apply.
  const plans = r.plans.map((plan) => ({ plan, raw: isRefusal(plan) ? { name: '', args: {} } : { name: plan.action, args: plan.args } }));
  const { cards, refused } = changeCards(plans, s);
  if (!cards.length) return local([{ key: 'ai.local.nothingChanged' }, ...refusalSays(refused)], 'local command, refused');
  return { msg: { role: 'ai', say: [{ key: cards.length === 1 ? 'ai.local.changeOne' : 'ai.local.changeMany' }, ...refusalSays(refused)], proposals: cards, local: true, debug: 'local command, no AI call' } };
}

function fromReader(text: string, s: ChatState, now: Date): TurnResult | { why: NotSureWhy } {
  const r = localParse(text, { today: s.today, units: s.snapshot.units, now });
  if (!r.sure) return { why: r.why };
  const cards: Proposal[] = r.items.map((c) => ({ kind: 'save', op: saveOp(c, now), status: 'pending' }));
  return { msg: { role: 'ai', say: [{ key: cards.length === 1 ? 'ai.local.saveOne' : 'ai.local.saveMany' }], proposals: cards, local: true, debug: 'local reader, no AI call' } };
}

const HHMM = /^\d{1,2}:\d{2}$/;
const pad = (t: string) => (HHMM.test(t) ? t.padStart(5, '0') : '');

/** Turns a checked AI answer into cards. */
export function cardsFromAi(out: AiChatOut & { open?: string }, userText: string, s: ChatState, now: Date, entries: { text: string; category: string; time?: string | null; day?: string }[]): TurnResult {
  const nowHHMM = formatTime(now);
  const debug = 'AI';
  const saves: Proposal[] = [];
  const times: { time?: string | null }[] = [];
  for (const e of entries) {
    // The person's complaint about the app is never saved as food or any other log.
    if (looksLikeComplaint(e.text, userText)) continue;
    const time = pad(e.time ?? '');
    times.push({ time });
    const card = { kind: 'entry' as const, cat: e.category, text: e.text, time: time || null, ...(e.category === 'water' ? { ml: extractWaterMl(e.text) } : {}) };
    const op = saveOp(card, now);
    if (e.day === 'yesterday' && 'at' in op) op.at = atOf(s.yesterday, time || nowHHMM);
    saves.push({ kind: 'save', op, status: 'pending' });
  }
  for (const t of out.todos ?? []) {
    if (!t.text?.trim()) continue;
    saves.push({ kind: 'save', op: saveOp({ kind: 'todo', text: t.text.trim().slice(0, 120), when: (t.when ?? 'today') as 'today', time: '' }, now), status: 'pending' });
  }
  const plans: { plan: PlanResult; raw: { name: string; args: Record<string, unknown> } }[] = [];
  for (const r of (out.reminders ?? []) as { label: string; time?: string; repeat?: string; replaces?: string; remove?: boolean }[]) {
    if (!r.label?.trim()) continue;
    const time = pad(r.time ?? '');
    const old = r.replaces?.trim() ? s.reminders.find((x) => x.title.toLowerCase() === r.replaces!.trim().toLowerCase()) : undefined;
    if (r.replaces?.trim() && !old) { plans.push({ plan: { err: 'notFound' }, raw: { name: '', args: {} } }); continue; }
    if (old) {
      const raw = r.remove ? { name: 'reminder_delete', args: { id: old.id } } : { name: 'reminder_edit', args: { id: old.id, label: r.label.trim(), ...(time ? { time } : {}), ...(r.repeat === 'daily' ? { repeat: 'daily' } : {}) } };
      plans.push({ plan: planAction(raw, s.snapshot), raw });
      if (!r.remove) times.push({ time });
      continue;
    }
    // "After lunch" with no clock time in the person's own words ties the reminder to the meal, even if the AI guessed a time.
    const link = findTimes(userText).length ? null : detectMealLink(userText, now) ?? detectMealLink(r.label, now);
    if (link) {
      saves.push({ kind: 'save', op: { table: 'reminder', title: stripMealBits(r.label.trim()).slice(0, 40) || r.label.trim().slice(0, 40), time: '', repeat: r.repeat === 'daily' ? 'daily' : 'once', link }, status: 'pending' });
      continue;
    }
    if (!time) return local([{ key: 'ai.ask.time' }], 'reminder with no time');
    times.push({ time });
    saves.push({ kind: 'save', op: { table: 'reminder', title: r.label.trim().slice(0, 40), time, repeat: r.repeat === 'daily' ? 'daily' : 'once' }, status: 'pending' });
  }
  for (const a of out.actions ?? []) {
    const n = normalizeAction(a);
    const raw = { name: n.name, args: realIds(n.args, s.ids) };
    plans.push({ plan: planAction(raw, s.snapshot), raw });
  }
  const { cards, refused } = changeCards(plans, s);
  for (const c of cards) if (c.kind === 'change') for (const t of c.planned.times) times.push({ time: t });
  if (!cardTimesOk(out.reply, userText, times, nowHHMM)) return local([{ key: 'ai.ask.time' }], `time check failed: ${times.map((t) => t.time || 'none').join(',')}`);

  // "remember": short lasting facts, shown as one card; kept only after Add (Parn rule 3).
  const notes = newNotes(s.memory, (out as { remember?: unknown }).remember);
  if (notes.length) saves.push({ kind: 'save', op: { table: 'memory', notes }, status: 'pending' });
  // "plan": one plan for a big goal, cleaned by Daily Log Next's rules (2 to 10 steps); kept only after Add.
  const plan = planClean((out as { plan?: unknown }).plan);
  if (plan) saves.push({ kind: 'save', op: { table: 'plan', plan }, status: 'pending' });
  const all = [...saves, ...cards];
  const open = out.open === 'water' || out.open === 'settings' ? out.open : undefined;
  if (!all.length && refused.length) return local([{ key: 'ai.local.nothingChanged' }, ...refusalSays(refused)], `${debug}: refused`);
  return { msg: { role: 'ai', text: out.reply, say: refused.length ? refusalSays(refused) : undefined, proposals: all.length ? all : undefined, open, debug } };
}

export async function runTurn(text: string, ctx: TurnContext): Promise<TurnResult> {
  const { state: s, now } = ctx;
  if (YES_RE.test(text.trim()) && ctx.hasPending) return { msg: { role: 'ai', say: [{ key: 'ai.local.added' }], local: true, debug: 'yes, no AI call' }, addPending: true };
  const bottle = fromBottle(text, s);
  if (bottle) return bottle;
  // "sorry 11 am", "not lunch but snack", "you are adding it as Lunch": change the waiting cards, add nothing new.
  const fix = ctx.pending?.length ? understandFix(text, ctx.pending, ctx.earlier ?? [], ctx.asked ?? [], now) : null;
  if (fix) return fromFix(fix);
  // In plan mode with the AI on, a goal like "drink 3 litres a day for a month" goes to the AI, not to the log reader.
  const planning = !!ctx.planMode && ctx.aiOn && !!ctx.invoke;
  if (!planning) {
    const cmd = fromCommand(text, s);
    if (cmd) return cmd;
    const read = fromReader(text, s, now);
    if ('msg' in read) return read;
    if (!ctx.aiOn || !ctx.invoke) return local([{ key: `add.notSure.${read.why}` }, { key: 'ai.offHint' }], `AI off, reader: ${read.why}`);
  }
  if (!ctx.invoke) return local([{ key: 'ai.offHint' }], 'AI off');

  const users = [...ctx.history.filter((m) => m.role === 'user').map((m) => m.text), text];
  const need = chatNeeds(users);
  if (ctx.planMode) need.plan = true;
  const answer = await callAi(ctx.invoke, {
    systemInstruction: { parts: [{ text: chatSystem(s, need, now, formatTime(now), ctx.tone, ctx.planMode) }] },
    contents: chatContents([...ctx.history, { role: 'user', text }]),
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: chatSchema(need) },
  });
  if ('why' in answer) return local([{ key: `ai.errors.${answer.why}` }], `AI failed: ${answer.why} ${answer.detail}`);
  let out: unknown;
  try {
    out = JSON.parse(answer.text);
  } catch {
    return local([{ key: 'ai.errors.shape' }], `not JSON: ${answer.text.slice(0, 80)}`);
  }
  const chk = checkChatOut(out, text, CHAT_CATEGORIES.map((c) => c.id), s.snapshot.units);
  if ('bad' in chk) return local([{ key: 'ai.errors.shape' }], chk.debug);
  if ('ask' in chk) return local([{ key: `ai.ask.${chk.ask}` }], chk.debug);
  const o = out as AiChatOut & { open?: string };
  if (o.action === 'add_pending') return { msg: { role: 'ai', text: o.reply, debug: 'AI: add pending' }, addPending: true };
  const rawEntries = ((o.entries ?? []) as { text: string; category: string; time?: string | null; day?: string }[]).filter((e) => e.text?.trim());
  const entries = chk.entries.map((e, i) => ({ ...e, day: rawEntries[i]?.day }));
  return cardsFromAi(o, text, s, now, entries);
}
