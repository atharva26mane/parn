// Tiny in-app signal: settings screens fire this after any change that should re-plan the reminders.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onRemindersChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitRemindersChanged(): void {
  listeners.forEach((fn) => fn());
}
