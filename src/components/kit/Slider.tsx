import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';

const THUMB = size.thumb;

/** Turns a finger position into a value on the step grid. */
export function snapValue(x: number, width: number, min: number, max: number, step: number): number {
  if (width <= 0) return min;
  const ratio = Math.max(0, Math.min(1, x / width));
  const raw = min + ratio * (max - min);
  return Math.max(min, Math.min(max, Math.round((raw - min) / step) * step + min));
}

/** Daily Log's .ds-slider: label and value on top, an 8 px track filled in the theme colour, a round knob with a theme ring. Each step gives a tick; the knob grows to 1.12 while held (not with motion off). */
export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, format = String, testID }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const last = useSharedValue(value);
  const animate = useMotionEnabled();
  const held = useSharedValue(1);
  const grip = (on: boolean) => { if (animate) held.set(withTiming(on ? 1.12 : 1, { duration: motion.fast, easing: motion.ease })); };
  useEffect(() => { last.set(value); x.set(width ? ((value - min) / (max - min)) * width : 0); }, [last, max, min, value, width, x]);
  const update = (px: number) => {
    const v = snapValue(px, width, min, max, step);
    if (v !== last.get()) { last.set(v); haptic.tick(); onChange(v); }
  };
  const pan = Gesture.Pan().minDistance(0).onBegin((e) => { runOnJS(grip)(true); runOnJS(update)(e.x); }).onUpdate((e) => { runOnJS(update)(e.x); }).onFinalize(() => { runOnJS(grip)(false); });
  const fill = useAnimatedStyle(() => ({ width: x.get() }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() - THUMB / 2 }, { scale: held.get() }] }));
  const set = (v: number) => { const n = Math.max(min, Math.min(max, v)); if (n !== value) { haptic.tick(); onChange(n); } };
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <KitText size="label" role="bodySemi" tone="text2" style={styles.grow}>{label}</KitText>
        <KitText role="bodyBold" tabular>{format(value)}</KitText>
      </View>
      <GestureDetector gesture={pan}>
        <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text: format(value) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={styles.hit}>
          <View style={[styles.track, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
            <Animated.View style={[styles.fill, { backgroundColor: colors.accent, borderRadius: radius.pill }, fill]} />
          </View>
          <Animated.View style={[styles.thumb, { backgroundColor: colors.knob, borderColor: colors.accent, borderRadius: radius.pill }, theme.shadow(2), thumb]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  grow: { flex: 1 },
  hit: { height: size.tap, justifyContent: 'center' },
  track: { height: size.track, overflow: 'hidden' },
  fill: { height: size.track },
  thumb: { position: 'absolute', left: 0, width: THUMB, height: THUMB, borderWidth: 2 },
});
