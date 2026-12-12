import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import { KitText } from './KitText';

const THUMB = 28;

/** Steps a value from min to max; each step gives a small vibration tick. */
export function snapValue(x: number, width: number, min: number, max: number, step: number): number {
  if (width <= 0) return min;
  const ratio = Math.max(0, Math.min(1, x / width));
  const raw = min + ratio * (max - min);
  return Math.max(min, Math.min(max, Math.round((raw - min) / step) * step + min));
}

export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, format = String, testID }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; format?: (v: number) => string; testID?: string }) {
  const { colors, radius } = useTheme();
  const [width, setWidth] = useState(0);
  const last = useRef(value);
  const x = useSharedValue(0);
  useEffect(() => { last.current = value; x.value = width ? ((value - min) / (max - min)) * width : 0; }, [max, min, value, width, x]);
  const update = (px: number) => {
    const v = snapValue(px, width, min, max, step);
    if (v !== last.current) { last.current = v; haptic.tick(); onChange(v); }
  };
  const pan = Gesture.Pan().minDistance(0).onBegin((e) => { runOnJS(update)(e.x); }).onUpdate((e) => { runOnJS(update)(e.x); });
  const fill = useAnimatedStyle(() => ({ width: x.value }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - THUMB / 2 }] }));
  const set = (v: number) => { const n = Math.max(min, Math.min(max, v)); if (n !== value) { haptic.tick(); onChange(n); } };
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <KitText size="label" role="bodySemi" style={styles.grow}>{label}</KitText>
        <KitText size="label" role="bodySemi" tone="accent">{format(value)}</KitText>
      </View>
      <GestureDetector gesture={pan}>
        <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text: format(value) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={styles.hit}>
          <View style={[styles.track, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
            <Animated.View style={[styles.fill, { backgroundColor: colors.accent, borderRadius: radius.pill }, fill]} />
          </View>
          <Animated.View style={[styles.thumb, { backgroundColor: colors.surface, borderColor: colors.accent, borderRadius: radius.pill }, thumb]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  head: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  hit: { height: TOUCH, justifyContent: 'center' },
  track: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
  thumb: { position: 'absolute', left: 0, width: THUMB, height: THUMB, borderWidth: 3 },
});
