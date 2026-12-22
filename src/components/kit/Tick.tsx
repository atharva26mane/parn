import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Check } from './icons';
import { Tappable } from './Tappable';

const RING = 26;

/**
 * Daily Log's .ds-tick: the round "done" button at the start of a to-do row. A 44 tap target with a 26 ring;
 * checked fills it green (120 ms) with a check that grows from 0.5 (220 ms ease-spring) as in DLN; with motion off the
 * check only fades. Haptic: success when ticked, tap when unticked.
 */
export function Tick({ label, checked, defaultChecked = false, onChange, testID }: { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; testID?: string }) {
  const { colors, radius } = useTheme();
  const [own, setOwn] = useState(defaultChecked);
  const on = checked !== undefined ? checked : own;
  const animate = useMotionEnabled();
  const fill = useSharedValue(on ? 1 : 0);
  const fadeIn = useSharedValue(on ? 1 : 0);
  const grow = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const quick = { duration: motion.fast, easing: motion.ease };
    fill.set(withTiming(on ? 1 : 0, quick));
    fadeIn.set(withTiming(on ? 1 : 0, quick));
    grow.set(animate ? withTiming(on ? 1 : 0, { duration: motion.base, easing: motion.easeSpring }) : 1);
  }, [animate, fadeIn, fill, grow, on]);
  const line = colors.line;
  const good = colors.good;
  const ringStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(fill.get(), [0, 1], [line, good]),
    backgroundColor: interpolateColor(fill.get(), [0, 1], ['transparent', good]),
  }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: fadeIn.get(), transform: [{ scale: 0.5 + 0.5 * grow.get() }] }));
  return (
    <Tappable
      testID={testID}
      label={label}
      role="checkbox"
      state={{ checked: on }}
      hapticKind="none"
      onPress={() => {
        if (checked === undefined) setOwn(!on);
        if (!on) haptic.success(); else haptic.tap();
        onChange?.(!on);
      }}
      style={[styles.tap, { borderRadius: radius.pill }]}
    >
      <Animated.View style={[styles.ring, { borderRadius: radius.pill, borderColor: on ? colors.good : colors.line, backgroundColor: on ? colors.good : 'transparent' }, ringStyle]} />
      <Animated.View style={[styles.check, checkStyle]}>
        <Check size={size.iconSm} color={colors.onAccent} />
      </Animated.View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  tap: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center', marginVertical: -8, marginLeft: -8 },
  ring: { width: RING, height: RING, borderWidth: 2 },
  check: { position: 'absolute' },
});
