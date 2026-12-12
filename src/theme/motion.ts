import { createContext, createElement, useContext, type ReactNode } from 'react';
import { Easing, useReducedMotion } from 'react-native-reanimated';

// Motion tokens. Use these only; never type a duration in a component.
export const motion = {
  fast: 120, // press, chip, focus
  base: 220, // toggle, check, fade
  slow: 420, // sheet, toast, screen change
  ring: 700, // ring fill, count-up
  ease: Easing.bezier(0.2, 0.8, 0.2, 1),
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  pressScale: 0.96,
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
