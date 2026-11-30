// Tiny in-app signal: any screen that shows water totals refreshes when this fires.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onWaterChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitWaterChanged(): void {
  listeners.forEach((fn) => fn());
}
