// Daily Log Next's onboarding has its own fixed cream look, not the person's theme
// (DLN src/design/legacy/01-main.css, ".onb" rules). Only Volcano swaps the green accent for its orange.
// Values are DLN's exact colours; the screen takes every colour from here.
import { C } from '../design/jsPalette';

export type OnbLook = {
  bgTop: string;
  bgBottom: string;
  ink: string;
  sub: string;
  primary: string;
  onPrimary: string;
  primaryShadow: string;
  accent: string;
  onAccent: string;
  done: string;
  dotRest: string;
  field: string;
  fieldLine: string;
  chipLine: string;
  cardLine: string;
  track: string;
  thumbRing: string;
  thumbShadow: string;
  dragShadow: string;
};

const CREAM: OnbLook = {
  bgTop: C.c_fefae0,
  bgBottom: '#eef2dc',
  ink: '#2c3a28',
  sub: C.c_5f6f52,
  primary: '#2e3c2a',
  onPrimary: C.c_fefae0,
  primaryShadow: '0px 8px 20px rgba(46, 60, 42, 0.28)',
  accent: C.c_40513b,
  onAccent: C.c_fefae0,
  done: '#81a37e',
  dotRest: 'rgba(64, 81, 59, 0.2)',
  field: '#ffffff',
  fieldLine: 'rgba(64, 81, 59, 0.2)',
  chipLine: 'rgba(64, 81, 59, 0.16)',
  cardLine: 'rgba(64, 81, 59, 0.12)',
  track: 'rgba(64, 81, 59, 0.18)',
  thumbRing: C.c_fefae0,
  thumbShadow: '0px 3px 10px rgba(0, 0, 0, 0.3)',
  dragShadow: '0px 12px 28px rgba(0, 0, 0, 0.22)',
};

/** Volcano: picked chips, the current dot, slider thumb, rank numbers and the main button turn orange. */
const VOLCANO: OnbLook = {
  ...CREAM,
  primary: '#e8641a',
  onPrimary: '#ffffff',
  primaryShadow: '0px 8px 20px rgba(232, 100, 26, 0.35)',
  accent: '#e8641a',
  onAccent: C.c_fefae0,
};

export function onbLook(themeName: string): OnbLook {
  return themeName === 'volcano' ? VOLCANO : CREAM;
}

/** DLN's onboarding motion: the step body slides up 14 px and fades in over 280 ms (ease-out); dots grow over 250 ms. */
export const ONB_MOTION = { bodyIn: 280, bodyRise: 14, dots: 250 } as const;

/** DLN's onboarding sizes (px). */
export const ONB_SIZE = {
  primary: 56,
  input: 58,
  chip: 60,
  row: 48,
  rankRow: 58,
  rankGap: 8,
  rankNum: 26,
  grip: 48,
  dot: 8,
  dotOn: 26,
  track: 10,
  thumb: 36,
  thumbRing: 4,
  textArea: 120,
  border: 2,
  radiusField: 18,
  radiusButton: 20,
  chipIcon: 30,
} as const;
