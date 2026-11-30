import { handleDone, type ActionDeps } from '../reminders/actions';
import type { WidgetSnapshot } from './snapshot';
import { resolveView } from './state';

/**
 * "Log next sip". Uses the notification Done button's code (handleDone), so it logs the planned amount once,
 * queued for sync, and shares the same once-per-sip guard. The user id comes from the saved snapshot, as the
 * notification's own data does for Done. Returns false when nothing was logged (no user, stale, no sip, or already done).
 */
export async function logNextSip(snapshot: WidgetSnapshot | null, deps: ActionDeps): Promise<boolean> {
  const view = resolveView(snapshot, deps.now());
  if (view.kind !== 'normal' || !view.snapshot.n) return false;
  const { u, n, k } = view.snapshot;
  return handleDone({ userId: u, slot: n.slot, ml: n.ml, lang: k, notAfter: deps.now().getTime() }, '', deps);
}
