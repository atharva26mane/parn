import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Two to four choices side by side; the picked one slides under. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, testID }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; testID?: string }) {
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width / options.length;
  const x = useSharedValue(0);
  useEffect(() => { const to = index * segment; x.value = animate ? withSpring(to, motion.spring) : to; }, [animate, index, segment, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 8)} style={[styles.wrap, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
      {width > 0 ? <Animated.View style={[styles.pill, { width: segment, backgroundColor: colors.surface, borderRadius: radius.pill }, pill]} /> : null}
      {options.map((o) => (
        <Tappable key={o.value} label={o.label} role="radio" state={{ selected: o.value === value }} onPress={() => onChange(o.value)} hapticKind="tick" pressScale={1} style={styles.item}>
          <KitText size="label" role={o.value === value ? 'bodyBold' : 'bodyMedium'} tone={o.value === value ? 'text' : 'muted'} align="center">{o.label}</KitText>
        </Tappable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 4 },
  pill: { position: 'absolute', top: 4, bottom: 4, left: 4 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
