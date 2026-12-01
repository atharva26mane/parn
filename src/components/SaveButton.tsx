import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme';

export function SaveButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.button, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 56), opacity: disabled ? 0.6 : 1 }]}
    >
      <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 } });
