import { Pressable, StyleSheet, Text, ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion, useMotionEnabled, useTheme } from '../../theme';

export type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'text' | 'danger';
type Props = { label: string; onPress: () => void; variant?: ButtonVariant; disabled?: boolean; loading?: boolean; accessibilityLabel?: string; style?: StyleProp<ViewStyle> };

/** Pill button, 52 high. Press shrinks to 97%. One primary button per screen. */
export function Button({ label, onPress, variant = 'primary', disabled = false, loading = false, accessibilityLabel, style }: Props) {
  const { colors, radius, font } = useTheme();
  const animate = useMotionEnabled();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const look = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: 'transparent' },
    dark: { bg: colors.text, fg: colors.background, border: 'transparent' },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    text: { bg: 'transparent', fg: colors.primaryDark, border: 'transparent' },
    danger: { bg: colors.error, fg: '#FFFFFF', border: 'transparent' },
  }[variant];
  const off = disabled || loading;
  return (
    <Animated.View style={[anim, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: off, busy: loading }}
        disabled={off}
        onPress={onPress}
        onPressIn={() => { scale.set(animate ? withTiming(0.97, { duration: motion.fast }) : 1); }}
        onPressOut={() => { scale.set(animate ? withTiming(1, { duration: motion.fast }) : 1); }}
        style={[styles.base, { backgroundColor: off && variant !== 'text' ? colors.border : look.bg, borderColor: look.border, borderWidth: look.border === 'transparent' ? 0 : 1, borderRadius: radius.pill }]}
      >
        {loading ? <ActivityIndicator color={look.fg} /> : <Text style={{ color: off ? colors.muted : look.fg, fontSize: font('body'), fontWeight: '600' }}>{label}</Text>}
      </Pressable>
    </Animated.View>
  );
}
const styles = StyleSheet.create({ base: { minHeight: 52, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' } });
