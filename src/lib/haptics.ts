import * as Haptics from 'expo-haptics';

// Every user action gets a small vibration. The Settings switch "Vibration" turns them all off.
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
  /** A firmer press: the main action, the + button. */
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Moving a slider or picker one step. */
  tick: () => run(() => Haptics.selectionAsync()),
  /** Something was saved or a goal was met. */
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** A delete, or a wrong PIN. */
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
