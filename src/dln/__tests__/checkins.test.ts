// Ports tests/checkin-tests.js as pure checks (which set opens, card order, answers -> water plan, food entries,
// signals, to-do for tomorrow, Later snooze, skip flag) plus edge cases.
// Deferred to Phase 4: the cards opening by themselves on screen, stacked cards peeking, swipe gestures, battery cells,
// the + sheet tile, 320 px layout, timers (auto-advance waits), the old wp2 screen not opening.
import type { AllData, Entry, Settings } from '../storage/types';
import { addTodo } from '../todos';
import { remAdd } from '../reminders';
import {
  addEntries,
  addFood,
  addTomorrow,
  answered,
  autoAdvanceMs,
  autoCheck,
  cards,
  counter,
  doneCard,
  eaten,
  finishCheckin,
  foods,
  goNext,
  isSnoozed,
  laterSnooze,
  markCheckin,
  medReminder,
  needsNext,
  nextLabel,
  nextSlot,
  nudgeMeal,
  pickSlot,
  recent,
  setQty,
  slotNow,
  stepBy,
  todayRems,
  toggleFood,
  toggleMed,
  toggleSignal,
  typeMeal,
  URINE,
  waterLine,
  windows,
  type AutoInput,
  type Deck,
} from '../checkins';

const DAY = '2026-12-11';
const ent = (id: string, cat: string, text: string, time: string): Entry => ({
  id,
  text,
  cat,
  time,
  createdAt: 1765400000000,
});
const DATA = (): AllData => ({
  [DAY]: [ent('a', 'water', 'water 250ml', '06:50')],
  '2026-12-10': [ent('b', 'food', 'poha, tea', '08:30'), ent('c', 'medicines', 'vitamin d', '09:00')],
});
const SET = (o: Partial<Settings> = {}): Settings =>
  ({
    onboarded: 'done',
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
    todos: [],
    ...o,
  }) as unknown as Settings;
const when = (h: number, m = 0) => new Date(2026, 11, 11, h, m);

/** Walk a deck: answers by card id; undefined = skip. */
function run(
  slot: Parameters<typeof cards>[0],
  s: Settings,
  data: AllData,
  now: Date,
  ans: Record<string, unknown>,
  skip: string[] = [],
) {
  const C = cards(slot, s, data, now);
  let d: Deck = { i: 0, a: {}, done: {} };
  while (d.i < C.length) {
    const c = C[d.i];
    const sk = skip.includes(c.id);
    if (!sk && c.id in ans) d.a[c.id] = ans[c.id];
    d = goNext(d, C, sk);
  }
  return { C, d, res: finishCheckin({ slot, a: d.a, done: d.done, settings: s, now, wp2Available: true }) };
}

describe('which check-in (checkin-tests)', () => {
  it('morning at 07:00: the wake set with 8 cards, starting with sleep', () => {
    expect(slotNow(SET(), when(7))).toBe('wake');
    const C = cards('wake', SET(), DATA(), when(7));
    expect(C.map((c) => c.id)).toEqual([
      'sleep',
      'recovery',
      'wakeups',
      'urine',
      'thirst',
      'activity',
      'meals',
      'meds',
    ]);
  });
  it('before lunch at 12:30: the lunch set asks about breakfast first', () => {
    expect(slotNow(SET(), when(12, 30))).toBe('lunch');
    expect(cards('lunch', SET(), DATA(), when(12, 30)).map((c) => c.id)).toEqual([
      'food_breakfast',
      'time_lunch',
      'signals',
    ]);
  });
  it('before dinner at 20:00', () => {
    expect(slotNow(SET(), when(20))).toBe('dinner');
  });
  it('before sleep: dinner, day and tomorrow cards', () => {
    expect(pickSlot(SET(), when(22), true)).toBe('sleep');
    expect(cards('sleep', SET(), DATA(), when(22)).map((c) => c.id)).toEqual(['food_dinner', 'dayface', 'tomorrow']);
  });
  it('a done slot does not open again; wake wins over others; windows', () => {
    const s = SET({ checkins: markCheckin({}, 'wake', {}, when(7)) } as Partial<Settings>);
    expect(slotNow(s, when(7))).toBeNull();
    expect(windows(SET())[0]).toEqual({ id: 'wake', from: 330, to: 735 });
    expect(windows(SET())[4]).toEqual({ id: 'sleep', from: 1280, to: 1560 });
    expect(slotNow(SET(), when(8, 0))).toBe('wake');
  });
  it('a meal eaten (food entry near the meal time) is not asked again', () => {
    const data = DATA();
    data[DAY].push(ent('x', 'food', 'idli', '09:15'));
    expect(eaten('breakfast', SET(), data, when(12, 30))).toBe(true);
    expect(cards('lunch', SET(), data, when(12, 30)).map((c) => c.id)).toEqual(['time_lunch', 'signals']);
    data[DAY][1].time = '10:01';
    expect(eaten('breakfast', SET(), data, when(12, 30))).toBe(false);
  });
  it('the next check-in and the forced pick', () => {
    expect(nextSlot(SET(), when(7))?.id).toBe('breakfast');
    const s = SET({ checkins: markCheckin({}, 'wake', {}, when(7)) } as Partial<Settings>);
    expect(pickSlot(s, when(15), true)).toBe('dinner');
    expect(pickSlot(SET(), when(15), true)).toBe('wake');
    expect(pickSlot(SET({ checkinCards: false } as Partial<Settings>), when(7), false)).toBeNull();
  });
});

describe('answers', () => {
  it('stepper counts 0..5, meal nudges 15 minutes', () => {
    expect(stepBy(stepBy(undefined, 1), 1)).toBe(2);
    expect(stepBy(5, 1)).toBe(5);
    expect(stepBy(0, -1)).toBe(0);
    expect(nudgeMeal(undefined, SET(), 'lunch', 15).lunch).toBe('13:15');
    expect(typeMeal(undefined, SET(), 'dinner', '7:00')).toBeNull();
    expect(typeMeal(undefined, SET(), 'dinner', '19:45')?.dinner).toBe('19:45');
  });
  it('food chips come from what you ate before, topped up with defaults', () => {
    const f = foods(DATA(), 'breakfast', when(12, 30));
    expect(f.slice(0, 2)).toEqual(['poha', 'tea']);
    expect(f).toHaveLength(8); // poha and tea are also defaults
    expect(recent(DATA(), 'medicines', when(7))).toEqual(['vitamin d']);
  });
  it('food: toggle, amount, typed', () => {
    let f = toggleFood(undefined, 'poha');
    f = setQty(f, 'skipped');
    expect(f).toEqual({ items: ['poha'], qty: 'skipped' });
    f = toggleFood(f, 'tea');
    expect(f.qty).toBe('normal');
    expect(addFood(f, '  Dosa ')?.items).toEqual(['poha', 'tea', 'dosa']);
    expect(addFood(f, '  ')).toBeNull();
    expect(toggleFood(f, 'poha').items).toEqual(['tea']);
  });
  it('signals: All good is exclusive', () => {
    let s = toggleSignal(undefined, 'headache');
    expect(s).toEqual({ headache: true });
    s = toggleSignal(s, 'fine');
    expect(s).toEqual({ fine: 1 });
    expect(toggleSignal(s, 'fine')).toEqual({});
    expect(toggleSignal(s, 'thirst')).toEqual({ thirst: true });
  });
  it('meds and forms', () => {
    expect(toggleMed(toggleMed(undefined, 'vitamin d'), 'vitamin d')).toEqual({ took: [] });
    expect(medReminder('Iron tablet', '21:00')).toEqual({ text: 'Iron tablet', time: '21:00', repeat: 'daily' });
    expect(medReminder('Iron tablet', '')?.time).toBe('09:00');
    expect(addTomorrow(['a'], ' call the plumber ')).toEqual({
      todo: 'call the plumber',
      list: ['a', 'call the plumber'],
    });
  });
  it('a medicine reminder from the card is added to the reminders', () => {
    const p = medReminder('Iron tablet', '21:00');
    const r = remAdd([], p as NonNullable<typeof p>, { now: when(7), alertsOn: true });
    expect(r.custom.some((x) => x.label === 'Iron tablet' && x.time === '21:00')).toBe(true);
  });
  it('a to-do for tomorrow from the sleep card is due the next day', () => {
    const r = addTodo({ todos: [], todoDaily: [] }, 'call the plumber', 'tomorrow', '', '', { now: when(22) });
    expect(r.todo?.due).toBe('2026-12-12');
  });
  it('next button rules and labels', () => {
    const C = cards('wake', SET(), DATA(), when(7));
    expect(C.filter(needsNext).map((c) => c.id)).toEqual(['wakeups', 'meals', 'meds']);
    expect(answered(C[0], undefined)).toBe(false);
    expect(answered(C[0], 0)).toBe(true);
    expect(answered(C[2], undefined)).toBe(true);
    const food = cards('lunch', SET(), DATA(), when(12, 30))[0];
    expect(answered(food, { items: [], qty: 'normal' })).toBe(false);
    expect(answered(food, { items: [], qty: 'skipped' })).toBe(true);
    expect(autoAdvanceMs(C[3])).toBe(900);
    expect(autoAdvanceMs(C[0])).toBe(380);
    expect(counter(0, 8)).toBe('1 of 8');
    expect(counter(8, 8)).toBe('Done');
    expect(nextLabel(7, 8)).toBe('Finish');
  });
  it('urine shade 4 says to drink now', () => {
    expect(URINE[4][1]).toBe('Dark yellow');
    expect(URINE[4][2]).toMatch(/Drink a glass now/);
  });
  it('reminders for today: on, today or every day, by time', () => {
    const s = SET({
      reminders: {
        custom: [
          { id: '1', label: 'B', time: '21:00', on: true, days: [] },
          { id: '2', label: 'A', time: '08:00', on: true, days: [5] },
          { id: '3', label: 'C', time: '07:00', on: false, days: [] },
          { id: '4', label: 'D', time: '06:00', on: true, days: [1] },
        ],
      },
    } as unknown as Partial<Settings>);
    expect(todayRems(s, when(7)).map((r) => r.label)).toEqual(['A', 'B']);
  });
});

describe('finishing (checkin-tests)', () => {
  it('morning answers reach the water plan; meals saved; medicine logged', () => {
    const { res } = run('wake', SET(), DATA(), when(7), {
      sleep: 1,
      recovery: 3,
      wakeups: 2,
      urine: 4,
      thirst: 1,
      activity: 2,
      meals: { breakfast: '08:30', lunch: '13:15', dinner: '20:30' },
      meds: { took: ['vitamin d'] },
    });
    expect(res.wp2Ci).toEqual({ sleep: 0, urine: 2, thirst: 1, activity: 2 });
    expect(res.mealTimes?.lunch).toBe('13:15');
    expect(res.entries).toEqual([{ cat: 'medicines', text: 'vitamin d', time: null }]);
    expect(res.lines).toEqual([
      'Meals set: breakfast 8:30 am, lunch 1:15 pm, dinner 8:30 pm.',
      URINE[4][2],
      'Logged: vitamin d.',
    ]);
    expect(res.marks.map((m) => m[0])).toEqual(['wake']);
    const data = addEntries(DATA(), res.entries, when(7), () => 'abcde');
    expect(data[DAY].some((e) => e.cat === 'medicines' && e.text === 'vitamin d' && e.time === '07:00')).toBe(true);
  });
  it('sleep face mapping and urine mapping', () => {
    const f = (sleep: number, urine: number) => run('wake', SET(), DATA(), when(7), { sleep, urine }).res.wp2Ci;
    expect(f(0, 0)).toEqual({ sleep: 0, urine: 0 });
    expect(f(2, 3)).toEqual({ sleep: 1, urine: 1 });
    expect(f(4, 7)).toEqual({ sleep: 2, urine: 3 });
  });
  it('a skipped meals card is not saved; the water line goes first', () => {
    const { res } = run(
      'wake',
      SET(),
      DATA(),
      when(7),
      { meals: { breakfast: '07:00', lunch: '12:00', dinner: '19:00' }, thirst: 0 },
      ['meals'],
    );
    expect(res.mealTimes).toBeNull();
    const lines = [waterLine({ goal: 2600, goalPct: 8, next: { ml: 250, at: 540 } }), ...res.lines];
    expect(lines[0]).toBe('Water today: 2,600 ml (+8% from usual). Next sip 250 ml at 9:00 am.');
    expect(waterLine({ goal: 2500, goalPct: 0, next: null })).toBe('Water today: 2,500 ml.');
    expect(waterLine({ goal: 2300, goalPct: -5 })).toBe('Water today: 2,300 ml (-5% from usual).');
  });
  it('the morning check-in near breakfast stands in for breakfast', () => {
    const { res } = run('wake', SET(), DATA(), when(7, 50), { sleep: 0 });
    expect(res.out._merged).toBe(1);
    expect(res.marks.map((m) => m[0])).toEqual(['breakfast', 'wake']);
  });
  it('lunch: breakfast logged at breakfast time with the amount; skipped card changes nothing; headache signal', () => {
    const { res } = run(
      'lunch',
      SET(),
      DATA(),
      when(12, 30),
      { food_breakfast: { items: ['poha'], qty: 'light' }, time_lunch: 2, signals: { headache: true } },
      ['time_lunch'],
    );
    expect(res.entries).toEqual([{ cat: 'food', text: 'poha (light)', time: '08:30' }]);
    expect(res.signals).toEqual([['headache', 1]]);
    expect(res.mealTimes).toBeNull();
    expect(res.lines).toEqual(['Breakfast logged: poha.', 'Your next sip changed to match how you feel.']);
  });
  it('meal moved, skipped, and food skipped', () => {
    const r1 = run('lunch', SET(), DATA(), when(12, 30), { time_lunch: 3 }).res;
    expect(r1.mealTimes?.lunch).toBe('14:00');
    expect(r1.lines).toEqual(['Lunch moved to 2:00 pm. The water plan follows.']);
    expect(run('lunch', SET(), DATA(), when(12, 30), { time_lunch: 5 }).res.lines).toEqual([
      'Okay, no lunch. Keep sipping water.',
    ]);
    expect(run('lunch', SET(), DATA(), when(12, 30), { time_lunch: 0 }).res.lines).toEqual([]);
    expect(
      run('lunch', SET(), DATA(), when(12, 30), { food_breakfast: { items: [], qty: 'skipped' } }).res.lines,
    ).toEqual(['Noted: you skipped breakfast.']);
  });
  it('signals are sent only when the water plan is there; All good sends nothing', () => {
    const a = { signals: { headache: true } };
    const r = finishCheckin({ slot: 'dinner', a, done: {}, settings: SET(), now: when(20), wp2Available: false });
    expect(r.signals).toEqual([]);
    expect(r.lines).toEqual([]);
    expect(run('dinner', SET(), DATA(), when(20), { signals: { fine: 1 } }).res.signals).toEqual([]);
  });
  it('sleep: to-dos for tomorrow line', () => {
    expect(
      run('sleep', SET(), DATA(), when(22), { dayface: 0, tomorrow: ['call the plumber'] }, ['food_dinner']).res.lines,
    ).toEqual(['1 to-do ready for tomorrow.']);
    expect(run('sleep', SET(), DATA(), when(22), { tomorrow: ['a', 'b'] }).res.lines).toEqual([
      '2 to-dos ready for tomorrow.',
    ]);
  });
  it('done card: heads, Saved., next check-in', () => {
    const s = SET({ name: 'Asha Rao', checkins: markCheckin({}, 'wake', {}, when(7)) } as Partial<Settings>);
    const d = doneCard('wake', [], s, when(7));
    expect(d.head).toBe('You are set for today, Asha');
    expect(d.empty).toBe('Saved.');
    expect(d.next).toBe('Next check-in: before breakfast, around 8:00 am.');
    expect(doneCard('sleep', ['x'], s, when(22)).next).toBeNull();
    expect(doneCard('sleep', ['x'], s, when(22)).head).toBe('Good night, Asha');
    expect(doneCard('lunch', [], SET(), when(12, 30)).head).toBe('Enjoy your lunch');
  });
  it('marks keep the newest 30 days', () => {
    let c = {};
    for (let i = 1; i <= 31; i++) c = markCheckin(c, 'wake', { x: i }, new Date(2026, 9, i, 9));
    const ks = Object.keys(c).sort();
    expect(ks).toHaveLength(30);
    expect(ks[0]).toBe('2026-10-02');
  });
});

describe('snooze and auto open', () => {
  const base = (o: Partial<AutoInput> = {}): AutoInput => ({
    settings: SET(),
    now: when(20),
    showing: false,
    wp2On: true,
    pastDay: false,
    skipDay: null,
    sheetOpen: false,
    gateShown: false,
    snooze: null,
    ...o,
  });
  it('opens by itself in a window', () => {
    expect(autoCheck(base())).toEqual({ action: 'open', slot: 'dinner' });
  });
  it('Later keeps it away for 45 minutes', () => {
    const z = laterSnooze('dinner', true, when(20));
    expect(autoCheck(base({ snooze: z }))).toEqual({ action: 'none' });
    expect(isSnoozed(z, 'dinner', when(20, 44))).toBe(true);
    expect(isSnoozed(z, 'dinner', when(20, 45))).toBe(false);
    expect(laterSnooze('dinner', false, when(20))).toBeNull();
  });
  it('the skip flag keeps cards from opening by themselves', () => {
    expect(autoCheck(base({ now: when(22), skipDay: DAY }))).toEqual({ action: 'none' });
  });
  it('a wp2 check-in already done today marks the morning one as old', () => {
    const s = SET({ wp2: { on: true, ci: { [DAY]: { sleep: 1 } } } } as unknown as Partial<Settings>);
    expect(autoCheck(base({ settings: s, now: when(7) }))).toEqual({ action: 'markOld' });
  });
  it('not before onboarding, not on a past day, not under a sheet', () => {
    expect(autoCheck(base({ settings: SET({ onboarded: undefined } as Partial<Settings>) })).action).toBe('none');
    expect(autoCheck(base({ pastDay: true })).action).toBe('none');
    expect(autoCheck(base({ sheetOpen: true })).action).toBe('none');
    expect(autoCheck(base({ wp2On: false })).action).toBe('none');
  });
});
