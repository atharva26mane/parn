import { Pressable, Text } from 'react-native';
import { useTheme } from '../../theme';

type Props = { label: string; selected?: boolean; onPress: () => void; accessibilityLabel?: string };
/** Selectable pill. Selected state uses fill AND a check-style weight, never colour alone. */
export function Chip({ label, selected = false, onPress, accessibilityLabel }: Props) {
  const { colors, radius, font } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center', borderRadius: radius.pill, borderWidth: 1.5, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.surface }}
    >
      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontSize: font('body'), fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}
