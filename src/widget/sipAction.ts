// "Drank X ml" on the Next sip, Timeline and water widgets: logs the next sip right in the widget task, without
// opening the app (Daily Log Next logs it in place too). It reuses the notification buttons' code: handleDone for a
// planned sip and handleBottleDone for a bottle step, so a widget tap and a notification Done never log one sip twice.
import { getDb, setSetting } from '../db';
import { dayKey } from '../lib/day';
import { logWater, removeWater, type LoggedResult } from '../lib/waterActions';
import { homeBottleStep } from '../home/model';
import { handleBottleDone } from '../reminders/bottleActions';
import { bottleDeps, deps, resyncReminders } from '../reminders/sync';
import { loadBottle } from '../water/bottleStore';
import { writeLastTap, type TapReason } from './diagnostics';
import { buildLogNextUrl, handleWidgetLink } from './link';
import { STALE_MS } from './state';
import { readSnapshot } from './store';

import { SIP_UNDO_MS } from './sipNote';

export { SIP_LOG, SIP_UNDO, SIP_UNDO_MS } from './sipNote';
/** A second's grace after the 5 seconds of Undo covers a slow tap. */
const SIP_UNDO_GRACE_MS = 1_000;

/** What a "Drank" button carries: the sip's slot, its ml and when the widget was drawn. */
export type SipTapData = { slot: string; ml: number; at: number };
/** `key` frees the sip again on Undo (the same "done" mark the notification button sets). */
export type SipLogged = { id: string; userId: string; ml: number; at: number; key: string };
export type SipNoticeReason = Extract<TapReason, 'already_logged' | 'stale' | 'bad_link' | 'save_failed' | 'signed_out'>;
export type SipOutcome = { kind: 'logged'; logged: SipLogged } | { kind: 'notice'; reason: SipNoticeReason };

const WATER_SLOT = /^water:\d{4}-\d{2}-\d{2}:\d{4}$/;
const BOTTLE_SLOT = /^bottle:(\d{4}-\d{2}-\d{2}):(\d+)\.(\d+)$/;
/** The "done" marks a sip may set: reminders/actions.ts (water) and reminders/bottleActions.ts (bottle). */
const DONE_KEY = /^(reminder\.done:water:\d{4}-\d{2}-\d{2}:\d{4}|bottle\.done:\d+:\d+)$/;
const waterDoneKey = (slot: string) => `reminder.done:${slot}`;
const bottleDoneKey = (start: number, step: number) => `bottle.done:${start}:${step}`;

const noDismiss = async () => undefined;

function readTap(data: unknown): SipTapData | null {
  const d = data as Partial<SipTapData> | null | undefined;
  if (!d || typeof d.slot !== 'string' || typeof d.ml !== 'number' || !Number.isInteger(d.ml) || d.ml <= 0 || typeof d.at !== 'number') return null;
  return { slot: d.slot, ml: d.ml, at: d.at };
}

const stale = (tap: SipTapData, day: string, now: Date) => now.getTime() - tap.at > STALE_MS || tap.at > now.getTime() + 5 * 60_000 || day !== dayKey(now);

async function note(now: Date, reason: SipNoticeReason): Promise<SipOutcome> {
  await writeLastTap({ at: now.getTime(), result: reason === 'save_failed' || reason === 'bad_link' ? 'failed' : 'opened', reason });
  return { kind: 'notice', reason };
}

/** Logs the sip a widget button shows, for the signed-in user. Every outcome is written to "Last widget tap". */
export async function logSipFromWidget(data: unknown, now: Date = new Date()): Promise<SipOutcome> {
  const snap = await readSnapshot();
  if (!snap) return note(now, 'signed_out');
  const tap = readTap(data);
  if (!tap) return note(now, 'bad_link');
  if (WATER_SLOT.test(tap.slot)) {
    const db = await getDb();
    let saved: LoggedResult | null = null;
    const outcome = await handleWidgetLink(buildLogNextUrl(tap), snap.u, snap.k, {
      ...deps(db),
      dismiss: noDismiss,
      logWater: async (u, ml) => {
        saved = await logWater(u, ml);
        return saved;
      },
      now: () => now,
    });
    if (outcome.kind === 'logged') return { kind: 'logged', logged: { id: outcome.result.log.id, userId: snap.u, ml: tap.ml, at: now.getTime(), key: waterDoneKey(tap.slot) } };
    return { kind: 'notice', reason: outcome.reason };
  }
  const b = BOTTLE_SLOT.exec(tap.slot);
  if (!b) return note(now, 'bad_link');
  if (stale(tap, b[1], now)) return note(now, 'stale');
  try {
    const db = await getDb();
    const { open, loggedMl } = await loadBottle(db, snap.u, now.getTime());
    const step = homeBottleStep(open, loggedMl, now);
    // Only the step the widget showed: the same bottle, the same step and the same amount. Anything else is out of date.
    if (!open || !step || (open.re ? open.re.at : open.start) !== Number(b[2]) || step.mark !== Number(b[3]) || step.ml !== tap.ml) return note(now, 'stale');
    let saved: LoggedResult | null = null;
    const done = await handleBottleDone({ kind: 'bottle', userId: snap.u, start: open.start, step: step.mark - 1, mark: step.mark, ml: step.ml, last: false, lang: snap.k }, '', {
      ...bottleDeps(db),
      dismiss: noDismiss,
      logWater: async (u, ml) => {
        saved = await logWater(u, ml);
        return saved;
      },
      now: () => now,
    });
    const got = saved as LoggedResult | null;
    if (!done || !got) return note(now, 'already_logged');
    await writeLastTap({ at: now.getTime(), result: 'logged', reason: 'saved' });
    return { kind: 'logged', logged: { id: got.log.id, userId: snap.u, ml: step.ml, at: now.getTime(), key: bottleDoneKey(open.start, step.mark - 1) } };
  } catch {
    return note(now, 'save_failed');
  }
}

/** Takes back a sip logged from a widget, only within the 5 seconds of Undo, and frees that sip again. */
export async function undoSipFromWidget(id: unknown, at: unknown, key: unknown, now: Date = new Date()): Promise<boolean> {
  if (typeof id !== 'string' || typeof at !== 'number' || typeof key !== 'string' || !DONE_KEY.test(key)) return false;
  const age = now.getTime() - at;
  if (age < 0 || age > SIP_UNDO_MS + SIP_UNDO_GRACE_MS) return false;
  const snap = await readSnapshot();
  if (!snap) return false;
  await removeWater(snap.u, id);
  // The sip is not drunk after all: a notification Done or the next widget tap may log it again.
  await setSetting(await getDb(), key, '');
  await resyncReminders(snap.u).catch(() => undefined);
  return true;
}
