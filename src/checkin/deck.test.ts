// The check-in cards' rules, checked against Daily Log Next's own `cards` (ported in src/dln/checkins).
import type { AllData, Settings } from '../dln/storage/types';
import { cards } from '../dln/checkins';
import type { Routine, SlotState } from '../logic/checkinSlots';
import {
  deckCards,
  doneCard,
  eatenMeal,
  finishDeck,
  foodChips,
  homeCheckin,
  isSnoozed,
  laterSnooze,
  pickDeckSlot,
  recentWords,
  remindersToday,
  SNOOZE_MS,
  type CardsContext,
} from './deck';

const DAY = '2026-12-11';
const when = (h: number, m = 0) => new Date(2026, 11, 11, h, m);
const R: Routine = { wake: '06:30', bed: '23:00', meals: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };
const NONE: SlotState = { done: {} };
const CTX = (o: Partial<CardsContext> = {}): CardsContext => ({ welcomeAnswered: false, eaten: () => false, ...o });
const SET = (): Settings =>
  ({
    onboarded: 'done',
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
    todos: [],
  }) as unknown as Settings;
const EMPTY = (): AllData => ({});
const qtyWord = (q: string) => q;

describe('which cards a check-in has', () => {
  test.each([
    ['wake', when(7)],
    ['lunch', when(12, 30)],
    ['sleep', when(22)],
  ] as const)('%s has the same cards, in the same order, as Daily Log Next', (slot, now) => {
    expect(deckCards(slot, CTX()).map((c) => c.id)).toEqual(cards(slot, SET(), EMPTY(), now).map((c) => c.id));
    expect(deckCards(slot, CTX()).map((c) => c.t)).toEqual(cards(slot, SET(), EMPTY(), now).map((c) => c.t));
  });

  it('leaves out the sleep card once the morning welcome was answered', () => {
    expect(deckCards('wake', CTX({ welcomeAnswered: true }))[0].id).toBe('recovery');
  });

  it('asks about the last meal only when it was not eaten', () => {
    expect(deckCards('lunch', CTX({ eaten: () => true })).map((c) => c.id)).toEqual(['time_lunch', 'signals']);
    expect(deckCards('dinner', CTX()).map((c) => c.id)).toEqual(['food_lunch', 'time_dinner', 'signals']);
    expect(deckCards('breakfast', CTX()).map((c) => c.id)).toEqual(['time_breakfast', 'signals']);
  });

  it('gives every card its words in the check-in words', () => {
    const c = deckCards('wake', CTX())[0];
    expect(c.q).toBe('checkin.deck.card.sleep.q');
    expect(c.eb).toBe('checkin.deck.card.sleep.eb');
  });
});

describe('meals eaten, chips and reminders', () => {
  it('counts a meal as eaten from its log or any food within 90 minutes of its time', () => {
    expect(eatenMeal('lunch', R, [{ meal: 'lunch', at: when(16) }])).toBe(true);
    expect(eatenMeal('lunch', R, [{ meal: 'snack', at: when(14, 15) }])).toBe(true);
    expect(eatenMeal('lunch', R, [{ meal: 'snack', at: when(15, 0) }])).toBe(false);
  });

  it('splits recent logs into words, most used first, without notes in brackets', () => {
    expect(recentWords(['poha, tea', 'tea and toast', 'rice (light)'])).toEqual(['tea', 'poha', 'toast', 'rice']);
  });

  it('tops the food chips up with the meal defaults, at most 9', () => {
    const c = foodChips(['poha'], 'breakfast');
    expect(c[0]).toBe('poha');
    expect(c.length).toBeLessThanOrEqual(9);
    expect(new Set(c).size).toBe(c.length);
  });

  it("lists today's reminders by time: daily ones and one-off ones for today", () => {
    const list = [
      { id: 'a', time: '21:00', repeat: 'daily', once_day_key: null },
      { id: 'b', time: '08:00', repeat: 'once', once_day_key: DAY },
      { id: 'c', time: '07:00', repeat: 'once', once_day_key: '2026-12-12' },
    ];
    expect(remindersToday(list, when(7)).map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('which check-in opens', () => {
  it('opens the one that is open now, and nothing when none is and it is not forced', () => {
    expect(pickDeckSlot(R, NONE, when(7), false)).toBe('wake');
    expect(pickDeckSlot(R, { done: { wake: true } }, when(12, 30), false)).toBe('lunch');
    expect(pickDeckSlot(R, { done: { wake: true } }, when(10, 30), false)).toBeNull();
  });

  it('forced by hand: wake when not done, then the next one, then sleep', () => {
    expect(pickDeckSlot(R, NONE, when(3), true)).toBe('wake');
    expect(pickDeckSlot(R, { done: { wake: true } }, when(10, 30), true)).toBe('lunch');
    expect(pickDeckSlot(R, { done: { wake: true, lunch: true, dinner: true } }, when(21, 30), true)).toBe('sleep');
    expect(pickDeckSlot(R, NONE, when(7), true, 'dinner')).toBe('dinner');
  });

  it("does not open a check-in the user switched off", () => {
    expect(pickDeckSlot(R, { done: { wake: true }, off: { lunch: true } }, when(12, 30), false)).toBeNull();
  });

  it("Home's card shows the open check-in and its number of cards, and nothing when check-ins are off", () => {
    expect(homeCheckin(R, NONE, when(7), true, CTX())).toEqual({ slot: 'wake', count: 8 });
    expect(homeCheckin(R, NONE, when(7), false, CTX())).toBeNull();
    expect(homeCheckin(R, { done: { wake: true } }, when(10, 30), true, CTX())).toBeNull();
  });
});

describe('finishing a check-in', () => {
  it('after waking: saves sleep, recovery, wake-ups, urine, medicines and meal times', () => {
    const r = finishDeck({
      slot: 'wake',
      a: { sleep: 1, recovery: 3, wakeups: 6, urine: 5, meals: { breakfast: '09:00', lunch: '13:30', dinner: '21:00' }, meds: { took: ['vitamin d'] } },
      done: { meals: true },
      routine: R,
      dayKey: DAY,
      now: when(7),
      qtyWord,
    });
    expect(r.ops).toEqual(
      expect.arrayContaining([
        { table: 'sleep', dayKey: DAY, bed: null, wake: null, quality: 4, src: 'welcome' },
        { table: 'feel', answers: { urine: 5 }, at: null },
        { table: 'supplement', name: 'vitamin d', at: null },
      ]),
    );
    expect(r.checkin).toEqual({ sleep_quality: 8, energy: 8, night_wakeups: 4 });
    expect(r.meals).toEqual({ breakfast: '09:00', lunch: '13:30', dinner: '21:00' });
    expect(r.lines.map((l) => l.key)).toEqual(['checkin.deck.line.meals', 'checkin.deck.urine.tip.5', 'checkin.deck.line.logged']);
    expect(r.marks.map((m) => m[0])).toEqual(['wake']);
  });

  it('after waking near breakfast: the breakfast check-in counts as done too', () => {
    const r = finishDeck({ slot: 'wake', a: {}, done: {}, routine: R, dayKey: DAY, now: when(8, 10), qtyWord });
    expect(r.marks.map((m) => m[0])).toEqual(['breakfast', 'wake']);
    expect(r.checkin).toBeNull();
    expect(r.meals).toBeNull();
  });

  it('meal times are saved only when the meals card was answered', () => {
    const r = finishDeck({ slot: 'wake', a: { meals: { breakfast: '09:00' } }, done: {}, routine: R, dayKey: DAY, now: when(7), qtyWord });
    expect(r.meals).toBeNull();
  });

  it('before a meal: logs the last meal with its portion, moves the meal time and saves the signals', () => {
    const r = finishDeck({
      slot: 'dinner',
      a: { food_lunch: { items: ['rice', 'dal'], qty: 'light' }, time_dinner: 2, signals: { headache: true, fine: false } },
      done: {},
      routine: R,
      dayKey: DAY,
      now: when(20),
      qtyWord,
    });
    const food = r.ops.find((o) => o.table === 'food');
    expect(food).toMatchObject({ table: 'food', meal: 'lunch', text: 'rice, dal (light)' });
    expect(r.meals?.dinner).toBe('21:00');
    expect(r.ops.some((o) => o.table === 'feel')).toBe(true);
    expect(r.lines.map((l) => l.key)).toEqual(['checkin.deck.line.mealLogged', 'checkin.deck.line.moved', 'checkin.deck.line.sip']);
  });

  it('a skipped meal and no meal today are said, not logged', () => {
    const r = finishDeck({ slot: 'lunch', a: { food_breakfast: { items: [], qty: 'skipped' }, time_lunch: 5 }, done: {}, routine: R, dayKey: DAY, now: when(12, 30), qtyWord });
    expect(r.ops).toEqual([]);
    expect(r.lines.map((l) => l.key)).toEqual(['checkin.deck.line.skippedMeal', 'checkin.deck.line.noMeal']);
  });

  it("before sleep: the day's face goes to How I feel and to-dos for tomorrow are counted", () => {
    const r = finishDeck({ slot: 'sleep', a: { dayface: 0, tomorrow: ['call mum', 'gym'] }, done: {}, routine: R, dayKey: DAY, now: when(22), qtyWord });
    expect(r.ops).toEqual([{ table: 'feel', answers: { mood: 4 }, at: null }]);
    expect(r.lines).toEqual([{ key: 'checkin.deck.line.todos', params: { count: 2 } }]);
  });
});

describe('the last card and Later', () => {
  it('names the user after waking and says when the next check-in comes', () => {
    const d = doneCard('wake', [], R, { done: { wake: true } }, 'Asha Rao', when(7));
    expect(d.head).toBe('checkin.deck.doneCard.wakeName');
    expect(d.name).toBe('Asha');
    expect(d.next?.slot).toBe('breakfast');
  });

  it('says nothing about a next check-in after the evening one', () => {
    expect(doneCard('sleep', [], R, { done: {} }, '', when(22)).next).toBeNull();
    expect(doneCard('lunch', [], R, { done: {} }, null, when(12, 30)).head).toBe('checkin.deck.doneCard.lunch');
  });

  it('Later with cards left snoozes that check-in for 45 minutes', () => {
    const z = laterSnooze('wake', true, DAY, when(7));
    expect(z).toEqual({ day: DAY, slot: 'wake', until: when(7).getTime() + SNOOZE_MS });
    expect(isSnoozed(z, 'wake', DAY, when(7, 30))).toBe(true);
    expect(isSnoozed(z, 'wake', DAY, when(7, 50))).toBe(false);
    expect(isSnoozed(z, 'lunch', DAY, when(7, 30))).toBe(false);
    expect(laterSnooze('wake', false, DAY, when(7))).toBeNull();
  });
});
