// ===================== HOOK POINT: battery saver source =====================
// Parn rule 9: animations turn static in battery saver. App.tsx passes `!useBatterySaver()` to
// <MotionProvider>, so every part that checks useMotionEnabled() goes still when this returns true.
//
// Today nothing reports battery saver, so this always returns false and only the phone's
// Reduce Motion stops movement. To wire it up later, return the phone's power-saver state here
// (for example expo-battery's useLowPowerMode(), or a small method on Parn's own ParnAlarm module
// that reads PowerManager.isPowerSaveMode()). That needs a new native module or package and an
// APK build, so it is left out on purpose. Nothing else has to change.
// ============================================================================

/** True while the phone is in battery saver. Not wired yet: always false (see the note above). */
export function useBatterySaver(): boolean {
  return false;
}
