import * as Haptics from 'expo-haptics';

// Every user action gets a small vibration. The Settings switch "Vibration" turns them all off.
// The four kinds match Daily Log's DS.haptic(): tap, tick, success, warn.
let enabled = true;
export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

function run(fn: () => Promise<void>): void {
  if (!enabled) return;
  fn().catch(() => undefined);
}

export const haptic = {
  /** A tap on a button, chip or row. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Same as tap. Daily Log has no separate "press" kind, so both apps feel the same. */
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Moving a slider or picker one step. */
  tick: () => run(() => Haptics.selectionAsync()),
  /** Something was saved or a goal was met. */
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** A delete, or a wrong PIN. */
  warn: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  /** Older name for warn. */
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
