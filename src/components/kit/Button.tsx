import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import type { Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** One "primary" button per screen; everything else is secondary or ghost. */
export function Button({ label, onPress, variant = 'primary', icon: IconC, loading, disabled, full, hint, testID }: { label: string; onPress: () => void; variant?: ButtonVariant; icon?: Icon; loading?: boolean; disabled?: boolean; full?: boolean; hint?: string; testID?: string }) {
  const { colors, radius } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.surfaceAlt : 'transparent';
  const fg = variant === 'primary' ? 'onPrimary' : variant === 'danger' ? 'onPrimary' : variant === 'ghost' ? 'accent' : 'text';
  const fgColor = colors[fg];
  return (
    <Tappable testID={testID} label={label} hint={hint} onPress={onPress} disabled={disabled || loading} state={{ busy: !!loading }} hapticKind={variant === 'primary' ? 'press' : variant === 'danger' ? 'warning' : 'tap'} style={[styles.base, { backgroundColor: bg, borderRadius: radius.pill }, full && styles.full]}>
      <View style={styles.row}>
        {loading ? <ActivityIndicator color={fgColor} /> : IconC ? <IconC size={20} color={fgColor} weight="bold" /> : null}
        <KitText role="bodySemi" tone={fg} align="center">{label}</KitText>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: TOUCH + 4, paddingHorizontal: 24, paddingVertical: 12, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start' },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
});
