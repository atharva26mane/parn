// The picked face or drop lifts (Daily Log Next .ck-face.on svg: scale 1.16; .ck-drop.on: translateY -6 px and
// scale 1.12; .ts-drop.on the same), over 220 ms ease-spring. With motion off it jumps to the end frame.
import { useEffect, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion, useMotionEnabled } from '../theme/motion';

export type LiftKind = 'face' | 'drop';

/** The end frame of a lift: how far up and how big. */
export function liftOf(kind: LiftKind): { y: number; scale: number } {
  return kind === 'face' ? { y: 0, scale: 1.16 } : { y: -6, scale: 1.12 };
}

export function Lift({ on, kind, children }: { on: boolean; kind: LiftKind; children: ReactNode }) {
  const animate = useMotionEnabled();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.set(animate ? withTiming(on ? 1 : 0, { duration: motion.base, easing: motion.easeSpring }) : on ? 1 : 0);
  }, [animate, on, p]);
  const end = liftOf(kind);
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return { transform: [{ translateY: end.y * v }, { scale: 1 + (end.scale - 1) * v }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * A progress dot that grows to its long width and changes colour over 220 ms ease-out (DLN .ck-dot and .mw-dot).
 * With motion off it changes at once.
 */
export function ProgressDot({ on, width, onWidth, height, color, radius }: { on: boolean; width: number; onWidth: number; height: number; color: string; radius: number }) {
  const animate = useMotionEnabled();
  const style = useAnimatedStyle(() => {
    const w = on ? onWidth : width;
    return animate
      ? { width: withTiming(w, { duration: motion.base, easing: motion.ease }), backgroundColor: withTiming(color, { duration: motion.base, easing: motion.ease }) }
      : { width: w, backgroundColor: color };
  });
  return <Animated.View style={[{ height, borderRadius: radius }, style]} />;
}
