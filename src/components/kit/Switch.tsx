import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { Check } from './icons';
import { Tappable } from './Tappable';

const W = 52;
const H = 32;
const KNOB = 24;

/** An on/off switch. "On" shows a check in the knob, so it never relies on colour alone. */
export function Switch({ value, onChange, label, disabled, testID }: { value: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean; testID?: string }) {
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => { on.value = animate ? withSpring(value ? 1 : 0, motion.spring) : value ? 1 : 0; }, [animate, on, value]);
  const off = colors.border;
  const onColor = colors.accent;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.value, [0, 1], [off, onColor]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: 4 + on.value * (W - KNOB - 8) }] }));
  return (
    <Tappable testID={testID} label={label} role="switch" state={{ checked: value }} disabled={disabled} onPress={() => onChange(!value)} hapticKind="tick" pressScale={1} style={styles.hit}>
      <Animated.View style={[styles.track, { borderRadius: radius.pill }, track]}>
        <Animated.View style={[styles.knob, { backgroundColor: colors.surface, borderRadius: radius.pill }, knob]}>
          {value ? <Check size={14} weight="bold" color={colors.accent} /> : <View />}
        </Animated.View>
      </Animated.View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  hit: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  track: { width: W, height: H, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center' },
});
