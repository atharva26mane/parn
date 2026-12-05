import { Pressable } from 'react-native';
import { Icon } from '../../icons';
import { useTheme } from '../../theme';

/** Floating AI button. Place bottom-right above the tab bar on every screen. */
export function AiFab({ onPress, accessibilityLabel, bottom }: { onPress: () => void; accessibilityLabel: string; bottom: number }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={{ position: 'absolute', right: 16, bottom, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, elevation: 6 }}><Icon name="ai" size={24} color={colors.onPrimary} /></Pressable>;
}
