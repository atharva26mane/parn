import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import type { Icon } from './icons';
import { KitText, type Tone } from './KitText';
import { Tappable } from './Tappable';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

/**
 * Daily Log's .ds-btn. One filled "primary" button per screen (rule 2); everything else is secondary, outline or ghost.
 * Pill shaped, 48 tall, bold 16. Pressed: a darker fill. Danger is red text that turns into a soft red fill when pressed.
 */
export function Button({ label, onPress, onLongPress, variant = 'primary', icon: IconC, loading, disabled, full, small, hint, testID }: { label: string; onPress: () => void; onLongPress?: () => void; variant?: ButtonVariant; icon?: Icon; loading?: boolean; disabled?: boolean; full?: boolean; small?: boolean; hint?: string; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const look = {
    primary: { bg: colors.accent, press: colors.accentPress, fg: 'onAccent', border: 'transparent' },
    secondary: { bg: colors.surface2, press: colors.surfacePress, fg: 'text', border: 'transparent' },
    outline: { bg: 'transparent', press: colors.surface2, fg: 'text', border: colors.line },
    ghost: { bg: 'transparent', press: colors.accentSoft, fg: 'accent', border: 'transparent' },
    danger: { bg: 'transparent', press: colors.badSoft, fg: 'bad', border: 'transparent' },
  }[variant] as { bg: string; press: string; fg: Tone; border: string };
  const fgColor = colors[look.fg];
  return (
    <Tappable
      testID={testID}
      label={label}
      hint={hint}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || loading}
      state={{ busy: !!loading }}
      hapticKind={variant === 'danger' ? 'warn' : 'tap'}
      pressedStyle={{ backgroundColor: look.press }}
      style={[
        styles.base,
        { backgroundColor: look.bg, borderColor: look.border, borderRadius: radius.btn, minHeight: small ? size.tap : size.control },
        small ? styles.small : variant === 'ghost' ? styles.ghost : null,
        variant === 'primary' ? theme.shadow(1) : null,
        full && styles.full,
      ]}
    >
      <View style={styles.row}>
        {loading ? <ActivityIndicator color={fgColor} /> : IconC ? <IconC size={size.iconSm} color={fgColor} /> : null}
        <KitText size={small ? 'label' : 'body'} role="bodyBold" tone={look.fg} align="center">{label}</KitText>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, paddingHorizontal: 20, paddingVertical: 12, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start' },
  ghost: { paddingHorizontal: 12 },
  small: { paddingHorizontal: 16, paddingVertical: 8 },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
});
