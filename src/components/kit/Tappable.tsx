import { useState, type ReactNode } from 'react';
import { Pressable, type AccessibilityRole, type AccessibilityState, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { motion, useMotionEnabled } from '../../theme/motion';
import { TOUCH_MIN } from '../../theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type HapticKind = keyof typeof haptic | 'none';

/** Daily Log dims anything turned off to 42%. */
export const DISABLED_OPACITY = 0.42;

export type TappableProps = {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  label: string;
  hint?: string;
  role?: AccessibilityRole;
  state?: AccessibilityState;
  hapticKind?: HapticKind;
  /** How far it shrinks when pressed (Daily Log: 0.97). 1 means it does not move. */
  pressScale?: number;
  /** Extra look while the finger is down, for example a darker fill (Daily Log's pressed state). */
  pressedStyle?: StyleProp<ViewStyle>;
  /** False when the part shows its own turned-off look instead of fading (Daily Log's send button). */
  dimWhenDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Told when the finger goes down and up, for parts that move something inside (the tab bar's icon). */
  onPressChange?: (pressed: boolean) => void;
  children: ReactNode;
} & Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction' | 'hitSlop'>;

/**
 * Everything the user can press: shrinks a little (0.97, 120 ms ease-out in and out, as DLN), changes fill, vibrates, and is at least 44 by 44.
 * With reduced motion or battery saver it does not move; the fill change and the vibration stay.
 */
export function Tappable({ onPress, onLongPress, disabled, label, hint, role = 'button', state, hapticKind = 'tap', pressScale = motion.pressScale, pressedStyle, dimWhenDisabled = true, style, testID, onPressChange, children, ...rest }: TappableProps) {
  const animate = useMotionEnabled();
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, ...state }}
      disabled={disabled}
      onPressIn={() => {
        setPressed(true);
        onPressChange?.(true);
        if (animate) scale.set(withTiming(pressScale, { duration: motion.fast, easing: motion.ease }));
      }}
      onPressOut={() => {
        setPressed(false);
        onPressChange?.(false);
        if (animate) scale.set(withTiming(1, { duration: motion.fast, easing: motion.ease }));
      }}
      onPress={() => {
        if (hapticKind !== 'none') haptic[hapticKind]();
        onPress?.();
      }}
      onLongPress={onLongPress ? () => { haptic.tap(); onLongPress(); } : undefined}
      style={[{ minHeight: TOUCH_MIN, minWidth: TOUCH_MIN }, style, pressed ? pressedStyle : null, animatedStyle, disabled && dimWhenDisabled ? { opacity: DISABLED_OPACITY } : null]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}
