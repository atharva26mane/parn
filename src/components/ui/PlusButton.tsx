import { Pressable } from 'react-native';
import { Icon } from '../../icons';
import { useTheme } from '../../theme';

/** Round + in the middle of the tab bar. Opens the Add sheet. */
export function PlusButton({ onPress, accessibilityLabel }: { onPress: () => void; accessibilityLabel: string }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={{ width: 56, height: 56, borderRadius: 28, marginTop: -26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text, elevation: 6 }}><Icon name="plus" size={28} color={colors.background} /></Pressable>;
}
