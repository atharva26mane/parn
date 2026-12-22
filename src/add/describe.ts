// Plain words for the + sheet: what a planned save will add, why the reader was not sure, and the note a Track signal saves.
import type { TFunction } from 'i18next';
import type { SaveOp } from '../home/cardSave';
import type { NotSureWhy } from '../logic/localParse';
import type { MealLink } from '../reminders/mealLink';
import { BODY_ROWS, MIND_ROWS, MOODS, signalWords, type SignalAnswers } from '../logic/trackSignal';
import { formatTime } from '../lib/water';
import { sleptMinutes, sleptParts } from '../logic/welcome';

export type OpKind = SaveOp['table'];

/** One line for the confirm list, like "Lunch: dal rice" with "at 13:10". */
export function describeOp(t: TFunction, op: SaveOp): { title: string; sub: string } {
  const when = 'at' in op ? (op.at ? t('add.confirm.at', { time: formatTime(op.at) }) : t('add.confirm.now')) : '';
  switch (op.table) {
    case 'water':
      return { title: t('add.confirm.water', { ml: op.ml }), sub: when };
    case 'food':
      return { title: `${t(`home.meal.${op.meal}`)}: ${op.text}`, sub: when };
    case 'supplement':
      return { title: op.dose ? `${op.name}, ${op.dose}` : op.name, sub: when };
    case 'activity':
      return { title: t('add.confirm.activity', { kind: t(`home.activity.${op.kind}`), minutes: op.minutes }), sub: when };
    case 'note':
    case 'entry':
      return { title: op.text, sub: when };
    case 'sleep':
      return { title: sleepTitle(t, op), sub: op.skipped ? '' : op.bed && op.wake ? t('add.confirm.sleepTimes', { bed: op.bed, wake: op.wake }) : '' };
    case 'feel':
      return { title: signalNote(t, op.answers), sub: when };
    case 'todo':
      return { title: op.title, sub: t(`home.due.${op.due}`) };
    case 'reminder':
      if (op.link) return { title: op.title, sub: t(`add.confirm.reminder.meal.${op.repeat}`, { when: mealWhen(t, op.link) }) };
      return { title: op.title, sub: t(`add.confirm.reminder.${op.repeat}`, { time: op.time }) };
    case 'plan':
      return { title: op.plan.replaces ? t('add.confirm.planChange', { title: op.plan.title }) : t('add.confirm.plan', { title: op.plan.title }), sub: t('add.confirm.planSteps', { count: op.plan.steps.length }) };
    case 'memory':
      return { title: t('add.confirm.memory', { text: op.notes.join('; ') }), sub: t('add.confirm.memorySub') };
    case 'bottle':
      return op.act === 'start' ? { title: t('add.confirm.bottleStart', { ml: op.size }), sub: '' } : { title: t('add.confirm.bottleFinish', { ml: op.ml }), sub: t('add.confirm.bottleFinishSub') };
  }
}

/** "20 min after lunch", "30 min before breakfast". */
export function mealWhen(t: TFunction, link: MealLink): string {
  return t(`reminders.meal.${link.side}`, { gap: link.gap, meal: t(`reminders.meal.meals.${link.meal}`) });
}

const NOT_SURE: NotSureWhy[] = ['empty', 'long', 'question', 'feeling', 'command', 'otherDay', 'timeUnclear', 'compound', 'reminderNoTime', 'reminderNoName', 'todoNoName', 'negation', 'manyCategories', 'noKeyword', 'water', 'weight'];

/** "Slept 7 h 30 min, good" or "Sleep skipped". */
export function sleepTitle(t: TFunction, op: { bed: string | null; wake: string | null; quality: number | null; skipped?: boolean }): string {
  if (op.skipped) return t('add.confirm.sleepSkipped');
  const parts: string[] = [];
  if (op.bed && op.wake && op.bed !== op.wake) {
    const p = sleptParts(sleptMinutes(op.bed, op.wake));
    parts.push(t('add.confirm.slept', { h: p.h, m: p.m }));
  }
  if (op.quality != null) parts.push(t(`mood.labels.${op.quality - 1}`));
  return parts.join(', ') || t('add.confirm.sleepSkipped');
}

/** Why the rule-based reader could not turn the words into entries, in plain words. */
export function notSureText(t: TFunction, why: NotSureWhy): string {
  return NOT_SURE.includes(why) ? t(`add.notSure.${why}`) : t('add.notSure.noKeyword');
}

/** Words for a level: 2-step rows are no/yes, 3-step rows are no/a little/a lot. */
export function levelWord(t: TFunction, steps: number, level: number): string {
  if (steps === 2) return t(level ? 'add.signal.level.yes' : 'add.signal.level.no');
  return t(`add.signal.level.${['no', 'some', 'lot'][level] ?? 'lot'}`);
}

/** The note a Track signal saves, like "How I feel: thirst a lot, headache a little. Urine shade 5 of 8. Mood good. Long day." */
export function signalNote(t: TFunction, a: SignalAnswers): string {
  const parts: string[] = [];
  const rows: string[] = [];
  for (const w of signalWords(a)) {
    if (w.row === 'urine') parts.push(t('add.signal.urineNote', { shade: w.level + 1 }));
    else if (w.row === 'mood') parts.push(t('add.signal.moodNote', { mood: t(`home.mood.${MOODS[w.level] ?? 'okay'}`).toLowerCase() }));
    else {
      const steps = (BODY_ROWS as Record<string, number>)[w.row] ?? (MIND_ROWS as Record<string, number>)[w.row] ?? 3;
      rows.push(`${t(`add.signal.rows.${w.row}`).toLowerCase()} ${levelWord(t, steps, w.level).toLowerCase()}`);
    }
  }
  if (rows.length) parts.unshift(`${rows.join(', ')}.`);
  const note = a.note?.trim();
  if (note) parts.push(note.endsWith('.') ? note : `${note}.`);
  return `${t('add.signal.notePrefix')} ${parts.join(' ')}`.trim();
}

// ---------- Track signal (DLN SignalSheet) ----------

/** The words under a row's choices, like No / A bit / Very (DLN BODY and MIND choice words). */
export function choiceWords(t: TFunction, row: string): string[] {
  const w = t(`add.signal.choices.${row}`, { returnObjects: true });
  return Array.isArray(w) ? (w as string[]) : [];
}

/** DLN words(): urine, then body and mind rows above their first step, then mood. In sheet order. */
export function signalResultWords(t: TFunction, a: SignalAnswers): string[] {
  const out: string[] = [];
  for (const w of signalWords(a)) {
    if (w.row === 'urine') {
      const names = t('checkin.deck.urine.names', { returnObjects: true }) as string[];
      out.push(t('add.signal.word.urine', { name: (names[w.level] ?? '').toLowerCase() }));
    } else if (w.row === 'mood') out.push(t('add.signal.word.mood', { mood: t(`home.mood.${MOODS[w.level] ?? 'okay'}`).toLowerCase() }));
    else out.push(t('add.signal.word.row', { row: t(`add.signal.rows.${w.row}`).toLowerCase(), level: (choiceWords(t, w.row)[w.level] ?? '').toLowerCase() }));
  }
  return out;
}

/** DLN resultTitle(): the words, first letter upper case, or "Your note". */
export function signalResultTitle(t: TFunction, words: readonly string[]): string {
  return words.length ? words.join(', ').replace(/^./, (c) => c.toUpperCase()) : t('add.signal.yourNote');
}

/** DLN saveButton(): "Save 3 signals", or "Tap what you notice" and disabled at 0. */
export function signalSaveButton(t: TFunction, count: number): { label: string; disabled: boolean } {
  return count ? { label: t('add.signal.saveN', { count }), disabled: false } : { label: t('add.signal.tapWhat'), disabled: true };
}

/** DLN askAiMessage(): what Ask AI sends to the chat. */
export function signalAskMessage(t: TFunction, words: readonly string[], note: string): string {
  return t('add.signal.ask', { what: words.length ? words.join(', ') : t('add.signal.askNothing'), note: note ? t('add.signal.askNote', { note }) : '', interpolation: { escapeValue: false } });
}

/** DLN planLine(): "Next: 150 ml at 10:00" or "Next: 150 ml now"; null without a next sip. */
export function signalPlanLine(t: TFunction, sip: { ml: number; at: Date } | null, now: Date): string | null {
  if (!sip || !(sip.ml > 0)) return null;
  const ml = Math.round(sip.ml);
  return sip.at.getTime() <= now.getTime() ? t('add.signal.planNow', { ml }) : t('add.signal.planNext', { ml, time: formatTime(sip.at) });
}
