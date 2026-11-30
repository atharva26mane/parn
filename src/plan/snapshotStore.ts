import type { PlanSnapshot } from './reason';

// In-memory only: the "why" text resets to the plain plan after the app restarts.
const store = new Map<string, PlanSnapshot>();

export function getSnapshot(userId: string): PlanSnapshot | null {
  return store.get(userId) ?? null;
}

export function setSnapshot(userId: string, snapshot: PlanSnapshot): void {
  store.set(userId, snapshot);
}
