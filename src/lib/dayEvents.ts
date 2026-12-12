// Tiny in-app signal for everything that is not water (food, medicine, activity, notes, to-dos, reminders):
// Home and History refresh when it fires. Water keeps its own signal (waterEvents.ts) because it also starts a sync.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onDayChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitDayChanged(): void {
  listeners.forEach((fn) => fn());
}
