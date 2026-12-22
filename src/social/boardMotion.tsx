// The leaderboard's motion, copied from Daily Log Next (design/legacy/01-main.css .lb-row, .lb-skel, .lb-pb and
// FriendsSheet useCountUp). Everything stands still with reduced motion or battery saver.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';

/** cubic-bezier(0.16,1,0.3,1), the board's own ease. */
export const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const ROW_IN_MS = 320;
export const ROW_STAGGER_MS = 35;
export const ROW_STAGGER_MAX = 8;
export const ROW_RISE = 8;
export const SKELETON_MS = 1200;
export const SKELETON_H = 60;
export const POD_RISE_MS = 520;
/** p1, p2, p3 (transition-delay 0 / 80 / 160 ms). */
export const POD_DELAY: Record<1 | 2 | 3, number> = { 1: 0, 2: 80, 3: 160 };
export const COUNT_MS = 700;

/** A list row fades in and rises 8 px, one after another (35 ms apart, at most 8 steps). */
export function RowIn({ index, style, children, testID }: { index: number; style?: StyleProp<ViewStyle>; children: ReactNode; testID?: string }) {
  const animate = useMotionEnabled();
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) { p.set(1); return; }
    p.set(withDelay(Math.min(index, ROW_STAGGER_MAX) * ROW_STAGGER_MS, withTiming(1, { duration: ROW_IN_MS, easing: easeOutExpo })));
  }, [animate, index, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * ROW_RISE }] }));
  return <Animated.View testID={testID} style={[style, a]}>{children}</Animated.View>;
}

/** A podium bar grows from 0 to its height (520 ms, the 2nd and 3rd places a little later). */
export function PodRise({ place, height, style, children }: { place: 1 | 2 | 3; height: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const animate = useMotionEnabled();
  const h = useSharedValue(animate ? 0 : height);
  useEffect(() => {
    if (!animate) { h.set(height); return; }
    h.set(withDelay(POD_DELAY[place], withTiming(height, { duration: POD_RISE_MS, easing: easeOutExpo })));
  }, [animate, h, height, place]);
  const a = useAnimatedStyle(() => ({ height: h.get() }));
  return <Animated.View style={[style, styles.clip, a]}>{children}</Animated.View>;
}

/** Four grey rows with a light band sweeping across (1.2 s, linear, looping) while the board loads. */
export function BoardSkeleton({ testID }: { testID?: string }) {
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!animate || !w) { cancelAnimation(x); x.set(0); return; }
    x.set(0);
    x.set(withRepeat(withTiming(1, { duration: SKELETON_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [animate, w, x]);
  // The band is as wide as the row and travels from fully left to fully right.
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -w + x.get() * 2 * w }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  return (
    <View testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.list, { borderRadius: radius.card }]} onLayout={onLayout}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.skel, { backgroundColor: colors.surface2, borderTopColor: colors.line, borderTopWidth: i ? StyleSheet.hairlineWidth : 0 }]}>
          {animate && w ? (
            <Animated.View style={[StyleSheet.absoluteFill, band]}>
              <Svg width={w} height={SKELETON_H}>
                <Defs>
                  <LinearGradient id={`lbsk${i}`} x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={colors.surface} stopOpacity={0} />
                    <Stop offset="0.5" stopColor={colors.surface} stopOpacity={0.7} />
                    <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width={w} height={SKELETON_H} fill={`url(#lbsk${i})`} />
              </Svg>
            </Animated.View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The old countUp(): a number counts up from 0 over 700 ms (ease-out cubic). Shows the end number at once without motion. */
export function useCountUp(to: number): number {
  const animate = useMotionEnabled();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / COUNT_MS);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [animate, to]);
  return animate ? n : to;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  list: { overflow: 'hidden' },
  skel: { height: SKELETON_H, overflow: 'hidden' },
});
