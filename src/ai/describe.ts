// Plain words for a chat card: what it will add or change. The same words in English go back to the AI
// with the next message, so it knows which cards are still waiting.
import type { TFunction } from 'i18next';
import { describeOp } from '../add/describe';
import type { Planned } from '../logic/ai/actions';
import type { ChatState } from './state';
import type { Proposal } from './turn';

/** A "from … to …" line cut into its parts, so a card can strike the old value and make the new one heavy. */
export type LineSplit = { before: string; from: string; to: string; after: string };
/** splits[i], when set, is lines[i] cut into its parts. */
export type CardWords = { title: string; lines: string[]; splits?: (LineSplit | undefined)[] };

const FROM_MARK = '\u0001';
const TO_MARK = '\u0002';
/** Cuts a translated "… {{from}} … {{to}} …" line into its parts; undefined when the words put "to" first. */
export function splitFromTo(t: TFunction, key: string, from: string, to: string): LineSplit | undefined {
  const raw = t(key, { from: FROM_MARK, to: TO_MARK });
  const a = raw.indexOf(FROM_MARK);
  const b = raw.indexOf(TO_MARK);
  if (a < 0 || b < a) return undefined;
  return { before: raw.slice(0, a), from, to, after: raw.slice(b + 1) };
}

const str = (v: unknown) => (v == null ? '' : String(v));

function settingName(t: TFunction, key: string): string {
  return t(`ai.setting.${key}`, { defaultValue: key });
}

function settingValue(t: TFunction, key: string, v: unknown): string {
  if (key === 'mode') return t(`settings.themeValues.${str(v)}`, { defaultValue: str(v) });
  if (key === 'text_size') return t(`settings.textValues.${v === 'xlarge' ? 'extraLarge' : str(v)}`, { defaultValue: str(v) });
  if (key === 'vibration') return t(v === 'on' ? 'ai.card.on' : 'ai.card.off');
  if (typeof v === 'number') return t('ai.card.ml', { ml: v });
  return str(v);
}

/** What one planned change does, like "Change the time of Lunch: dal rice" with "13:00 to 13:30". */
export function describeChange(t: TFunction, p: Planned, s: ChatState): CardWords {
  const b = p.before;
  const a = p.after;
  const lines: string[] = [];
  const splits: (LineSplit | undefined)[] = [];
  const fromTo = (key: string, from: unknown, to: unknown) => {
    splits[lines.length] = splitFromTo(t, key, str(from), str(to));
    lines.push(t(key, { from: str(from), to: str(to) }));
  };
  switch (p.action) {
    case 'log_edit': {
      const log = s.snapshot.logs.find((x) => x.id === p.args.id);
      if ('time' in a) fromTo('ai.card.timeFromTo', b.time, a.time);
      if ('text' in a) lines.push(t('ai.card.textTo', { text: str(a.text) }));
      return { title: t('ai.card.logEdit', { what: log?.text ?? str(b.text) }), lines, splits };
    }
    case 'log_delete':
      return { title: t('ai.card.logDelete', { what: str(b.text) }), lines: b.time ? [t('add.confirm.at', { time: str(b.time) })] : [] };
    case 'todo_edit': {
      const todo = s.snapshot.todos.find((x) => x.id === p.args.id);
      if ('text' in a) lines.push(t('ai.card.textTo', { text: str(a.text) }));
      if ('when' in a) lines.push(t('ai.card.whenTo', { when: t(`home.due.${str(a.when)}`, { defaultValue: str(a.when) }) }));
      return { title: t('ai.card.todoEdit', { what: todo?.text ?? str(b.text) }), lines };
    }
    case 'todo_delete':
      return { title: t('ai.card.todoDelete', { what: str(b.text) }), lines };
    case 'reminder_edit': {
      const r = s.snapshot.reminders.find((x) => x.id === p.args.id);
      if ('label' in a) lines.push(t('ai.card.textTo', { text: str(a.label) }));
      if ('time' in a) fromTo('ai.card.timeFromTo', b.time, a.time);
      if ('days' in a) lines.push(t(Array.isArray(a.days) && a.days.length === 7 ? 'ai.card.everyDay' : 'ai.card.onceOnly'));
      return { title: t('ai.card.reminderEdit', { what: r?.label ?? str(b.label) }), lines, splits };
    }
    case 'reminder_delete':
      return { title: t('ai.card.reminderDelete', { what: str(b.label) }), lines: b.time ? [t('add.confirm.at', { time: str(b.time) })] : [] };
    case 'set_times':
      if ('wake' in a) fromTo('ai.card.wakeFromTo', b.wake, a.wake);
      if ('bed' in a) fromTo('ai.card.bedFromTo', b.bed, a.bed);
      return { title: t('ai.card.setTimes'), lines, splits };
    case 'set_water_goal':
      fromTo('ai.card.mlFromTo', b.goalMl, a.goalMl);
      return { title: t('ai.card.goal'), lines, splits };
    case 'setting_set': {
      const key = Object.keys(a)[0] ?? '';
      fromTo('ai.card.valueFromTo', settingValue(t, key, b[key]), settingValue(t, key, a[key]));
      return { title: t('ai.card.setting', { what: settingName(t, key) }), lines, splits };
    }
    default:
      return { title: t('ai.card.other'), lines };
  }
}

export function describeProposal(t: TFunction, p: Proposal, s: ChatState): CardWords {
  if (p.kind === 'save') {
    const d = describeOp(t, p.op);
    return { title: d.title, lines: d.sub ? [d.sub] : [] };
  }
  return describeChange(t, p.planned, s);
}

/** One line in English for the next AI call, like "Add: Water, 250 ml (At 10:00)". */
export function proposalSummary(en: TFunction, p: Proposal, s: ChatState): string {
  const d = describeProposal(en, p, s);
  return `${p.kind === 'save' ? 'Add' : 'Change'}: ${d.title}${d.lines.length ? ` (${d.lines.join(', ')})` : ''}`;
}
