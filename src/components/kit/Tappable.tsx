import type { ReactNode } from 'react';
import { Pressable, type AccessibilityRole, type AccessibilityState, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { motion, useMotionEnabled } from '../../theme/motion';
import { TOUCH_MIN } from '../../theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type HapticKind = keyof typeof haptic | 'none';

export type TappableProps = {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  label: string;
  hint?: string;
  role?: AccessibilityRole;
  state?: AccessibilityState;
  hapticKind?: HapticKind;
  /** How far it shrinks when pressed. 1 means it does not move. */
  pressScale?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
} & Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction' | 'hitSlop'>;

/** Everything the user can press: shrinks a little, vibrates, and is at least 44 by 44. */
export function Tappable({ onPress, onLongPress, disabled, label, hint, role = 'button', state, hapticKind = 'tap', pressScale = motion.pressScale, style, testID, children, ...rest }: TappableProps) {
  const animate = useMotionEnabled();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, ...state }}
      disabled={disabled}
      onPressIn={() => { if (animate) scale.value = withTiming(pressScale, { duration: motion.fast, easing: motion.ease }); }}
      onPressOut={() => { if (animate) scale.value = withSpring(1, motion.spring); }}
      onPress={() => { if (hapticKind !== 'none') haptic[hapticKind](); onPress?.(); }}
      onLongPress={onLongPress ? () => { haptic.press(); onLongPress(); } : undefined}
      style={[{ minHeight: TOUCH_MIN, minWidth: TOUCH_MIN }, style, animatedStyle, disabled ? { opacity: 0.45 } : null]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}
