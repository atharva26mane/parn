// Every applied change can be undone for a few seconds, all together.
// Ported from Daily Log (aiUndoPush / aiUndoNow). Timers are passed in so tests stay fast.

export const UNDO_MS = 5000;

export type UndoFn = () => void | Promise<void>;
type Timer = { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void };
const realTimer: Timer = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

export class UndoBatch<T = string> {
  private items: { label: T; undo: UndoFn }[] = [];
  private handle: unknown = null;

  constructor(
    private onChange: (state: { count: number; last: T | null }) => void = () => {},
    private timer: Timer = realTimer,
    private ms: number = UNDO_MS,
  ) {}

  get count(): number {
    return this.items.length;
  }

  /** Add one change. The undo window starts again. */
  push(label: T, undo: UndoFn): void {
    this.items.push({ label, undo });
    if (this.handle != null) this.timer.clear(this.handle);
    this.handle = this.timer.set(() => this.close(), this.ms);
    this.onChange({ count: this.items.length, last: label });
  }

  /** Forget the batch (window over). */
  close(): void {
    this.items = [];
    if (this.handle != null) this.timer.clear(this.handle);
    this.handle = null;
    this.onChange({ count: 0, last: null });
  }

  /** Undo every change, newest first. Returns how many were undone. A failing undo is skipped. */
  async undoAll(): Promise<number> {
    const list = this.items.slice().reverse();
    this.close();
    let n = 0;
    for (const x of list) {
      try {
        await x.undo();
        n++;
      } catch {
        // the thing changed in the meantime; leave it
      }
    }
    return n;
  }
}
