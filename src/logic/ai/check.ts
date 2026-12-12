// Checks every AI answer before any card is shown. Ported from Daily Log (checkChatOut, cardTimesOk, aiFriendly).
// Anything the code can work out (times, water ml) is checked against what the user typed.
import { timesMatch, replyTimes } from '../time';
import { extractWaterMl, parseWaterAmount, DEFAULT_UNITS, type WaterUnits, type WaterWhy } from '../waterParse';
import { toMinutes } from '../dates';

/** Why an AI call failed. The UI turns each into one plain sentence. */
export type AiFailure = 'busy' | 'offline' | 'slow' | 'shape' | 'unsure' | 'notallowed' | 'auth' | 'key' | 'nokey' | 'other';

/** i18n key for a failure, under "ai.errors". */
export function aiFailureKey(why: string | null | undefined): AiFailure {
  const known: AiFailure[] = ['busy', 'offline', 'slow', 'shape', 'unsure', 'notallowed', 'auth', 'key', 'nokey'];
  return (known as string[]).includes(String(why)) ? (why as AiFailure) : 'other';
}

export type AiEntry = { text: string; category: string; time?: string | null };
export type AiChatOut = {
  reply: string;
  entries?: AiEntry[];
  todos?: { text: string; when?: string; time?: string }[];
  reminders?: { label: string; time?: string; repeat?: string }[];
  action?: 'propose' | 'add_pending' | 'none';
  actions?: { name: string; args?: Record<string, unknown> }[];
};

export type CheckAsk = 'category' | 'time' | 'water';
export type CheckResult =
  | { bad: true; debug: string }
  | { ask: CheckAsk; waterWhy?: WaterWhy; subject?: string; debug: string }
  | { ok: true; entries: AiEntry[] };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function checkChatOut(
  out: unknown,
  userText: string,
  visibleCategoryIds: string[],
  units: WaterUnits = DEFAULT_UNITS,
): CheckResult {
  const bad = (d: string): CheckResult => ({ bad: true, debug: `wrong shape: ${d}` });
  if (!isObj(out)) return bad('not an object');
  const o = out as Record<string, unknown>;
  if (typeof o.reply !== 'string' || !o.reply.trim() || o.reply.length > 1500) return bad('reply');
  for (const k of ['entries', 'todos', 'reminders']) {
    const v = o[k];
    if (v != null && (!Array.isArray(v) || v.length > 10)) return bad(k);
  }
  if (o.action != null && !['propose', 'add_pending', 'none'].includes(o.action as string)) return bad('action');
  const rawEntries = (o.entries as unknown[] | undefined) ?? [];
  for (const e of rawEntries) {
    if (!isObj(e) || typeof e.text !== 'string' || typeof e.category !== 'string' || e.text.length > 300) return bad('entry');
    if (e.time != null && typeof e.time !== 'string') return bad('entry time');
  }
  const acts = o.actions;
  if (
    acts != null &&
    (!Array.isArray(acts) ||
      acts.length > 8 ||
      acts.some((a) => !isObj(a) || typeof a.name !== 'string' || (a.args != null && !isObj(a.args))))
  )
    return bad('actions');
  for (const e of (o.todos as unknown[] | undefined) ?? []) if (!isObj(e) || typeof e.text !== 'string') return bad('to-do');
  for (const e of (o.reminders as unknown[] | undefined) ?? []) if (!isObj(e) || typeof e.label !== 'string') return bad('reminder');
  if (o.action === 'add_pending') return { ok: true, entries: [] };

  const entries = (rawEntries as AiEntry[])
    .filter((e) => e.text.trim())
    .map((e) => ({ ...e, text: e.text.trim() }));
  for (const e of entries) {
    if (!visibleCategoryIds.includes(e.category))
      return { ask: 'category', subject: e.text.slice(0, 40), debug: `unknown category "${String(e.category).slice(0, 30)}"` };
    if (e.time && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(e.time)) return { ask: 'time', debug: `bad time "${e.time}"` };
  }
  const waters = entries.filter((e) => e.category === 'water');
  for (const e of waters) {
    const w = parseWaterAmount(e.text, units);
    if (!w.ok) return { ask: 'water', waterWhy: w.why, debug: `water "${e.text.slice(0, 40)}" -> ${w.why || 'bad'}` };
    if (extractWaterMl(e.text) !== w.ml) e.text = `water ${w.ml}ml`;
  }
  if (waters.length === 1) {
    const uw = parseWaterAmount(userText, units);
    if (uw.why === 'none' || (uw.ok && uw.ml !== extractWaterMl(waters[0].text)))
      return { ask: 'water', waterWhy: 'none', debug: `water amount does not match (${uw.ml || 'none'} vs ${extractWaterMl(waters[0].text)})` };
  }
  return { ok: true, entries };
}

/**
 * Do the cards' times agree with both what the user typed and what the AI wrote?
 * A card time within 15 minutes of now is fine (the user said "now" or nothing).
 */
export function cardTimesOk(reply: string, userText: string, cards: { time?: string | null }[], nowHHMM: string): boolean {
  const ut = replyTimes(userText);
  const near = (t: string) => Math.abs(toMinutes(t) - toMinutes(nowHHMM)) <= 15;
  const userOk = !ut.length || cards.every((c) => !c.time || ut.includes(c.time) || near(c.time));
  return userOk && timesMatch(reply, cards);
}
