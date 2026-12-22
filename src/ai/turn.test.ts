import type { Todo, WaterLog, FoodLog, CustomReminder } from '../db/types';
import { DEFAULT_UNITS } from '../logic/waterParse';
import { buildChatState, type DayRows } from './state';
import { runTurn, type TurnContext } from './turn';
import type { Invoke } from './client';
import { toneLine } from '../dln/ai/tone';

const now = new Date(2026, 11, 12, 10, 0);
const iso = (h: number, m = 0, d = 12) => new Date(2026, 11, d, h, m).toISOString();
const stamp = { user_id: 'u', created_at: iso(9), updated_at: iso(9), deleted_at: null };
const water: WaterLog = { id: 'w1', ...stamp, drink_type: 'water', amount_ml: 250, logged_at: iso(8), day_key: '2026-12-12' } as unknown as WaterLog;
const food: FoodLog = { id: 'f1', ...stamp, day_key: '2026-12-12', meal: 'breakfast', late: 0, text: 'poha', fullness: null, logged_at: iso(8, 30) };
const todo: Todo = { id: 't1', ...stamp, day_key: '2026-12-12', title: 'buy milk', due: 'today', due_day_key: '2026-12-12', done: 0, done_at: null };
const rem: CustomReminder = { id: 'r1', ...stamp, title: 'Vitamins', time: '21:00', repeat: 'daily', once_day_key: null };
const empty: DayRows = { water: [], food: [], meds: [], activity: [], notes: [], sleep: null, feel: [] };

const state = () =>
  buildChatState({
    today: '2026-12-12', yesterday: '2026-12-11',
    todayRows: { ...empty, water: [water], food: [food] }, yesterdayRows: empty,
    todos: [todo], reminders: [rem], wake: '07:00', bed: '23:00', goalMl: 2500,
    units: { ...DEFAULT_UNITS }, bottleOpen: false, name: 'Asha',
    ui: { mode: 'system', text_size: 'normal', vibration: 'on', water_sound: 'off' },
  });
const ctx = (over: Partial<TurnContext> = {}): TurnContext => ({ state: state(), history: [], aiOn: false, now, hasPending: false, ...over });
const answer = (o: unknown): Invoke => async () => ({ data: { text: JSON.stringify(o) }, error: null });
const base = { reply: 'Okay', action: 'propose', entries: [], todos: [], reminders: [] };

describe('chat turn without AI', () => {
  it('adds waiting cards on yes, with no AI call', async () => {
    const invoke = jest.fn();
    const r = await runTurn('ok', ctx({ hasPending: true, aiOn: true, invoke }));
    expect(r.addPending).toBe(true);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('turns "set wake time to 6:30" into a change card', async () => {
    const r = await runTurn('set wake time to 6:30', ctx());
    expect(r.msg.proposals).toHaveLength(1);
    expect(r.msg.proposals![0]).toMatchObject({ kind: 'change', planned: { action: 'set_times', before: { wake: '07:00' }, after: { wake: '06:30' } }, status: 'pending' });
  });

  it('says plainly when Parn cannot make a change yet', async () => {
    const r = await runTurn('set lunch time to 14:00', ctx());
    expect(r.msg.proposals).toBeUndefined();
    expect(r.msg.say).toEqual([{ key: 'ai.local.nothingChanged' }, { key: 'ai.refuse.mealTimes' }]);
  });

  it('reads a simple log line into a card', async () => {
    const r = await runTurn('2 glasses of water', ctx());
    expect(r.msg.proposals![0]).toMatchObject({ kind: 'save', op: { table: 'water', ml: 2 * DEFAULT_UNITS.glass } });
  });

  it('explains what it could not read when AI help is off', async () => {
    const r = await runTurn('why do I feel tired?', ctx());
    expect(r.msg.say).toEqual([{ key: 'add.notSure.question' }, { key: 'ai.offHint' }]);
    expect(r.msg.local).toBe(true);
  });
});

describe('chat turn with AI', () => {
  it('turns entries and a change into cards, with the real id', async () => {
    const invoke = answer({ ...base, reply: 'I will add dal rice to Food and delete the poha. Okay?', entries: [{ text: 'dal rice', category: 'food', time: '09:45', day: 'today' }], actions: [{ name: 'log_delete', args: { id: 'L2' } }] });
    const r = await runTurn('had dal rice and delete my poha', ctx({ aiOn: true, invoke }));
    expect(r.msg.text).toMatch(/dal rice/);
    expect(r.msg.proposals).toEqual([
      expect.objectContaining({ kind: 'save', op: expect.objectContaining({ table: 'food', text: 'dal rice' }) }),
      expect.objectContaining({ kind: 'change', planned: expect.objectContaining({ action: 'log_delete', args: { id: 'f1' } }) }),
    ]);
  });

  it('turns a plan into one card, cleaned to Daily Log Next\'s limits, and drops a plan with one step', async () => {
    const plan = { title: 'Gain 3 kg', why: 'Feel stronger', how: 'Eat more often', due: '2027-02-01', replaces: '', steps: [{ text: 'Buy oats', due: '2026-12-12' }, { text: 'Eat 5 small meals', due: '' }] };
    const r = await runTurn('make me a plan to gain weight', ctx({ aiOn: true, invoke: answer({ ...base, reply: 'Here is a plan. Okay?', plan }) }));
    expect(r.msg.proposals).toEqual([expect.objectContaining({ kind: 'save', op: { table: 'plan', plan: expect.objectContaining({ title: 'Gain 3 kg', due: '2027-02-01', steps: [expect.objectContaining({ text: 'Buy oats', due: '2026-12-12' }), expect.objectContaining({ text: 'Eat 5 small meals', due: '' })] }) } })]);
    const one = await runTurn('make me a plan to gain weight', ctx({ aiOn: true, invoke: answer({ ...base, reply: 'Okay?', plan: { ...plan, steps: [{ text: 'Buy oats' }] } }) }));
    expect(one.msg.proposals).toBeUndefined();
  });

  it('puts an entry from yesterday on yesterday', async () => {
    const invoke = answer({ ...base, reply: 'I will add khichdi at 21:00 yesterday. Okay?', entries: [{ text: 'khichdi', category: 'food', time: '21:00', day: 'yesterday' }] });
    const r = await runTurn('ate khichdi at 9 pm last night', ctx({ aiOn: true, invoke }));
    const p = r.msg.proposals![0];
    expect(p.kind === 'save' && 'at' in p.op && p.op.at?.getDate()).toBe(11);
  });

  it('asks for a time when a reminder has none', async () => {
    const invoke = answer({ ...base, reminders: [{ label: 'Call mom', time: '', repeat: 'today', replaces: '' }] });
    const r = await runTurn('remind me to call mom', ctx({ aiOn: true, invoke }));
    expect(r.msg.say).toEqual([{ key: 'ai.ask.time' }]);
  });

  it('ties a reminder to the meal the user named, even when the AI guessed a time', async () => {
    const invoke = answer({ ...base, reply: 'I will remind you at 13:30.', reminders: [{ label: 'Vitamin D after lunch', time: '13:30', repeat: 'daily', replaces: '' }] });
    const r = await runTurn('remind me every day to take vitamin D after lunch, ok', ctx({ aiOn: true, invoke }));
    const p = r.msg.proposals?.[0];
    expect(p).toMatchObject({ kind: 'save', op: { table: 'reminder', title: 'Vitamin D', repeat: 'daily', link: { meal: 'lunch', side: 'after', gap: 20 } } });
  });

  it('keeps the clock time when the user typed one', async () => {
    const invoke = answer({ ...base, reply: 'Okay, 14:00.', reminders: [{ label: 'Vitamin D', time: '14:00', repeat: 'daily', replaces: '' }] });
    const r = await runTurn('remind me at 2 pm daily after lunch for vitamin D', ctx({ aiOn: true, invoke }));
    const p = r.msg.proposals?.[0];
    expect(p && p.kind === 'save' && p.op.table === 'reminder' && p.op.link).toBeFalsy();
  });

  it('changes an existing reminder found by its name', async () => {
    const invoke = answer({ ...base, reply: 'I will move Vitamins to 22:00. Okay?', reminders: [{ label: 'Vitamins', time: '22:00', repeat: 'daily', replaces: 'vitamins' }] });
    const r = await runTurn('move my vitamin reminder to 10 pm', ctx({ aiOn: true, invoke }));
    expect(r.msg.proposals![0]).toMatchObject({ kind: 'change', planned: { action: 'reminder_edit', after: { time: '22:00' } } });
  });

  it('gives a plain reason when the AI is not set up', async () => {
    const invoke: Invoke = async () => ({ data: null, error: { name: 'FunctionsHttpError', message: 'x', context: { status: 404 } } });
    const r = await runTurn('how much water today?', ctx({ aiOn: true, invoke }));
    expect(r.msg.say).toEqual([{ key: 'ai.errors.nokey' }]);
  });

  it('does not trust an answer with the wrong shape', async () => {
    const invoke: Invoke = async () => ({ data: { text: 'hello there' }, error: null });
    const r = await runTurn('how much water today?', ctx({ aiOn: true, invoke }));
    expect(r.msg.say).toEqual([{ key: 'ai.errors.shape' }]);
  });

  it('asks when the water amount does not match what was typed', async () => {
    const invoke = answer({ ...base, entries: [{ text: 'water 500ml', category: 'water', time: '10:00', day: 'today' }] });
    const r = await runTurn('drank 2 glasses of water and had an apple', ctx({ aiOn: true, invoke }));
    expect(r.msg.say).toEqual([{ key: 'ai.ask.water' }]);
  });
});

describe('AI personality', () => {
  const sysOf = (invoke: jest.Mock) => (invoke.mock.calls[0][1].body.body as { systemInstruction: { parts: { text: string }[] } }).systemInstruction.parts[0].text;
  it('adds only the chosen tone line at the end of the system prompt', async () => {
    const invoke = jest.fn(answer(base));
    await runTurn('how was my day', ctx({ aiOn: true, invoke, tone: 'short' }));
    expect(sysOf(invoke).endsWith(toneLine('short'))).toBe(true);
  });
  it('leaves the prompt without a tone line when none is given', async () => {
    const invoke = jest.fn(answer(base));
    await runTurn('how was my day', ctx({ aiOn: true, invoke }));
    expect(sysOf(invoke)).not.toMatch(/TONE:/);
  });
});

describe('plan mode', () => {
  const bodyOf = (invoke: jest.Mock) => invoke.mock.calls[0][1].body.body as { systemInstruction: { parts: { text: string }[] }; generationConfig: { responseSchema: { properties: Record<string, unknown> } } };
  it('tells the AI plan mode is on and asks for a plan, even with no plan words', async () => {
    const invoke = jest.fn(answer(base));
    await runTurn('sleep before 11 every day', ctx({ aiOn: true, invoke, planMode: true }));
    expect(bodyOf(invoke).systemInstruction.parts[0].text).toMatch(/PLAN MODE IS ON/);
    expect(bodyOf(invoke).generationConfig.responseSchema.properties.plan).toBeDefined();
  });
  it('sends a goal to the AI instead of the log reader', async () => {
    const invoke = jest.fn(answer({ ...base, reply: 'How many weeks?', action: 'none' }));
    const r = await runTurn('drank 2 glasses of water', ctx({ aiOn: true, invoke, planMode: true }));
    expect(invoke).toHaveBeenCalled();
    expect(r.msg.text).toBe('How many weeks?');
  });
  it('leaves the prompt alone when plan mode is off', async () => {
    const invoke = jest.fn(answer(base));
    await runTurn('how was my day', ctx({ aiOn: true, invoke }));
    expect(bodyOf(invoke).systemInstruction.parts[0].text).not.toMatch(/PLAN MODE/);
  });
  it('still reads logs on the phone in plan mode when AI help is off', async () => {
    const r = await runTurn('drank 2 glasses of water', ctx({ planMode: true }));
    expect(r.msg.proposals?.[0]).toMatchObject({ kind: 'save', op: { table: 'water' } });
  });
});
