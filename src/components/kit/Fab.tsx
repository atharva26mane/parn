import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Plus, type Icon } from './icons';
import { Tappable } from './Tappable';

/**
 * Daily Log's .ds-fab: the round + (52) filled with the theme colour, with a soft shadow.
 * When expanded is true the + turns 45 degrees into an x (static with reduced motion).
 */
export function Fab({ label, onPress, icon: IconC = Plus, expanded, disabled, testID }: { label: string; onPress: () => void; icon?: Icon; expanded?: boolean; disabled?: boolean; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => { turn.set(animate ? withTiming(expanded ? 1 : 0, { duration: motion.base, easing: motion.easeSpring }) : expanded ? 1 : 0); }, [animate, expanded, turn]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 45}deg` }] }));
  return (
    <Tappable testID={testID} label={label} state={expanded === undefined ? undefined : { expanded }} onPress={onPress} disabled={disabled} hapticKind="tap" pressedStyle={{ backgroundColor: colors.accentPress }} style={[styles.fab, { backgroundColor: colors.accent, borderRadius: radius.pill }, theme.shadow(2)]}>
      <Animated.View style={iconStyle}>
        <IconC size={size.iconLg} color={colors.onAccent} />
      </Animated.View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  fab: { width: size.fab, height: size.fab, alignItems: 'center', justifyContent: 'center' },
});
