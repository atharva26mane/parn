// Daily Log Next's hx-anim page enter for Home: each card fades in and rises 10 px over 280 ms, 40 ms after the one
// before (the fifth and later all at 160 ms), on every visit. It animates in place, so the cards keep their state
// (no remount on each visit). Nothing moves with motion off, as in DLN.
import { useEffect, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { motion, pageEnterDelay, useMotionEnabled } from '../theme/motion';

export function Rise({ i, replay, children, style, onLayout, testID }: { i: number; replay: number; children: ReactNode; style?: StyleProp<ViewStyle>; onLayout?: (e: LayoutChangeEvent) => void; testID?: string }) {
  const animate = useMotionEnabled();
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) {
      p.set(1);
      return;
    }
    p.set(0);
    p.set(withDelay(pageEnterDelay(i), withTiming(1, { duration: motion.enter.duration, easing: motion.enterEase })));
  }, [animate, i, p, replay]);
  const rise = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * motion.enter.rise }] }));
  return <Animated.View style={[style, rise]} onLayout={onLayout} testID={testID}>{children}</Animated.View>;
}
