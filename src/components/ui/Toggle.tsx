import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { motion, useMotionEnabled, useTheme } from '../../theme';

type Props = { value: boolean; onChange: (next: boolean) => void; accessibilityLabel: string };
/** 52x30 switch, 44dp touch area. Knob slides in 220 ms. */
export function Toggle({ value, onChange, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: animate ? withTiming(value ? 22 : 0, { duration: motion.base, easing: motion.spring }) : value ? 22 : 0 }] }), [value, animate]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} hitSlop={{ top: 7, bottom: 7, left: 0, right: 0 }} style={{ width: 52, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? colors.success : colors.border }}>
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' }, knob]} />
    </Pressable>
  );
}
