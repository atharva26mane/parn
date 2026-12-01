import { dayKey } from '../lib/day';
import type { WidgetSnapshot } from './snapshot';

export const STALE_MS = 2 * 60 * 60 * 1000;

export type WidgetView =
  | { kind: 'start' }
  | { kind: 'stale' }
  | { kind: 'goalReached'; snapshot: WidgetSnapshot }
  | { kind: 'beforeWake'; snapshot: WidgetSnapshot }
  | { kind: 'noMore'; snapshot: WidgetSnapshot }
  | { kind: 'normal'; snapshot: WidgetSnapshot };

/** What the widget shows right now. Decided at draw time, so old numbers never look current. */
export function resolveView(snapshot: WidgetSnapshot | null, now: Date): WidgetView {
  if (!snapshot) return { kind: 'start' };
  if (now.getTime() - snapshot.at > STALE_MS || snapshot.at > now.getTime() + 5 * 60_000 || snapshot.d !== dayKey(now) || snapshot.s === 'invalid') return { kind: 'stale' };
  if (snapshot.s === 'goalReached') return { kind: 'goalReached', snapshot };
  if (snapshot.s === 'beforeWake') return { kind: 'beforeWake', snapshot };
  if (snapshot.s === 'noMore' || !snapshot.n) return { kind: 'noMore', snapshot };
  return { kind: 'normal', snapshot };
}
