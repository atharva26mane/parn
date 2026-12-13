// To-do rules (FEATURES 8, 3b cheer, the to-do parts of 3 Home next-up). Ports the to-do cases of
// tests/home-next-tests.js (to-do as next up, every-day to-dos, cheer) plus edge cases.
// Deferred to Phase 4: Done buttons on Home, ticking in the Later list, sheet rows and delete buttons on screen,
// sparkle drawing, reduced motion, the AI card label (`__propLabel`, AI area).
import {
  ALL_DONE_TOAST,
  addTodo,
  deleteTodo,
  dueFor,
  ensureDaily,
  fmtTime,
  homeItems,
  homeLists,
  inWords,
  isDoneToday,
  itemWhat,
  moveTodo,
  nextWhen,
  planWaterItems,
  pruneDone,
  rowTags,
  rowTime,
  swipeDeleteTodo,
  tickEffects,
  timeChipLabel,
  todoCard,
  todoDays,
  todoLabel,
  todoOrder,
  todoSheet,
  todoStat,
  todoStrip,
  todoSummary,
  toggleTodo,
  undoTodoDelete,
  type TodoItem,
  type TodoState,
} from '../todos';

const DAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 10, 18);
const todo = (id: string, text: string, time: string, due = DAY, o: Partial<TodoItem> = {}): TodoItem => ({
  id,
  text,
  when: 'today',
  due,
  time,
  done: false,
  doneAt: null,
  created: 1,
  ...o,
});
const TODOS = [
  todo('t1', 'call the bank', '11:00'),
  todo('t2', 'gym bag ready', '17:00'),
  todo('t3', 'pay electricity bill', '09:00'),
  todo('t4', 'buy socks', ''),
];
let n = 0;
const ctx = (now = NOW) => ({ now, newId: () => 'id' + ++n });

describe('when / due rules', () => {
  it.each([
    ['today', '2026-12-11'],
    ['daily', '2026-12-11'],
    ['tomorrow', '2026-12-12'],
    ['week', '2026-12-13'],
    ['2weeks', '2026-12-25'],
    ['month', '2026-12-31'],
    ['junk', '2026-12-31'],
  ])('%s -> %s (Fri 11 Dec)', (w, due) => {
    expect(dueFor(w, NOW)).toBe(due);
  });
  it('week is at least 2 days away; month rolls when fewer than 3 days are left', () => {
    expect(dueFor('week', new Date(2026, 11, 12, 10))).toBe('2026-12-20'); // Sat: Sun is 1 day away
    expect(dueFor('week', new Date(2026, 11, 13, 10))).toBe('2026-12-20'); // Sun
    expect(dueFor('month', new Date(2026, 11, 29, 10))).toBe('2027-01-31');
    expect(dueFor('month', new Date(2026, 11, 28, 10))).toBe('2026-12-31');
  });
  it('the 4 AM day decides today', () => {
    expect(dueFor('today', new Date(2026, 11, 12, 3, 30))).toBe('2026-12-11');
    expect(dueFor('tomorrow', new Date(2026, 11, 12, 3, 30))).toBe('2026-12-12');
  });
  it('labels, days, time', () => {
    expect(todoLabel('2weeks')).toBe('In 2 weeks');
    expect(todoLabel('xyz')).toBe('xyz');
    expect(todoDays('2026-12-11', '2027-01-11')).toBe(31);
    expect(todoDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(fmtTime('00:05')).toBe('12:05 am');
    expect(fmtTime('12:30')).toBe('12:30 pm');
    expect(fmtTime('')).toBe('');
    expect(timeChipLabel('07:30')).toBe('Alert at 7:30 am');
    expect(timeChipLabel('')).toBe('Add a time for an alert');
  });
});

describe('adding', () => {
  it('a plain to-do goes on top with a due day; time is padded; text cut at 140', () => {
    const r = addTodo({ todos: TODOS }, '  x'.padEnd(200, 'y'), 'tomorrow', '7:05', '', ctx());
    expect(r.todo).toMatchObject({ when: 'tomorrow', due: '2026-12-12', time: '07:05', done: false });
    expect(r.todo?.text).toHaveLength(140);
    expect(r.state.todos[0]).toBe(r.todo);
    expect(addTodo({}, '   ', 'today', '', '', ctx()).changed).toBe(false);
    expect(addTodo({}, 'a', 'today', '25:00x', '', ctx()).todo?.time).toBe('');
  });
  it('a given due day picks the matching when', () => {
    const w = (due: string) => addTodo({}, 'a', 'today', '', due, ctx()).todo?.when;
    expect(w('2026-12-10')).toBe('today');
    expect(w('2026-12-12')).toBe('tomorrow');
    expect(w('2026-12-18')).toBe('week');
    expect(w('2026-12-25')).toBe('2weeks');
    expect(w('2027-01-30')).toBe('month');
  });
  it('"every day" in the words makes a daily to-do (home-next)', () => {
    const r = addTodo({}, 'stretch 10 minutes every day', 'today', '07:30', '', ctx());
    expect(r.todo?.daily).toBeTruthy();
    expect(r.todo?.text).toBe('stretch 10 minutes');
    expect(r.state.todoDaily).toHaveLength(1);
    expect(r.state.todoDaily[0].time).toBe('07:30');
    const dup = addTodo(r.state, 'stretch 10 minutes', 'daily', '', '', ctx());
    expect(dup.state.todoDaily).toHaveLength(1);
    expect(dup.changed).toBe(false);
    expect(dup.todo?.id).toBe(r.todo?.id);
  });
  it('a too-short daily text stays a normal to-do', () => {
    expect(addTodo({}, 'x daily', 'today', '', '', ctx()).todo?.daily).toBeUndefined();
  });
});

describe('every-day to-dos', () => {
  it("next day: yesterday's undone copy goes, today's copy is made once (home-next)", () => {
    const s: Partial<TodoState> = {
      todos: [...TODOS, todo('dx', 'read 5 pages', '', '2026-12-10', { when: 'daily', daily: 'd1' })],
      todoDaily: [{ id: 'd1', text: 'read 5 pages', time: '' }],
    };
    const r = ensureDaily(s, ctx());
    expect(r.changed).toBe(true);
    expect(r.state.todos.filter((t) => t.daily === 'd1').map((t) => t.due)).toEqual(['2026-12-11']);
    expect(ensureDaily(r.state, ctx()).changed).toBe(false);
  });
  it('deleting a daily to-do stops it coming back; a swipe delete does not', () => {
    const r = addTodo({}, 'read 5 pages', 'daily', '', '', ctx());
    const id = r.todo?.id as string;
    const del = deleteTodo(r.state, id, NOW);
    expect(del.state.todoDaily).toHaveLength(0);
    expect(del.state.todos).toHaveLength(0);
    expect(del.toast).toBe('Deleted. It will not come back tomorrow.');
    expect(deleteTodo({ todos: TODOS }, 't1', NOW).toast).toBe('Deleted');
    const sw = swipeDeleteTodo(r.state, id, NOW);
    expect(sw.state.todoDaily).toHaveLength(1);
    expect(undoTodoDelete(sw.state, sw.undo as NonNullable<typeof sw.undo>, NOW).todos[0].id).toBe(id);
  });
  it('move to every day and back', () => {
    const m1 = moveTodo({ todos: TODOS }, 't4', 'daily', ctx());
    expect(m1.toast).toBe('This to-do now comes back every day');
    expect(m1.state.todoDaily).toHaveLength(1);
    const m2 = moveTodo(m1.state, 't4', 'week', ctx());
    expect(m2.toast).toBe('It will not repeat any more');
    expect(m2.state.todoDaily).toHaveLength(0);
    expect(m2.state.todos.find((t) => t.id === 't4')).toMatchObject({ when: 'week', due: '2026-12-13' });
    expect(moveTodo({ todos: TODOS }, 't4', 'tomorrow', ctx()).toast).toBeNull();
  });
});

describe('order, done/undo, overdue', () => {
  it('order: due, then time (untimed last), then created', () => {
    const list = [
      todo('a', 'a', ''),
      todo('b', 'b', '09:00'),
      todo('c', 'c', '08:00', '2026-12-10'),
      todo('d', 'd', '09:00', DAY, { created: 0 }),
    ];
    expect(list.sort(todoOrder).map((t) => t.id)).toEqual(['c', 'd', 'b', 'a']);
  });
  it('tick and un-tick; the last one of today gives the toast', () => {
    const one = toggleTodo({ todos: [todo('t1', 'a', '')] }, 't1', NOW);
    expect(one.todo?.doneAt).toBe(NOW.getTime());
    expect(one.toast).toBe(ALL_DONE_TOAST);
    const un = toggleTodo(one.state, 't1', NOW);
    expect(un.todo?.done).toBe(false);
    expect(un.todo?.doneAt).toBeNull();
    expect(toggleTodo({ todos: TODOS }, 't1', NOW).toast).toBeNull();
    expect(toggleTodo({ todos: [todo('f', 'a', '', '2026-12-20')] }, 'f', NOW).toast).toBeNull();
  });
  it('done to-dos are removed 14 days after', () => {
    const old = todo('o', 'a', '', DAY, { done: true, doneAt: NOW.getTime() - 15 * 864e5 });
    const fresh = todo('f', 'a', '', DAY, { done: true, doneAt: NOW.getTime() - 13 * 864e5 });
    expect(pruneDone([old, fresh], NOW.getTime()).map((t) => t.id)).toEqual(['f']);
  });
  it('overdue rows and tags', () => {
    const late = todo('l', 'a', '15:00', '2026-12-09');
    expect(rowTags(late, DAY)).toEqual({ overdue: true, daily: false, time: '3:00 pm', activeWhen: null });
    expect(rowTags(todo('d', 'a', '', DAY, { daily: 'd1' }), DAY).activeWhen).toBe('daily');
  });
  it('stats and summary; OLD-BUG: done-today uses the calendar date', () => {
    const done = todo('x', 'a', '', DAY, { done: true, doneAt: new Date(2026, 11, 11, 23, 0).getTime() });
    expect(todoStat([...TODOS, done], NOW)).toEqual({ done: 1, total: 5 });
    // 01:00 on the 12th is still the 11th (4 AM day) but the calendar date moved on
    expect(isDoneToday(done, DAY, new Date(2026, 11, 12, 1, 0))).toBe(false);
    expect(todoSummary([todo('l', 'old', '', '2026-12-09'), todo('t', 'now', '09:00')], NOW)).toBe(
      '- [overdue] old\n- [today] now at 09:00',
    );
    expect(todoSummary([], NOW)).toBe('(none)');
  });
});

describe('views', () => {
  it('card: open first (max 4), done under them', () => {
    const list = [...TODOS, todo('t5', 'e', ''), todo('x', 'done', '', DAY, { done: true, doneAt: NOW.getTime() })];
    const c = todoCard(list, NOW);
    expect(c.count).toBe('1 of 6');
    expect(c.pct).toBe(17);
    expect(c.shown.map((t) => t.id)).toEqual(['t3', 't1', 't2', 't4']);
    expect(c.extra).toBe(1);
    expect(todoCard(list, NOW, true).visible).toBe(false);
    const all = todoCard([todo('x', 'done', '', DAY, { done: true, doneAt: NOW.getTime() })], NOW);
    expect(all.title).toBe('All done today');
    expect(all.allDoneText).toBe('Everything for today is done. Nice work.');
  });
  it('strip and sheet groups', () => {
    const list = [
      todo('a', 'a', '', '2026-12-12'),
      todo('b', 'b', '', '2026-12-15'),
      todo('c', 'c', '', '2027-01-30'),
      todo('d', 'd', '', '2026-12-01'),
    ];
    expect(todoStrip(list, NOW)).toEqual({
      visible: true,
      empty: false,
      main: 'To-do',
      chips: ['Tomorrow 1', 'This week 1', 'Later 1'],
      sub: null,
    });
    expect(todoStrip([], NOW)).toMatchObject({ main: 'Plan ahead' });
    expect(todoStrip([todo('t', 't', '')], NOW)).toMatchObject({ chips: [], sub: 'Today is in the card above' });
    const sh = todoSheet(list, NOW);
    expect(sh.groups.map((g) => g.title)).toEqual(['Overdue', 'Tomorrow', 'This week', 'Later']);
    expect(todoSheet([], NOW).emptyText).toBe('Nothing here yet. Write what you want to do and pick when.');
    expect(todoSheet([todo('x', 'x', '', DAY, { done: true, doneAt: 5 })], NOW, true).doneToggle).toBe('Hide done (1)');
  });
});

describe('Home next up (home-next-tests)', () => {
  it('a to-do shows as next up with its time and how long until it', () => {
    const I = homeItems({
      now: new Date(2026, 11, 11, 10, 18),
      todos: [todo('a', 'call the bank', '11:00')],
      reminders: [],
    });
    const L = homeLists(I);
    expect(L.first && itemWhat(L.first)).toBe('call the bank');
    expect(nextWhen(L.first as NonNullable<typeof L.first>, new Date(2026, 11, 11, 10, 18))).toEqual({
      time: '11:00 am',
      inWords: 'in 42 min',
    });
  });
  it('late, timed and any-time items', () => {
    const I = homeItems({
      now: NOW,
      todos: [...TODOS, todo('o', 'old', '', '2026-12-09')],
      reminders: [{ id: 'r', label: 'pills', time: '21:00', on: true, days: [] }],
    });
    expect(I.late.map((x) => x.why)).toEqual(['was due at 9:00 am', 'from an earlier day']);
    expect(I.timed.map((x) => itemWhat(x))).toEqual(['call the bank', 'gym bag ready', 'pills']);
    expect(I.open.map((x) => rowTime(x))).toEqual(['any time']);
  });
  it('water sips: only 2 rows in the list; bottle replaces the plan', () => {
    const plan = {
      next: { now: true, at: 600, ml: 250, i: 0 },
      slots: [0, 1, 2, 3].map((i) => ({ state: 'future', planned: 200, i, start: 660 + i * 60 })),
    };
    const water = planWaterItems(plan, 618);
    expect(water[0]).toEqual({ kind: 'water', at: 618, ml: 250, due: true, first: true });
    expect(water).toHaveLength(4);
    const L = homeLists(homeItems({ now: NOW, todos: [], reminders: [], plan }));
    expect(nextWhen(L.first as NonNullable<typeof L.first>, NOW)).toEqual({ time: 'Due now', inWords: null });
    expect(L.rows).toHaveLength(2);
    expect(L.more).toBe(true);
    const B = homeItems({ now: NOW, todos: [], reminders: [], plan, bottle: [{ kind: 'bottle', at: 700, ml: 60 }] });
    expect(B.timed.map((x) => x.kind)).toEqual(['bottle']);
  });
  it('in words', () => {
    expect(inWords(0)).toBe('now');
    expect(inWords(65)).toBe('in 1 h 5 min');
    expect(inWords(120)).toBe('in 2 h');
  });
});

describe('cheer (3b)', () => {
  it('ticking the last open to-do of the day sparkles and cheers', () => {
    const before = [todo('t1', 'call the bank', '11:00')];
    const after = toggleTodo({ todos: before }, 't1', NOW).state.todos;
    expect(tickEffects('t1', before, after, NOW)).toEqual({ sparkle: true, cheer: true });
  });
  it('one of many: sparkle only; un-tick: nothing', () => {
    const after = toggleTodo({ todos: TODOS }, 't1', NOW).state.todos;
    expect(tickEffects('t1', TODOS, after, NOW)).toEqual({ sparkle: true, cheer: false });
    expect(tickEffects('t1', after, TODOS, NOW)).toEqual({ sparkle: false, cheer: false });
  });
});
