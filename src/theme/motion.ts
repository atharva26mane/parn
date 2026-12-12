import { createContext, createElement, useContext, type ReactNode } from 'react';
import { Easing, useReducedMotion } from 'react-native-reanimated';

// Motion tokens, copied from Daily Log's design kit (--dur-*, --ease-*, --press-scale). Never type a duration in a component.
// With reduced motion or battery saver, nothing moves: fades only (Daily Log rule 6).
export const motion = {
  fast: 120, // press, chip, focus (--dur-fast)
  base: 220, // toggle, check, fade, tab icon (--dur-med)
  slow: 380, // sheet, toast, ring fill, screen change (--dur-slow)
  ring: 380, // ring fill uses --dur-slow in Daily Log
  ease: Easing.bezier(0.2, 0.8, 0.2, 1), // --ease-out
  easeSpring: Easing.bezier(0.34, 1.56, 0.64, 1), // --ease-spring: a small overshoot
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  pressScale: 0.97, // --press-scale
} as const;

// The app switches motion off for battery saver by wrapping the tree in <MotionProvider enabled={false}>.
const MotionContext = createContext<boolean>(true);
export function MotionProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return createElement(MotionContext.Provider, { value: enabled }, children);
}
/** False when the phone's Reduce Motion is on or the app turned motion off (battery saver). */
export function useMotionEnabled(): boolean {
  const reduced = useReducedMotion();
  const allowed = useContext(MotionContext);
  return allowed && !reduced;
}
