import { addTodo, compareTodos, ensureDaily, groupTodos, pruneDone, removeDaily, removeTodo, swipeAction, type Todo, type TodoState } from './todos';

const TODAY = '2026-12-12';
let n = 0;
const id = () => 'id' + ++n;
const empty: TodoState = { items: [], daily: [] };

function todo(p: Partial<Todo>): Todo {
  return { id: id(), text: 'x', when: 'today', due: TODAY, time: '', done: false, created: 1, ...p };
}

describe('addTodo', () => {
  it('ignores empty text', () => {
    expect(addTodo(empty, { text: '   ' }, TODAY, id, 1).todo).toBeNull();
  });
  it('turns "every day" words into a daily to-do', () => {
    const r = addTodo(empty, { text: 'Take vitamin every day', time: '9:00' }, TODAY, id, 1);
    expect(r.todo?.text).toBe('Take vitamin');
    expect(r.todo?.time).toBe('09:00');
    expect(r.state.daily).toHaveLength(1);
    expect(r.todo?.daily).toBe(r.state.daily[0].id);
  });
  it('keeps the words when they would be too short after cleaning', () => {
    const r = addTodo(empty, { text: 'roz' }, TODAY, id, 1);
    expect(r.todo?.when).toBe('today');
    expect(r.state.daily).toHaveLength(0);
  });
  it('returns the existing daily to-do for the same words', () => {
    const a = addTodo(empty, { text: 'Walk', when: 'daily' }, TODAY, id, 1);
    const b = addTodo(a.state, { text: 'walk daily' }, TODAY, id, 2);
    expect(b.state.daily).toHaveLength(1);
    expect(b.todo?.id).toBe(a.todo?.id);
  });
  it('works out the group from a given due day', () => {
    expect(addTodo(empty, { text: 'a', due: '2026-12-13' }, TODAY, id, 1).todo?.when).toBe('tomorrow');
    expect(addTodo(empty, { text: 'a', due: '2026-12-20' }, TODAY, id, 1).todo?.when).toBe('2weeks');
    expect(addTodo(empty, { text: 'a', due: '2026-12-01' }, TODAY, id, 1).todo?.when).toBe('today');
  });
  it('caps text at 120 characters (the server limit)', () => {
    expect(addTodo(empty, { text: 'a'.repeat(200) }, TODAY, id, 1).todo?.text).toHaveLength(120);
  });
});

describe('ensureDaily', () => {
  it('drops yesterday\'s undone copy and adds today\'s', () => {
    const state: TodoState = {
      daily: [{ id: 'd1', text: 'Walk', time: '' }],
      items: [todo({ daily: 'd1', due: '2026-12-11' }), todo({ daily: 'd1', due: '2026-12-10', done: true, doneAt: 5 })],
    };
    const r = ensureDaily(state, TODAY, id, 9);
    expect(r.changed).toBe(true);
    expect(r.state.items.filter((t) => t.due === TODAY && t.daily === 'd1')).toHaveLength(1);
    expect(r.state.items.some((t) => t.due === '2026-12-11')).toBe(false);
    expect(r.state.items.some((t) => t.due === '2026-12-10')).toBe(true);
  });
  it('changes nothing when today\'s copy is there', () => {
    const state: TodoState = { daily: [{ id: 'd1', text: 'Walk', time: '' }], items: [todo({ daily: 'd1' })] };
    expect(ensureDaily(state, TODAY, id, 9).changed).toBe(false);
  });
});

describe('order, prune, remove', () => {
  it('sorts by due day, then time, then when made', () => {
    const a = todo({ due: '2026-12-13', time: '08:00' });
    const b = todo({ due: TODAY, time: '' });
    const c = todo({ due: TODAY, time: '07:00' });
    const d = todo({ due: TODAY, time: '', created: 0 });
    expect([a, b, c, d].sort(compareTodos)).toEqual([c, d, b, a]);
  });
  it('prunes to-dos done more than 14 days ago', () => {
    const now = 100 * 864e5;
    const old = todo({ done: true, doneAt: now - 15 * 864e5 });
    const recent = todo({ done: true, doneAt: now - 2 * 864e5 });
    expect(pruneDone([old, recent, todo({})], now)).toHaveLength(2);
  });
  it('puts a removed to-do back in its place on undo', () => {
    const list = [todo({ text: 'a' }), todo({ text: 'b' }), todo({ text: 'c' })];
    const r = removeTodo(list, list[1].id);
    expect(r.items.map((t) => t.text)).toEqual(['a', 'c']);
    expect(r.undo?.().map((t) => t.text)).toEqual(['a', 'b', 'c']);
  });
  it('stops a daily pattern when its copy is deleted', () => {
    const state: TodoState = { daily: [{ id: 'd1', text: 'Walk', time: '' }], items: [todo({ daily: 'd1' }), todo({})] };
    const r = removeDaily(state, state.items[0].id);
    expect(r.daily).toHaveLength(0);
    expect(r.items).toHaveLength(1);
  });
  it('reads swipes', () => {
    expect(swipeAction(90)).toBe('edit');
    expect(swipeAction(-88)).toBe('delete');
    expect(swipeAction(40)).toBeNull();
  });
  it('groups undone to-dos with overdue ones in today', () => {
    const g = groupTodos([todo({ due: '2026-12-01' }), todo({ due: '2026-12-13' }), todo({ done: true })], TODAY);
    expect(g.map((x) => [x.bucket, x.items.length])).toEqual([['today', 1], ['tomorrow', 1]]);
  });
});
