import { dayKey } from '../lib/day';
import type { LoggedResult } from '../lib/waterActions';
import { handleDone, type ActionDeps } from '../reminders/actions';
import { CUSTOM_MAX_ML, CUSTOM_MIN_ML } from '../lib/water';
import { writeLastTap, type LastTap, type TapReason, type TapResult } from './diagnostics';
import { STALE_MS } from './state';

// The widget's "Log next sip" button opens the app with this link. The app logs the sip, then shows the normal undo.
// (A background tap needs Android to start the app's process and a work job; that cannot be guaranteed on every phone.)
export const LINK_PREFIX = 'parn://widget/log-next';
/** Every other widget tap (body, or the button when there is no sip to log) opens the app with this link, so each tap leaves a line in "Last widget tap". */
export const LINK_OPEN = 'parn://widget/open';
export const WIDGET_LINK_ROOT = 'parn://widget/';
/** Opens the app on one screen (Daily Log Next's widgets open Water or To-do). The `go` names match the notifications' `go`. */
export const LINK_OPEN_WATER = `${LINK_OPEN}/water`;
export const LINK_OPEN_TODO = `${LINK_OPEN}/todo`;
export type WidgetGo = 'water' | 'todo';
const SLOT = /^water:\d{4}-\d{2}-\d{2}:\d{4}$/;

export type LinkParts = { slot: string; ml: number; at: number };

export function buildLogNextUrl(parts: LinkParts): string {
  return `${LINK_PREFIX}?slot=${encodeURIComponent(parts.slot)}&ml=${parts.ml}&at=${parts.at}`;
}

export const isWidgetLink = (url: string | null | undefined): url is string => typeof url === 'string' && url.startsWith(WIDGET_LINK_ROOT);
export const isLogNextLink = (url: string): boolean => url.startsWith(LINK_PREFIX);

/** The screen a widget link asks for, or null for Home. For the app's navigation to route widget taps. */
export function widgetLinkGo(url: string | null | undefined): WidgetGo | null {
  if (url === LINK_OPEN_WATER) return 'water';
  if (url === LINK_OPEN_TODO) return 'todo';
  return null;
}

/** Null when the link is damaged. Only checks the shape; staleness is checked when it is used. */
export function parseLogNextUrl(url: string): LinkParts | null {
  const query = url.split('?')[1] ?? '';
  const get = (name: string) => query.split('&').map((p) => p.split('=')).find(([k]) => k === name)?.[1];
  let slot: string;
  try {
    slot = decodeURIComponent(get('slot') ?? '');
  } catch {
    return null;
  }
  const ml = Number(get('ml'));
  const at = Number(get('at'));
  if (!SLOT.test(slot) || !Number.isInteger(ml) || ml < CUSTOM_MIN_ML || ml > CUSTOM_MAX_ML || !Number.isFinite(at)) return null;
  return { slot, ml, at };
}

export type LinkOutcome =
  | { kind: 'logged'; result: LoggedResult }
  | { kind: 'notice'; reason: Extract<TapReason, 'already_logged' | 'stale' | 'bad_link' | 'save_failed'> };

export type LinkDeps = Omit<ActionDeps, 'logWater'> & { logWater: (userId: string, ml: number) => Promise<LoggedResult> };

const record = (now: Date, result: TapResult, reason: TapReason): Promise<void> => writeLastTap({ at: now.getTime(), result, reason } satisfies LastTap);

/**
 * Runs a widget "Log next sip" link for the signed-in user. Logs the planned amount once (same code and once-per-sip
 * guard as the notification Done button). Every outcome is written to the "Last widget tap" line and returned,
 * so a failed tap is never silent. Does not depend on anything but the deps it is given.
 */
export async function handleWidgetLink(url: string, userId: string, lang: string, deps: LinkDeps): Promise<LinkOutcome> {
  const now = deps.now();
  const parts = parseLogNextUrl(url);
  if (!parts) {
    await record(now, 'failed', 'bad_link');
    return { kind: 'notice', reason: 'bad_link' };
  }
  const stale = now.getTime() - parts.at > STALE_MS || parts.at > now.getTime() + 5 * 60_000 || parts.slot.split(':')[1] !== dayKey(now);
  if (stale) {
    await record(now, 'opened', 'stale');
    return { kind: 'notice', reason: 'stale' };
  }
  let saved: LoggedResult | null = null;
  try {
    const done = await handleDone({ userId, slot: parts.slot, ml: parts.ml, lang, notAfter: now.getTime() }, '', {
      ...deps,
      dismiss: async () => undefined,
      logWater: async (u, ml) => { saved = await deps.logWater(u, ml); return saved; },
    });
    if (done && saved) {
      await record(now, 'logged', 'saved');
      return { kind: 'logged', result: saved };
    }
    await record(now, 'opened', 'already_logged');
    return { kind: 'notice', reason: 'already_logged' };
  } catch {
    await record(now, 'failed', 'save_failed');
    return { kind: 'notice', reason: 'save_failed' };
  }
}
