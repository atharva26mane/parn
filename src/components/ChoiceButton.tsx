import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme';

/** A big tap target. The selected state is shown with a tick and bold text, not colour alone. */
export function ChoiceButton({ label, a11yLabel, selected, onPress, compact }: { label: string; a11yLabel?: string; selected: boolean; onPress: () => void; compact?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ selected }}
      style={[
        styles.button,
        compact ? styles.compact : styles.wide,
        { minHeight: Math.max(theme.touchTarget, 48), borderColor: selected ? theme.colors.primary : theme.colors.border, backgroundColor: selected ? theme.colors.primary : theme.colors.surface, borderWidth: selected ? 3 : 1 },
      ]}
    >
      <Text style={{ color: selected ? theme.colors.onPrimary : theme.colors.text, fontSize: theme.font('body'), fontWeight: selected ? '800' : '600' }}>{selected ? `✓ ${label}` : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  compact: { minWidth: 52 },
  wide: { alignSelf: 'stretch' },
});
