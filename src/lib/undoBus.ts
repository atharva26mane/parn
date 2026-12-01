import type { LoggedItem } from './dailyActions';

// Any screen can offer the 5-second undo after a delete; the toast lives in AppTabs.
type Listener = (item: LoggedItem) => void;
const listeners = new Set<Listener>();

export function onUndoOffer(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function offerUndo(item: LoggedItem): void {
  listeners.forEach((fn) => fn(item));
}
