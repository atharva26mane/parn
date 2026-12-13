// Saves a finished check-in (Daily Log Next `saveDeck`) onto Parn's records, in its order: meal times, the
// check-in row, the records, then the marks. The answers themselves stay on this phone with the day's marks.
import { getDb, saveAnswer, saveProfile } from '../db';
import { saveOps } from '../home/saveCards';
import { getSlots, markSlot } from '../home/prefs';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { loadPlan } from '../lib/planData';
import { emitRemindersChanged } from '../reminders/events';
import type { Routine, SlotId, SlotState } from '../logic/checkinSlots';
import { finishDeck, type Line } from './deck';

export type SaveDeckInput = {
  userId: string;
  slot: SlotId;
  a: Record<string, unknown>;
  done: Record<string, boolean>;
  routine: Routine;
  dayKey: string;
  qtyWord: (q: string) => string;
  now?: Date;
};

/** The water line Daily Log Next puts first after a morning check-in: today's goal, its change and the next sip. */
export function waterLine(goalMl: number, goalPct: number, next: { ml: number; at: Date } | null): Line {
  const time = next ? `${next.at.getHours()}:${String(next.at.getMinutes()).padStart(2, '0')}` : '';
  const pct = goalPct ? `${goalPct > 0 ? '+' : ''}${goalPct}%` : '';
  const key = `checkin.deck.line.water${pct ? 'Pct' : ''}${next ? 'Next' : ''}`;
  return { key, params: { ml: String(goalMl).replace(/\B(?=(\d{3})+(?!\d))/g, ','), pct, next: next?.ml ?? 0, time } };
}

export async function saveDeck(i: SaveDeckInput): Promise<{ lines: Line[]; after: SlotState }> {
  const now = i.now ?? new Date();
  const db = await getDb();
  const r = finishDeck({ slot: i.slot, a: i.a, done: i.done, routine: i.routine, dayKey: i.dayKey, now, qtyWord: i.qtyWord });
  const lines = r.lines.slice();
  if (r.meals) {
    await saveProfile(db, i.userId, { breakfast_time: r.meals.breakfast, lunch_time: r.meals.lunch, dinner_time: r.meals.dinner }, now);
    emitRemindersChanged();
  }
  if (r.checkin) await saveAnswer(db, i.userId, i.dayKey, r.checkin, now);
  if (r.ops.length) await saveOps(i.userId, r.ops, now);
  for (const [slot, val] of r.marks) await markSlot(db, i.userId, i.dayKey, slot, val);
  if (i.slot === 'wake' && ['sleep', 'urine', 'thirst', 'activity'].some((k) => i.a[k] != null)) {
    try {
      const { plan } = await loadPlan(db, i.userId, now, i.dayKey);
      lines.unshift(waterLine(plan.goalMl, plan.goalPct, plan.nextSip));
    } catch {
      // The plan line is a nice extra; the check-in is saved either way.
    }
  }
  emitDayChanged();
  emitWaterChanged();
  return { lines, after: await getSlots(db, i.userId, i.dayKey) };
}
