// What the check-in cards need from this phone: the routine, today's marks, what was eaten, recent foods and
// medicines, and today's reminders. Kept apart from the screen so it can be tested with a real database.
import { getDb, getProfile, listFoodForDay, listReminders, recentLines } from '../db';
import type { CustomReminder } from '../db/types';
import { getSleepRecord } from '../db/wellbeing';
import { getSlots, getSnooze } from '../home/prefs';
import { shiftDateKey } from '../dln/time/day';
import type { Routine, SlotId, SlotState } from '../logic/checkinSlots';
import { todayKey } from './logic';
import { getCheckInEnabled } from './prefs';
import { deckCards, eatenMeal, foodChips, isSnoozed, MEALS3, pickDeckSlot, recentWords, remindersToday, type CardsContext, type DeckCard, type Meal3 } from './deck';

export type DeckData = {
  dayKey: string;
  slot: SlotId;
  cards: DeckCard[];
  routine: Routine;
  slots: SlotState;
  name: string;
  /** food chips for each meal */
  foods: Record<Meal3, string[]>;
  /** recent medicines, most used first */
  meds: string[];
  reminders: CustomReminder[];
};

/** The slot after a meal, whose food card answers it (Daily Log Next `eaten`). */
const ANSWERED_IN: Record<Meal3, SlotId> = { breakfast: 'lunch', lunch: 'dinner', dinner: 'sleep' };

export async function routineAndContext(userId: string, now: Date): Promise<{ dayKey: string; routine: Routine; slots: SlotState; ctx: CardsContext; name: string; enabled: boolean }> {
  const db = await getDb();
  const dayKey = todayKey(now);
  const [profile, slots, sleep, food, enabled] = await Promise.all([getProfile(db, userId), getSlots(db, userId, dayKey), getSleepRecord(db, userId, dayKey), listFoodForDay(db, userId, dayKey), getCheckInEnabled(db, userId)]);
  const routine: Routine = {
    wake: profile?.wake_time ?? null,
    bed: profile?.sleep_time ?? null,
    meals: { breakfast: profile?.breakfast_time ?? undefined, lunch: profile?.lunch_time ?? undefined, dinner: profile?.dinner_time ?? undefined },
  };
  const eatenFood = food.map((f) => ({ meal: f.meal, at: new Date(f.logged_at) }));
  const ctx: CardsContext = {
    // A skipped welcome still gets the sleep card, as in Daily Log Next.
    welcomeAnswered: !!sleep && !sleep.skipped && sleep.quality != null,
    eaten: (m) => !!slots.answers?.[ANSWERED_IN[m]]?.[`food_${m}`] || eatenMeal(m, routine, eatenFood),
  };
  return { dayKey, routine, slots, ctx, name: profile?.name ?? '', enabled };
}

/** Builds a check-in, or null when there is none to show (no slot, or no cards). */
export async function loadDeck(userId: string, now: Date, force: boolean, slot?: SlotId | null): Promise<DeckData | null> {
  const db = await getDb();
  const base = await routineAndContext(userId, now);
  const sl = pickDeckSlot(base.routine, base.slots, now, force, slot);
  if (!sl) return null;
  const cards = deckCards(sl, base.ctx);
  if (!cards.length) return null;
  const [recent, reminders] = await Promise.all([recentLines(db, userId, shiftDateKey(base.dayKey, -20)), listReminders(db, userId)]);
  const foodWords = recentWords(recent.filter((r) => r.cat === 'food').map((r) => r.text));
  const foods = Object.fromEntries(MEALS3.map((m) => [m, foodChips(foodWords, m)])) as Record<Meal3, string[]>;
  const meds = recentWords(recent.filter((r) => r.cat === 'medicines').map((r) => r.text));
  return { dayKey: base.dayKey, slot: sl, cards, routine: base.routine, slots: base.slots, name: base.name, foods, meds, reminders: remindersToday(reminders, now) };
}

/** Should the cards pop up by themselves now: on, not snoozed, and a check-in is open. */
export async function autoDeckSlot(userId: string, now: Date): Promise<SlotId | null> {
  const db = await getDb();
  const base = await routineAndContext(userId, now);
  if (!base.enabled) return null;
  const sl = pickDeckSlot(base.routine, base.slots, now, false, null);
  if (!sl) return null;
  if (isSnoozed(await getSnooze(db, userId), sl, base.dayKey, now)) return null;
  return deckCards(sl, base.ctx).length ? sl : null;
}

export async function reloadReminders(userId: string, now: Date): Promise<CustomReminder[]> {
  return remindersToday(await listReminders(await getDb(), userId), now);
}
