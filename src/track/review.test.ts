import i18n from '../i18n';
import { createTestDb } from '../db/testDb';
import type { AllData, Entry } from '../dln/storage/types';
import { fallbackReview, makeReview, parseReview, reviewBody, reviewOf, reviewSave, reviewTime, weekNumbers, type WeekInput } from './review';
import { setAiOn } from '../ai/aiPrefs';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const t = i18n.getFixedT('en');
const e = (id: string, cat: string, text: string, time: string): Entry => ({ id, cat, text, time, createdAt: 0 });
// Sunday 20 Dec 2026; the week starts Monday 14 Dec.
const sun = (h: number) => new Date(2026, 11, 20, h);
const key = (d: number) => `2026-12-${d}`;

const input = (over: Partial<WeekInput> = {}): WeekInput => ({ data: {}, target: 2500, cutoff: '16:00', doneDays: [], open: 0, habits: [], ticks: new Set(), meds: [], taken: {}, ...over });

describe('weekly review', () => {
  it('is shown from 6 PM on Sunday until the day ends at 4 AM', () => {
    expect(reviewTime(sun(17))).toBe(false);
    expect(reviewTime(sun(18))).toBe(true);
    expect(reviewTime(new Date(2026, 11, 21, 3))).toBe(true);
    expect(reviewTime(new Date(2026, 11, 21, 5))).toBe(false);
    expect(reviewTime(new Date(2026, 11, 19, 20))).toBe(false);
  });

  it('counts the week: water goal days, to-dos, habits, sleep, late caffeine and doses', () => {
    const data: AllData = {};
    for (let d = 14; d <= 20; d++) data[key(d)] = [e(`w${d}`, 'water', d <= 18 ? 'water 2600ml' : 'water 1000ml', '12:00')];
    data[key(15)].push(e('s', 'sleep', 'slept 23:00 woke 06:00', '06:00'), e('c', 'food', 'snack: Coffee', '19:00'));
    const habits = [{ id: 'h1', name: 'Walk', icon: 'walk' as const, days: [], created: key(1) }];
    const meds = [{ id: 'm1', name: 'Vit D', dose: '', times: ['09:00'], days: [], stock: null, low: null, on: true }];
    const n = weekNumbers(input({ data, doneDays: [key(15), key(16), '2026-12-10'], open: 2, habits, ticks: new Set([`h1:${key(14)}`, `h1:${key(15)}`]), meds: meds as WeekInput['meds'], taken: { [key(14)]: new Set(['m1@09:00']) } }), sun(19));
    expect(n).toMatchObject({ monday: key(14), days: 7, goalDays: 5, todosDone: 2, todosOpen: 2, habitsDone: 2, habitsDue: 7, sleepNights: 1, sleepAvg: 7, lateCaf: 1, dosesTaken: 1, dosesDue: 7 });
  });

  it('writes three lines from the numbers when the AI is off, in the app language', () => {
    const n = weekNumbers(input(), sun(19));
    const r = fallbackReview({ ...n, goalDays: 5, days: 7, lateCaf: 3 }, 2500, t, 1);
    expect(r).toEqual({ well: 'You reached your water goal on 5 days this week.', slipped: 'Caffeine came after your cutoff on 3 days.', next: 'Try your last chai or coffee before your cutoff.', ai: false, at: 1 });
    const low = fallbackReview({ ...n, days: 7, goalDays: 1 }, 2500, t, 1);
    expect(low.slipped).toBe('Water fell short of 2500 ml on 6 days.');
    expect(low.next).toBe('Try one glass of water before lunch every day.');
  });

  it('sends the AI only the numbers, and reads its three lines', () => {
    const body = reviewBody(weekNumbers(input(), sun(19)), 2500, 'hi');
    expect(JSON.stringify(body)).toContain('Write in this language: hi');
    expect(parseReview('```json\n{"well":"Good water 🎉","slipped":"Sleep","next":"Walk"}\n```', 5)).toEqual({ well: 'Good water', slipped: 'Sleep', next: 'Walk', ai: true, at: 5 });
    expect(parseReview('{"well":"x"}', 5)).toBeNull();
    expect(parseReview('not json', 5)).toBeNull();
  });

  it('keeps one review a week (the last 8), and uses the AI only when it is on', async () => {
    const db = await createTestDb();
    const invoke = jest.fn(async () => ({ data: { text: '{"well":"A","slipped":"B","next":"C"}' }, error: null }));
    const first = await makeReview(db, 'u', sun(19), t, 'en', invoke);
    expect(first.ai).toBe(false);
    expect(invoke).not.toHaveBeenCalled();
    expect(await makeReview(db, 'u', sun(20), t, 'en', invoke)).toEqual(first);
    await setAiOn(db, 'u', true);
    const next = await makeReview(db, 'u', new Date(2026, 11, 27, 19), t, 'en', invoke);
    expect(next).toMatchObject({ well: 'A', slipped: 'B', next: 'C', ai: true });
    for (let i = 0; i < 9; i++) await reviewSave(db, 'u', `2027-0${Math.floor(i / 3) + 1}-1${i % 3}`, next);
    expect(await reviewOf(db, 'u', '2026-12-14')).toBeNull();
  });
});
