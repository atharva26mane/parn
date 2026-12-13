// The two buttons on a bottle step notification: Drank it logs that step, Snooze 10 min brings it back.
// They run without opening the app (the background task in task.ts), and after a reboot too (the phone keeps them).
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import type { OpenBottle } from '../logic/bottle';

export const BOTTLE_CATEGORY = 'parn-bottle';
export const ACTION_BOTTLE_DONE = 'bottle-done';
export const ACTION_BOTTLE_SNOOZE = 'bottle-snooze';
export const BOTTLE_SNOOZE_MINUTES = 10;
/** Snoozed steps keep their own prefix, so a resync that replaces the step reminders leaves them alone. */
export const BOTTLE_SNOOZE_PREFIX = 'bottlesnooze:';

/** What a bottle step notification carries. Stays on the phone. */
export type BottleStepData = { kind: 'bottle'; userId: string; start: number; step: number; mark: number; ml: number; last: boolean; lang: string };

export type BottleActionDeps = {
  db: Db;
  logWater: (userId: string, ml: number) => Promise<unknown>;
  loadOpen: (userId: string) => Promise<OpenBottle | null>;
  schedule: (id: string, at: Date, data: BottleStepData) => Promise<void>;
  resync: (userId: string) => Promise<void>;
  dismiss: (notificationId: string) => Promise<void>;
  now: () => Date;
};

export const isBottleStep = (x: unknown): x is BottleStepData => {
  const d = x as Partial<BottleStepData> | null;
  return !!d && d.kind === 'bottle' && typeof d.userId === 'string' && typeof d.start === 'number' && typeof d.step === 'number' && typeof d.ml === 'number' && d.ml > 0;
};

const doneKey = (d: BottleStepData) => `bottle.done:${d.start}:${d.step}`;
const inFlight = new Set<string>();

/** The same bottle is still open (not finished, dropped or replaced by a new one). */
async function stillOpen(d: BottleStepData, deps: BottleActionDeps): Promise<boolean> {
  const open = await deps.loadOpen(d.userId);
  return !!open && open.start === d.start;
}

/** Drank it: logs this step's amount once. A second tap, or a tap after the bottle closed, does nothing. */
export async function handleBottleDone(d: BottleStepData, notificationId: string, deps: BottleActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId);
  const key = doneKey(d);
  if (inFlight.has(key)) return false;
  inFlight.add(key);
  try {
    if (await getSetting(deps.db, key)) return false;
    if (!(await stillOpen(d, deps))) return false;
    await setSetting(deps.db, key, String(deps.now().getTime()));
    try {
      await deps.logWater(d.userId, d.ml);
    } catch (e) {
      await setSetting(deps.db, key, '').catch(() => undefined);
      throw e;
    }
    // The rest of the steps move to fit what is left.
    await deps.resync(d.userId).catch(() => undefined);
    return true;
  } finally {
    inFlight.delete(key);
  }
}

/** Snooze 10 min: the same step again in 10 minutes, while that bottle is still open and the step not drunk. */
export async function handleBottleSnooze(d: BottleStepData, notificationId: string, deps: BottleActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId);
  if (await getSetting(deps.db, doneKey(d))) return false;
  if (!(await stillOpen(d, deps))) return false;
  const at = new Date(deps.now().getTime() + BOTTLE_SNOOZE_MINUTES * 60_000);
  await deps.schedule(`${BOTTLE_SNOOZE_PREFIX}${d.start}:${d.step}`, at, d);
  return true;
}
