// What the to-do card, strip and sheet show (data only, no HTML). Ports the data parts of `row`, `renderCard`,
// `renderStrip`, `renderSheet` of the to-do block (index.html ~7622-7678).
import { getTodayKey, shiftDateKey } from '../time/day';
import { WHEN, fmtTime, todoDays, type When } from './dates';
import { isDoneToday, todoOrder, type TodoItem } from './todos';

export interface RowTags {
  overdue: boolean;
  daily: boolean;
  /** "3:00 pm" or "" */
  time: string;
  /** which "move to" button is lit in the open row (none when overdue) */
  activeWhen: When | null;
}

export function rowTags(t: TodoItem, today: string): RowTags {
  const late = t.due < today && !t.done;
  const on = WHEN.map((w) => w[0]).filter((w) => (t.daily ? w === 'daily' : t.when === w) && !late)[0] || null;
  return { overdue: late, daily: !!t.daily, time: t.time ? fmtTime(t.time) : '', activeWhen: on };
}

export interface TodoCard {
  /** false: the card is hidden (past day, or nothing for today) */
  visible: boolean;
  title: 'Today' | 'All done today';
  /** "2 of 5" */
  count: string;
  pct: number;
  /** open items shown (max 4) */
  shown: TodoItem[];
  /** done items shown under them (2 when some are open, else 3) */
  doneShown: TodoItem[];
  /** "+N more" when > 0 */
  extra: number;
  allDoneText: string | null;
}

/** The Home to-do card. `pastDay` hides it. */
export function todoCard(todos: readonly TodoItem[], now: Date, pastDay = false): TodoCard {
  const t = getTodayKey(now);
  const pend = todos.filter((x) => !x.done && x.due <= t).sort(todoOrder);
  const done = todos.filter((x) => isDoneToday(x, t, now));
  if (pastDay || (!pend.length && !done.length))
    return { visible: false, title: 'Today', count: '', pct: 0, shown: [], doneShown: [], extra: 0, allDoneText: null };
  const total = pend.length + done.length;
  const pct = Math.round((done.length / total) * 100);
  const shown = pend.slice(0, 4);
  return {
    visible: true,
    title: pend.length ? 'Today' : 'All done today',
    count: done.length + ' of ' + total,
    pct,
    shown,
    doneShown: done.slice(0, pend.length ? 2 : 3),
    extra: pend.length - shown.length,
    allDoneText: pend.length ? null : 'Everything for today is done. Nice work.',
  };
}

export type TodoStrip =
  | { visible: false }
  | { visible: true; empty: true; main: 'Plan ahead'; sub: 'Add something you want to do' }
  | { visible: true; empty: false; main: 'To-do'; chips: string[]; sub: string | null };

/** The to-do strip under the Home cards: "Tomorrow 2", "This week 1", "Later 3". */
export function todoStrip(todos: readonly TodoItem[], now: Date, pastDay = false): TodoStrip {
  if (pastDay) return { visible: false };
  const t = getTodayKey(now);
  const open = todos.filter((x) => !x.done);
  const tom = open.filter((x) => x.due === shiftDateKey(t, 1)).length;
  const wk = open.filter((x) => x.due > shiftDateKey(t, 1) && todoDays(t, x.due) <= 7).length;
  const later = open.filter((x) => todoDays(t, x.due) > 7).length;
  const tod = open.filter((x) => x.due <= t).length;
  if (!open.length) return { visible: true, empty: true, main: 'Plan ahead', sub: 'Add something you want to do' };
  const ch: string[] = [];
  if (tom) ch.push('Tomorrow ' + tom);
  if (wk) ch.push('This week ' + wk);
  if (later) ch.push('Later ' + later);
  return {
    visible: true,
    empty: false,
    main: 'To-do',
    chips: ch,
    sub: ch.length ? null : tod ? 'Today is in the card above' : 'Nothing coming up',
  };
}

export interface SheetGroup {
  title: 'Overdue' | 'Today' | 'Tomorrow' | 'This week' | 'Later';
  late: boolean;
  items: TodoItem[];
}

export interface TodoSheet {
  /** non-empty groups only, in order */
  groups: SheetGroup[];
  emptyText: string | null;
  /** done to-dos, newest first, max 15 */
  done: TodoItem[];
  /** "Show done (3)" / "Hide done (3)", null when nothing is done */
  doneToggle: string | null;
}

export const SHEET_EMPTY = 'Nothing here yet. Write what you want to do and pick when.';

export function todoSheet(todos: readonly TodoItem[], now: Date, showDone = false): TodoSheet {
  const t = getTodayKey(now);
  const open = todos.filter((x) => !x.done).sort(todoOrder);
  const groups: SheetGroup[] = [
    { title: 'Overdue' as const, late: true, items: open.filter((x) => x.due < t) },
    { title: 'Today' as const, late: false, items: open.filter((x) => x.due === t) },
    { title: 'Tomorrow' as const, late: false, items: open.filter((x) => x.due === shiftDateKey(t, 1)) },
    {
      title: 'This week' as const,
      late: false,
      items: open.filter((x) => x.due > shiftDateKey(t, 1) && todoDays(t, x.due) <= 7),
    },
    { title: 'Later' as const, late: false, items: open.filter((x) => todoDays(t, x.due) > 7) },
  ].filter((g) => g.items.length);
  const dn = todos
    .filter((x) => x.done)
    .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
    .slice(0, 15);
  return {
    groups,
    emptyText: open.length ? null : SHEET_EMPTY,
    done: dn,
    doneToggle: dn.length ? (showDone ? 'Hide' : 'Show') + ' done (' + dn.length + ')' : null,
  };
}

/** The time chip in the add form. */
export function timeChipLabel(timeSel: string): string {
  return timeSel ? 'Alert at ' + fmtTime(timeSel) : 'Add a time for an alert';
}
