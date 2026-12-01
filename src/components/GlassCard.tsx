import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme';

/** A soft, translucent card that lets the scene show through. Text on it is tested for contrast. */
export function GlassCard({ children, style, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={label}
      style={[styles.card, { backgroundColor: theme.scene.glass, borderColor: theme.colors.border, borderRadius: theme.radius.md }, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ card: { borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 8 } });
