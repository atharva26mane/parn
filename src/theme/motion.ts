/*
 * Motion for Parn, copied from Daily Log Next (DLN). How to use it (other lanes, read this):
 *
 * 1. Is motion on?  `const animate = useMotionEnabled();`
 *    False when the phone asks for reduced motion, or when the app turns motion off (battery saver,
 *    see useBatterySaver in ./battery.ts). When false, every loop must stop on its end frame
 *    (cancelAnimation, then set the end value) and one-shot moves become a plain fade or nothing.
 *    Also pause loops on screens that are not focused (useIsFocused).
 *
 * 2. Page enter (DLN hx-anim, Home and Water, every visit): cards rise 10 px over 280 ms, 40 ms apart (max 160 ms).
 *      const replay = useFocusReplayKey();          // from '../theme/useFocusReplayKey'
 *      <Animated.View key={`hero-${replay}`} entering={pageEnter(0, animate)}>...</Animated.View>
 *      <Animated.View key={`next-${replay}`} entering={pageEnter(1, animate)}>...</Animated.View>
 *    More and Settings (rise 8 px, 220 ms): `entering={pageEnterSoft(animate)}` on one wrapper, keyed the same way.
 *    New rows in a list (DLN enter(), 8 px, 220 ms, 30 ms apart): `entering={listEnter(i, animate)}`.
 *
 * 3. Pop (DLN pop(): scale 1, 1.08, 1 over 380 ms; with motion off, opacity 0.4 to 1):
 *      const popStyle = usePop(value);             // pops each time `value` changes, never on first render
 *      <Animated.View style={popStyle}>...</Animated.View>
 *    On a press instead of a value: `const { style, play } = usePopAnim();` then call play().
 *    Next up Log button (DLN hx-pop: 1, 0.94, 1.04, 1 over 360 ms): `usePopAnim('hxPop')`.
 *
 * 4. Bell ring (DLN hxRing: 900 ms wobble when the count goes up, not on first show):
 *      const ring = useBellRing(count);
 *      <Animated.View style={ring}><Bell /></Animated.View>
 *
 * 5. Sparkles (DLN glimmer, 22 dots and stars flying out from a point, 900 ms):
 *      import { Glimmer } from '../components/kit';
 *      {burst ? <Glimmer key={burst.id} x={burst.x} y={burst.y} onDone={() => setBurst(null)} /> : null}
 *    Put it in a parent with position relative; x and y are in that parent's coordinates. Draws nothing
 *    with motion off (DLN draws nothing either), and still calls onDone.
 *
 * 6. Sheets, toasts, fills: use the tokens below (motion.sheetOpen, motion.sheetClose, motion.fillMs, ...).
 *    Never type a duration or a bezier in a component.
 */
import { createContext, createElement, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Easing, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

const ease = Easing.bezier(0.2, 0.8, 0.2, 1); // --ease-out
const easeSpring = Easing.bezier(0.34, 1.56, 0.64, 1); // --ease-spring: a small overshoot
const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1); // sheet backdrop, toast and undo bar in
const easeIn = Easing.bezier(0.7, 0, 0.84, 0); // sheet close (DLN 01-main.css:1300)
const sheetEase = Easing.bezier(0.32, 0.72, 0, 1); // sheet open (DLN 01-main.css:1301)
const enterEase = Easing.bezier(0.2, 0.7, 0.2, 1); // hxIn page enter
const hxPopEase = Easing.bezier(0.3, 0.7, 0.3, 1.3); // hxPop
const bellEase = Easing.bezier(0.36, 0.07, 0.19, 0.97); // hxRing
const glimEase = Easing.bezier(0.15, 0.7, 0.3, 1); // .glim sparkles

// Motion tokens, copied from Daily Log's design kit (--dur-*, --ease-*, --press-scale) and DLN's legacy sheet and toast CSS.
// With reduced motion or battery saver, nothing moves: fades only (Daily Log rule 6).
export const motion = {
  fast: 120, // press, chip, focus (--dur-fast)
  base: 220, // toggle, check, fade, tab icon (--dur-med)
  slow: 380, // sheet, toast, ring fill, screen change (--dur-slow)
  ring: 380, // ring fill uses --dur-slow in Daily Log
  ease,
  easeSpring,
  easeOutExpo,
  easeIn,
  enterEase,
  hxPopEase,
  bellEase,
  glimEase,
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  pressScale: 0.97, // --press-scale
  /** Bottom sheet: opens in 340 ms on (0.32,0.72,0,1), closes fast in 160 ms ease-in. */
  sheetOpen: { duration: 340, easing: sheetEase },
  sheetClose: { duration: 160, easing: easeIn },
  scrimOpen: { duration: 200, easing: easeOutExpo },
  scrimClose: { duration: 140, easing: easeIn },
  /** With motion off a sheet only fades, 100 ms linear. */
  sheetFade: { duration: 100, easing: Easing.linear },
  /** Drag to close (DLN kit BottomSheet): past 25% of the sheet's height, or faster than 0.6 px/ms after 24 px. */
  sheetDragRatio: 0.25,
  sheetDragVelocity: 600, // px/s, that is 0.6 px/ms
  sheetDragMin: 24,
  /** Kit toast: in 220 ms ease-spring, out 160 ms; stays 2.6 s, or 5 s with an action (Undo). */
  toastIn: 220,
  toastOut: 160,
  toastMs: 2600,
  toastActionMs: 5000,
  /** Water tank fill. */
  fillMs: 1400,
  /** Page enter (Home and Water): rise 10 px over 280 ms, 40 ms apart, last delay 160 ms. */
  enter: { rise: 10, duration: 280, step: 40, maxDelay: 160 },
  /** More and Settings page enter, and new list rows: rise 8 px over 220 ms (rows 30 ms apart). */
  enterSoft: { rise: 8, duration: 220, step: 30 },
  pop: 380,
  hxPop: 360,
  bell: 900,
  glimmer: 900,
} as const;

// ---------- on or off ----------

// App.tsx wraps the tree in <MotionProvider enabled={!batterySaver}>; tests can pass enabled={false}.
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

// ---------- keyframes ----------

/**
 * CSS-style keyframes for a progress p: straight lines between the stops, and past either end the first or last
 * line goes on (so an easing that overshoots, like ease-spring, overshoots the same way the browser does).
 */
export function frames(p: number, at: readonly number[], values: readonly number[]): number {
  'worklet';
  let i = 0;
  while (i < at.length - 2 && p > at[i + 1]) i++;
  const span = at[i + 1] - at[i];
  const f = span > 0 ? (p - at[i]) / span : 1;
  return values[i] + (values[i + 1] - values[i]) * f;
}

/** DLN pop(): scale 1, 1.08 at 40%, 1. */
export function popScaleAt(p: number): number {
  'worklet';
  return frames(p, [0, 0.4, 1], [1, 1.08, 1]);
}
/** DLN hxPop: scale 1, 0.94 at 40%, 1.04 at 75%, 1. */
export function hxPopScaleAt(p: number): number {
  'worklet';
  return frames(p, [0, 0.4, 0.75, 1], [1, 0.94, 1.04, 1]);
}
/** DLN hxRing, in degrees: 0, 14, -12, 8, -5, 2, 0. */
export function bellAngleAt(p: number): number {
  'worklet';
  return frames(p, [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], [0, 14, -12, 8, -5, 2, 0]);
}
/** DLN bellRings(): the bell rings only when the count goes up, never on first show (last starts at -1). */
export function bellRings(last: number, now: number): boolean {
  return now > last && last >= 0;
}

// ---------- entering animations (pass to `entering=`) ----------

type Entering = () => { initialValues: Record<string, unknown>; animations: Record<string, unknown> };

function rise(dy: number, duration: number, delay: number, easing: typeof ease): Entering {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: dy }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration, easing })),
        transform: [{ translateY: withDelay(delay, withTiming(0, { duration, easing })) }],
      },
    };
  };
}
function fadeIn(duration: number, delay = 0): Entering {
  return () => {
    'worklet';
    return { initialValues: { opacity: 0 }, animations: { opacity: withDelay(delay, withTiming(1, { duration })) } };
  };
}

/** Delay of the card at index i in a page enter: 0, 40, 80, 120, then 160 ms for the rest. */
export function pageEnterDelay(i: number): number {
  return Math.min(Math.max(0, i) * motion.enter.step, motion.enter.maxDelay);
}
/** Home and Water cards on every visit (DLN hx-anim). Nothing with motion off, as in DLN. */
export function pageEnter(i: number, animate = true): Entering | undefined {
  if (!animate) return undefined;
  return rise(motion.enter.rise, motion.enter.duration, pageEnterDelay(i), enterEase);
}
/** More and Settings: the page rises 8 px over 220 ms. A plain 220 ms fade with motion off. */
export function pageEnterSoft(animate = true): Entering {
  return animate ? rise(motion.enterSoft.rise, motion.enterSoft.duration, 0, ease) : fadeIn(motion.base);
}
/** DLN enter(): a new list row rises 8 px and fades in, 30 ms after the one before. A fade with motion off. */
export function listEnter(i = 0, animate = true): Entering {
  const delay = Math.max(0, i) * motion.enterSoft.step;
  return animate ? rise(motion.enterSoft.rise, motion.enterSoft.duration, delay, ease) : fadeIn(motion.base, delay);
}

// ---------- pop and bell hooks ----------

export type PopKind = 'pop' | 'hxPop';

function playPop(p: SharedValue<number>, kind: PopKind, animate: boolean) {
  if (!animate && kind === 'hxPop') return;
  const duration = !animate ? motion.base : kind === 'pop' ? motion.pop : motion.hxPop;
  const easing = !animate ? Easing.linear : kind === 'pop' ? easeSpring : hxPopEase;
  p.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration, easing })));
}

function usePopStyle(p: SharedValue<number>, kind: PopKind, animate: boolean) {
  return useAnimatedStyle(() => {
    const v = p.get();
    if (!animate) return { opacity: kind === 'pop' ? 0.4 + 0.6 * v : 1, transform: [{ scale: 1 }] };
    return { opacity: 1, transform: [{ scale: kind === 'pop' ? popScaleAt(v) : hxPopScaleAt(v) }] };
  });
}

/** A pop you start yourself, for example on a press. With motion off, pop is a short fade from 0.4 and hxPop does nothing (as in DLN). */
export function usePopAnim(kind: PopKind = 'pop') {
  const animate = useMotionEnabled();
  const p = useSharedValue(1);
  const style = usePopStyle(p, kind, animate);
  return { style, play: () => playPop(p, kind, animate) };
}

/** Pops each time `trigger` changes (not on the first render). For the hero number, a stepper value, a count. */
export function usePop(trigger: unknown, kind: PopKind = 'pop') {
  const animate = useMotionEnabled();
  const p = useSharedValue(1);
  const last = useRef(trigger);
  useEffect(() => {
    if (Object.is(last.current, trigger)) return;
    last.current = trigger;
    playPop(p, kind, animate);
  }, [animate, kind, p, trigger]);
  return usePopStyle(p, kind, animate);
}

/** The bell's wobble when `count` goes up (DLN hxRing, 900 ms). No ring with motion off, as in DLN. Turns around its top. */
export function useBellRing(count: number) {
  const animate = useMotionEnabled();
  const p = useSharedValue(1);
  const last = useRef(-1);
  useEffect(() => {
    if (count === last.current) return;
    if (animate && bellRings(last.current, count)) {
      p.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: motion.bell, easing: bellEase })));
    }
    last.current = count;
  }, [animate, count, p]);
  return useAnimatedStyle(() => ({ transformOrigin: '50% 10%', transform: [{ rotate: `${bellAngleAt(p.get())}deg` }] }));
}
