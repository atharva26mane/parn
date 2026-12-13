import { getDb } from '../db';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { handleDone, handleSnooze, type ReminderData } from './actions';
import { handleBottleDone, handleBottleSnooze, isBottleStep } from './bottleActions';
import { callsAvailable, takeCallPresses, type CallPress } from './call';
import { callLook } from './callSpec';
import { CUSTOM_SNOOZE_MINUTES, CUSTOM_SNOOZE_PREFIX } from './custom';
import { isCustomAlert, scheduleCustomCall } from './customSync';
import { bottleDeps, bottleSchedulerFor, deps, waterApiFor } from './sync';
import { handleTodoDone, handleTodoSnooze, isTodoAlert, todoScheduler } from './todoAlerts';

// Drank it / Done and Snooze on a call-like alert. The phone saves each press (Call.kt); this runs them, either from
// the background task "ParnCallAction" (index.ts) or when the app opens. Each press is taken once.

const noDismiss = async () => undefined;

const isWater = (x: unknown): x is ReminderData => {
  const d = x as Partial<ReminderData> | null;
  return !!d && typeof d.slot === 'string' && typeof d.userId === 'string' && typeof d.ml === 'number';
};

export async function runCallPress(p: CallPress): Promise<'water' | 'bottle' | 'todo' | 'custom' | 'none'> {
  const d = p.data;
  const db = await getDb();
  if (isBottleStep(d)) {
    if (p.action === 'done') await handleBottleDone(d, p.id, { ...bottleDeps(db), dismiss: noDismiss });
    else await handleBottleSnooze(d, p.id, { ...bottleDeps(db, await bottleSchedulerFor(db, d.userId, d.lang)), dismiss: noDismiss });
    return 'bottle';
  }
  if (isTodoAlert(d)) {
    const t = { db, schedule: await todoScheduler(db, d.userId, d.lang), dismiss: noDismiss, now: () => new Date() };
    if (p.action === 'done') await handleTodoDone(d, p.id, t);
    else await handleTodoSnooze(d, p.id, t);
    return 'todo';
  }
  if (isCustomAlert(d)) {
    // Done needs nothing more: the reminder was seen. Snooze brings it back in 10 minutes, still call-like.
    if (p.action === 'snooze' && callsAvailable()) {
      const look = await callLook(db, d.userId, d.lang);
      scheduleCustomCall(look, `${CUSTOM_SNOOZE_PREFIX}${d.id}`, new Date(Date.now() + CUSTOM_SNOOZE_MINUTES * 60_000), false, d);
    }
    return 'custom';
  }
  if (isWater(d)) {
    if (p.action === 'done') await handleDone(d, p.id, { ...deps(db), dismiss: noDismiss });
    else await handleSnooze(d, p.id, { ...deps(db, await waterApiFor(db, d.userId, d.lang)), dismiss: noDismiss });
    return 'water';
  }
  return 'none';
}

let running: Promise<number> | null = null;

/** Runs every saved press. Safe to call often: one run at a time, and each press is taken once. */
export function handleCallPresses(): Promise<number> {
  if (running) return running.then(() => handleCallPresses());
  running = (async () => {
    const presses = takeCallPresses();
    let water = false;
    let day = false;
    for (const p of presses) {
      try {
        const kind = await runCallPress(p);
        water = water || kind === 'water' || kind === 'bottle';
        day = day || kind === 'todo';
      } catch {
        // One failed press must not stop the others. Nothing was saved for it.
      }
    }
    // An open app shows the new log or the ticked to-do at once.
    if (water) emitWaterChanged();
    if (day) emitDayChanged();
    return presses.length;
  })().finally(() => { running = null; });
  return running;
}
