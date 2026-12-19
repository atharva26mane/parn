import { createTestDb } from './testDb';
import { addStep, createPlan, planAdd, progress, stepToTodo, toggleStep } from '../dln/plans/plans';
import { flushTodos, listPlans, planTodos, savePlans, todoCollector, dueChoice } from './plans';
import { setTodoDone } from './dailyLogs';
import { trackToServer } from '../sync/engine';

jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id${++n}` }; });

const now = new Date(2026, 11, 19, 10);
let n = 0;
const uid = () => `p${++n}`;

describe('plans on the phone', () => {
  it('saves a plan from the AI, makes to-dos for steps due today or tomorrow, and reads it back', async () => {
    const db = await createTestDb();
    const todo = todoCollector(now);
    const r = planAdd([], { title: 'Gain 3 kg', why: 'Strength', how: 'Eat more', due: '2027-02-01', steps: [{ text: 'Buy oats', due: '2026-12-19' }, { text: 'Eat 5 meals', due: '2026-12-25' }] }, { now, newId: uid, todoAdd: todo.add });
    expect(r?.added).toBe(1);
    await flushTodos(db, 'u', todo.pending, now);
    await savePlans(db, 'u', r!.plans, now);
    const [p] = await listPlans(db, 'u');
    expect(p).toMatchObject({ title: 'Gain 3 kg', why: 'Strength', how: 'Eat more', due: '2027-02-01', doneAt: 0 });
    expect(p.steps.map((s) => s.text)).toEqual(['Buy oats', 'Eat 5 meals']);
    const todos = await planTodos(db, 'u');
    expect(todos).toHaveLength(1);
    expect(p.steps[0].todoId).toBe(todos[0].id);
    // A ticked to-do counts its step as done.
    await setTodoDone(db, 'u', todos[0].id, true, now);
    expect(progress(p, await planTodos(db, 'u'))).toEqual({ n: 2, d: 1, pct: 50 });
  });

  it('updates and deletes, queueing each change, and sends steps to the server as an array', async () => {
    const db = await createTestDb();
    const made = createPlan([], 'Read a book', '', now, uid);
    if (!made.ok) throw new Error('no plan');
    addStep(made.plan, 'Chapter 1', uid);
    addStep(made.plan, 'Chapter 2', uid);
    await savePlans(db, 'u', made.plans, now);
    const [p] = await listPlans(db, 'u');
    toggleStep(p, p.steps[0].id, [], now);
    const todo = todoCollector(now);
    stepToTodo(p.steps[1], now, todo.add);
    await flushTodos(db, 'u', todo.pending, now);
    await savePlans(db, 'u', [p], now);
    await savePlans(db, 'u', [p], now); // nothing changed: nothing queued
    await savePlans(db, 'u', [], now);
    expect(await listPlans(db, 'u')).toEqual([]);
    const q = await db.all<{ operation: string; payload: string }>("SELECT operation, payload FROM sync_queue WHERE table_name = 'plans' ORDER BY id");
    expect(q.map((x) => x.operation)).toEqual(['insert', 'update', 'delete']);
    const sent = trackToServer('plans', JSON.parse(q[1].payload));
    expect(Array.isArray(sent.steps)).toBe(true);
    expect(sent.due).toBeNull();
  });

  it('picks the to-do choice from a step\'s due day', () => {
    expect(dueChoice('2026-12-19', '2026-12-19')).toBe('today');
    expect(dueChoice('2026-12-19', '2026-12-20')).toBe('tomorrow');
    expect(dueChoice('2026-12-19', '2026-12-24')).toBe('week');
    expect(dueChoice('2026-12-19', '2027-01-01')).toBe('2weeks');
    expect(dueChoice('2026-12-19', '2027-02-01')).toBe('month');
  });
});
