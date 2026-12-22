// History's list motion, copied from Daily Log Next's kit motion (enter, leave) and history.css (month slide).
// Each helper takes `moving` (useMotionEnabled): with reduced motion or battery saver nothing moves, rows only fade.
import { Easing, FadeIn, FadeOut, withDelay, withTiming, type EntryAnimationsValues, type EntryExitAnimationFunction, type ExitAnimationsValues, type LayoutAnimationFunction, type LayoutAnimationsValues } from 'react-native-reanimated';
import { motion } from '../theme/motion';

/** A custom enter or leave, or a fade preset (with reduced motion). */
export type Entering = EntryExitAnimationFunction | FadeIn | FadeOut;

/** How a row enters: the day was just picked (staggered rise), Undo brought it back (rise), or it is new (flash). */
export type RowEnter = 'stagger' | 'rise' | 'flash' | 'none';

/** Daily Log Next's enter(): rise 8 px and fade in over 220 ms ease-out, `delay` ms late (stagger 20 per row). */
export function riseIn(moving: boolean, delay = 0): Entering {
  if (!moving) return FadeIn.duration(motion.base);
  return (_v: EntryAnimationsValues) => {
    'worklet';
    const t = { duration: motion.base, easing: motion.ease };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 8 }] },
      animations: { opacity: withDelay(delay, withTiming(1, t)), transform: [{ translateY: withDelay(delay, withTiming(0, t)) }] },
    };
  };
}

/** A line new since the last look slides in from 14 px to the left over 900 ms (Daily Log Next's new-row flash, power3.out). */
export const FLASH_MS = 900;
const easeOutCubic = Easing.out(Easing.cubic);
export function flashIn(moving: boolean): EntryExitAnimationFunction | undefined {
  if (!moving) return undefined;
  return (_v: EntryAnimationsValues) => {
    'worklet';
    const t = { duration: FLASH_MS, easing: easeOutCubic };
    return {
      initialValues: { opacity: 0, transform: [{ translateX: -14 }] },
      animations: { opacity: withTiming(1, t), transform: [{ translateX: withTiming(0, t) }] },
    };
  };
}

/** Daily Log Next's swipe delete: the row slides off to the left and fades (220 ms); the rows below close up after it. */
export function leaveRow(moving: boolean): Entering {
  if (!moving) return FadeOut.duration(motion.base);
  return (v: ExitAnimationsValues) => {
    'worklet';
    const t = { duration: motion.base, easing: motion.ease };
    return {
      initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
      animations: { opacity: withTiming(0, t), transform: [{ translateX: withTiming(-v.currentWidth, t) }] },
    };
  };
}

/** The rows below a deleted one move up once it has faded (leave(): fade 220 ms, then the height closes over 220 ms). */
export function closeUp(moving: boolean): LayoutAnimationFunction | undefined {
  if (!moving) return undefined;
  return (v: LayoutAnimationsValues) => {
    'worklet';
    const t = { duration: motion.base, easing: motion.ease };
    return {
      initialValues: { originX: v.currentOriginX, originY: v.currentOriginY, width: v.currentWidth, height: v.currentHeight },
      animations: {
        originX: withTiming(v.targetOriginX, t),
        originY: withDelay(motion.base, withTiming(v.targetOriginY, t)),
        width: withTiming(v.targetWidth, t),
        height: withTiming(v.targetHeight, t),
      },
    };
  };
}

/** history.css histSlideL / histSlideR: the new month's grid fades in from 24 px on the side it came from. */
export function monthIn(moving: boolean, step: -1 | 1 | 0): Entering | undefined {
  if (!moving) return step ? FadeIn.duration(motion.base) : undefined;
  if (!step) return undefined;
  const dx = step * 24;
  return (_v: EntryAnimationsValues) => {
    'worklet';
    const t = { duration: motion.base, easing: motion.ease };
    return {
      initialValues: { opacity: 0, transform: [{ translateX: dx }] },
      animations: { opacity: withTiming(1, t), transform: [{ translateX: withTiming(0, t) }] },
    };
  };
}

/** Which way each row comes in, from what was on screen before (pure, so it is tested). Like Daily Log Next, only up to
 * 3 new lines flash; more than that (a reload) just shows them. */
export function rowEnters(prev: { day: string | null; ready: boolean; keys: readonly string[] }, day: string | null, ready: boolean, keys: readonly string[], restoring: ReadonlySet<string>): Record<string, RowEnter> {
  const out: Record<string, RowEnter> = {};
  const fresh = prev.day !== day || !prev.ready;
  const had = new Set(prev.keys);
  const added = keys.filter((k) => !had.has(k) && !restoring.has(k)).length;
  for (const k of keys) {
    if (fresh) out[k] = 'stagger';
    else if (restoring.has(k)) out[k] = 'rise';
    else if (!had.has(k)) out[k] = added <= 3 ? 'flash' : 'none';
    else out[k] = 'none';
  }
  return out;
}
