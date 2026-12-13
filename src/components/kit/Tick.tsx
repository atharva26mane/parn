import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Check } from './icons';
import { Tappable } from './Tappable';

const RING = 26;

/**
 * Daily Log's .ds-tick: the round "done" button at the start of a to-do row. A 44 tap target with a 26 ring;
 * checked fills it green with a check that pops in. Haptic: success when ticked, tap when unticked.
 */
export function Tick({ label, checked, defaultChecked = false, onChange, testID }: { label: string; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; testID?: string }) {
  const { colors, radius } = useTheme();
  const [own, setOwn] = useState(defaultChecked);
  const on = checked !== undefined ? checked : own;
  const animate = useMotionEnabled();
  const shown = useSharedValue(on ? 1 : 0);
  useEffect(() => { shown.set(animate ? (on ? withSpring(1, motion.spring) : withTiming(0, { duration: motion.fast })) : on ? 1 : 0); }, [animate, on, shown]);
  const checkStyle = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scale: 0.5 + 0.5 * shown.get() }] }));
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
      <View style={[styles.ring, { borderRadius: radius.pill, borderColor: on ? colors.good : colors.line, backgroundColor: on ? colors.good : 'transparent' }]} />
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
