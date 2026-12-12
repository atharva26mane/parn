// Common change requests understood with no AI call ("set wake time to 6:30", "delete the last rice").
// Ported from Daily Log (localCommand, resolveEntries). Anything unclear returns null and goes to the AI.
import { planAction, isRefusal, TIME_FIELDS, type PlanResult, type StateSnapshot } from './actions';
import { timeNear } from '../time';
import { dayMinutes } from '../checkinSlots';

const STOPW = new Set([
  'my', 'the', 'that', 'this', 'last', 'latest', 'recent', 'recently', 'entry', 'entries', 'log', 'logs', 'logged', 'line',
  'item', 'just', 'one', 'time', 'from', 'for', 'today', 'yesterday', 'please', 'and', 'with', 'was', 'added', 'add', 'wrong',
  'previous', 'newest', 'first', 'of', 'to', 'in', 'at', 'on', 'did', 'had', 'have', 'which', 'what',
]);

type Log = StateSnapshot['logs'][number] & { createdAt?: number };

/** The entries a phrase could mean, oldest first, from today and yesterday. */
export function resolveEntries(phrase: string, logs: Log[], today: string, yesterday: string, catNames: Record<string, string> = {}) {
  const p = String(phrase).toLowerCase();
  const wantLast = /\b(last|latest|recent|recently|just|previous|newest)\b/.test(p);
  const days = /\byesterday\b/.test(p) ? [yesterday] : /\btoday\b/.test(p) ? [today] : [today, yesterday];
  const toks = (p.match(/[a-z0-9]+/g) || []).filter((w) => w.length >= 3 && !STOPW.has(w));
  const cands = logs
    .filter((e) => days.includes(e.day) && e.editable)
    .filter((e) =>
      toks.length
        ? toks.some((t) => new RegExp(`\\b${t}`).test(e.text.toLowerCase()) || e.cat === t || (catNames[e.cat] || '').toLowerCase().startsWith(t))
        : wantLast,
    )
    .sort(
      (x, y) =>
        (x.day === y.day ? 0 : x.day === today ? 1 : -1) ||
        (dayMinutes(x.time) ?? 0) - (dayMinutes(y.time) ?? 0) ||
        (x.createdAt || 0) - (y.createdAt || 0),
    );
  return { cands, wantLast, latest: cands[cands.length - 1] };
}

export type CommandResult =
  | null
  | { plans: PlanResult[] }
  | { ask: 'onOrOff'; key: string }
  | { ask: 'whichEntry'; options: Log[] }
  | { ask: 'time' };

const TIMEPAIR =
  /\b(wake(?:\s*up)?|sleep|bed(?:\s*time)?|bedtime|breakfast|lunch|dinner)(?:\s*time)?\s*(?:to|at|=|is)?\s*(\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:[ap]\.?\s*m\.?)?)/gi;

export function localCommand(raw: string, s: StateSnapshot, today: string, yesterday: string): CommandResult {
  const t = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:hey|hi|ok|okay|please|kindly|can you|could you|would you)[ ,]+)+/i, '');
  if (!/^(?:please\s+)?(?:change|set|move|update|edit|make|turn|switch|delete|remove|erase|correct)\b/i.test(t)) return null;
  const one = (name: string, args: Record<string, unknown>) => ({ plans: [planAction({ name, args }, s)] });

  const pairs: Record<string, string> = {};
  let m: RegExpExecArray | null;
  TIMEPAIR.lastIndex = 0;
  while ((m = TIMEPAIR.exec(t))) {
    const key = m[1].toLowerCase().replace(/\s+/g, '_');
    const f = TIME_FIELDS[key] || (/^bed/i.test(m[1]) ? 'bed' : /^wake/i.test(m[1]) ? 'wake' : '');
    if (f) pairs[f] = m[2].replace(/\s+/g, '');
  }
  if (Object.keys(pairs).length && !/^(?:please\s+)?(?:delete|remove|erase)\b/i.test(t) && !/\btime\s+(?:of|for)\b/i.test(t))
    return one('set_times', pairs);

  m = /\b(?:water\s+)?goal\b.*?\b(?:to|at|=)\s*(\d[\d,.]*)\s*(ml|l|litres?|liters?)?/i.exec(t);
  if (m) {
    let v = parseFloat(m[1].replace(/,/g, ''));
    if (m[2] && /^l/i.test(m[2])) v *= 1000;
    return one('set_water_goal', { ml: Math.round(v) });
  }

  m = /\b(?:turn|switch)\s+(on|off)\s+(?:the\s+|my\s+)?(?:dynamic\s+)?water\s+plan|\b(?:dynamic\s+)?water\s+plan\b.*\b(on|off)\b/i.exec(t);
  if (m) return one('water_plan', { on: (m[1] || m[2]).toLowerCase() === 'on' });

  const onoff = /\b(on|show|enable|enabled)\b/i.test(t) ? 'on' : /\b(off|hide|disable|disabled)\b/i.test(t) ? 'off' : '';
  const ui = ([[/vibration|haptic/i, 'vibration'], [/water\s*sound|sound/i, 'water_sound']] as const).find((x) => x[0].test(t));
  if (ui) return onoff ? one('setting_set', { key: ui[1], value: onoff }) : { ask: 'onOrOff', key: ui[1] };
  m = /\b(dark|light)\s*mode\b|\bmode\b.*?\b(dark|light|system)\b/i.exec(t);
  if (m) return one('setting_set', { key: 'mode', value: (m[1] || m[2]).toLowerCase() });
  m = /\b(?:text|font)\s*size\b.*?\b(normal|default|large|big|extra\s*large|xl)\b/i.exec(t);
  if (m) return one('setting_set', { key: 'text_size', value: m[1] });

  const catNames = Object.fromEntries(s.categories.map((c) => [c.id, c.name]));
  const pick = (phrase: string, after: (x: Log) => CommandResult): CommandResult => {
    const r = resolveEntries(phrase, s.logs, today, yesterday, catNames);
    if (!r.cands.length) return null;
    if (r.cands.length > 1 && !r.wantLast) return { ask: 'whichEntry', options: r.cands.slice(-3).reverse() };
    return after(r.cands.length === 1 ? r.cands[0] : r.latest!);
  };

  m = /^(?:please\s+)?(?:delete|remove|erase)\s+(.+)$/i.exec(t);
  if (m && !/\b(reminders?|to-?dos?|tasks?|categor\w*|plan|goal|alerts?|theme|setting)\b/i.test(m[1]))
    return pick(m[1], (x) => one('log_delete', { id: x.id }));

  m =
    /^(?:please\s+)?(?:edit|change|move|update|set|correct)\s+(?:the\s+)?(?:time|timing)\s+(?:of|for)\s+(?:my\s+|the\s+)?(.+?)\s+to\s+(.+)$/i.exec(t) ||
    /^(?:please\s+)?(?:edit|change|move|update|set|correct)\s+(?:my\s+|the\s+)?(.+?)\s+time\s+to\s+(.+)$/i.exec(t);
  if (m) {
    if (/\b(reminders?|to-?dos?|tasks?)\b/i.test(m[1])) return null;
    const to = m[2];
    return pick(m[1], (x) => {
      const nt = timeNear(to, x.time);
      return nt ? one('log_edit', { id: x.id, time: nt }) : { ask: 'time' };
    });
  }
  return null;
}

export { isRefusal };
