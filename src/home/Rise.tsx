// Daily Log Next's hx-anim page enter for Home: each card fades in and rises 10 px over 280 ms, 40 ms after the one
// before (the fifth and later all at 160 ms), on every visit. It animates in place, so the cards keep their state
// (no remount on each visit). Nothing moves with motion off, as in DLN.
// A card with nothing to show (for example the weekly review on a weekday) draws nothing, so its slot folds away
// and takes no gap in Home's column (DLN hides such a card with [hidden], so the column gap skips it too).
import { useEffect, useState, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { motion, pageEnterDelay, useMotionEnabled } from '../theme/motion';

/** Home's column gap (DLN --sp-3): an empty slot pulls itself back by this much so it takes no room. */
export const HOME_GAP = 12;

export function Rise({ i, replay, children, style, onLayout, testID }: { i: number; replay: number; children: ReactNode; style?: StyleProp<ViewStyle>; onLayout?: (e: LayoutChangeEvent) => void; testID?: string }) {
  const animate = useMotionEnabled();
  const p = useSharedValue(animate ? 0 : 1);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    if (!animate) {
      p.set(1);
      return;
    }
    p.set(0);
    p.set(withDelay(pageEnterDelay(i), withTiming(1, { duration: motion.enter.duration, easing: motion.enterEase })));
  }, [animate, i, p, replay]);
  const rise = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * motion.enter.rise }] }));
  const layout = (e: LayoutChangeEvent) => {
    setEmpty(e.nativeEvent.layout.height < 1);
    onLayout?.(e);
  };
  return <Animated.View style={[style, empty ? { marginTop: -HOME_GAP } : null, rise]} onLayout={layout} testID={testID}>{children}</Animated.View>;
}
