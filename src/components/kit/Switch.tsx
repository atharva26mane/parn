import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Check } from './icons';
import { Tappable } from './Tappable';

const TRAVEL = size.switchW - size.knob - 8;

/**
 * Daily Log's .ds-switch: a 52 by 32 track that turns the theme colour, and a round knob with a small spring.
 * Parn also shows a check in the knob when on, so it never relies on colour alone.
 */
export function Switch({ value, onChange, label, disabled, testID }: { value: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => { on.set(animate ? withTiming(value ? 1 : 0, { duration: motion.base, easing: motion.easeSpring }) : value ? 1 : 0); }, [animate, on, value]);
  const off = colors.surfacePress;
  const onColor = colors.accent;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(Math.min(1, Math.max(0, on.get())), [0, 1], [off, onColor]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: 4 + on.get() * TRAVEL }] }));
  return (
    <Tappable testID={testID} label={label} role="switch" state={{ checked: value }} disabled={disabled} onPress={() => onChange(!value)} hapticKind="tick" pressScale={1} style={styles.hit}>
      <Animated.View style={[styles.track, { borderRadius: radius.pill }, track]}>
        <Animated.View style={[styles.knob, { backgroundColor: colors.knob, borderRadius: radius.pill }, theme.shadow(1), knob]}>
          {value ? <Check size={14} color={colors.accent} /> : <View />}
        </Animated.View>
      </Animated.View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  hit: { justifyContent: 'center', alignItems: 'center' },
  track: { width: size.switchW, height: size.switchH, justifyContent: 'center' },
  knob: { width: size.knob, height: size.knob, alignItems: 'center', justifyContent: 'center' },
});
