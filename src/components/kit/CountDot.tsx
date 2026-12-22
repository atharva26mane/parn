import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { frames, motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';

/** A small round number, for example how many to-dos are late. Shows 9+ above nine. Hidden at zero. */
export function countText(n: number): string { return n > 9 ? '9+' : String(n); }

/** DLN ds-bump: scale 1, 1.3 at 40%, 1. */
export function bumpScaleAt(p: number): number {
  'worklet';
  return frames(p, [0, 0.4, 1], [1, 1.3, 1]);
}

/**
 * Daily Log's .ds-badge: red with a ring of the surface colour. dotOnly draws the small 10 px dot without a number.
 * When the number changes (not on first show) it bumps: 380 ms ease-spring. Still with motion off.
 */
export function CountDot({ count, label, dotOnly }: { count: number; label?: string; dotOnly?: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const p = useSharedValue(1);
  const last = useRef(count);
  useEffect(() => {
    if (last.current === count) return;
    last.current = count;
    if (animate && count > 0) p.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: motion.slow, easing: motion.easeSpring })));
  }, [animate, count, p]);
  const bump = useAnimatedStyle(() => ({ transform: [{ scale: bumpScaleAt(p.get()) }] }));
  if (count <= 0) return null;
  const ring = { backgroundColor: colors.bad, borderRadius: radius.pill, borderColor: colors.surface };
  if (dotOnly) return <View accessible accessibilityLabel={label ?? t('kit.count', { count })} style={[styles.dot, ring]} />;
  return (
    <Animated.View accessible accessibilityLabel={label ?? t('kit.count', { count })} style={[styles.badge, ring, bump]}>
      <KitText size="badge" role="display" tone="surface" align="center" tabular>{countText(count)}</KitText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: size.badge + 4, height: size.badge + 4, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  dot: { width: size.dot + 4, height: size.dot + 4, borderWidth: 2 },
});
