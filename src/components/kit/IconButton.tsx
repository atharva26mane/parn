import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import type { Icon } from './icons';
import { Tappable, type HapticKind } from './Tappable';

/** Daily Log's .ds-icon-btn: a round 44 button with one icon. Plain has no fill; accent is filled with the theme colour;
 * raised sits on a picture (the Home bell) in the card colour with a soft shadow. */
export function IconButton({ icon: IconC, label, onPress, variant = 'default', badge, hapticKind = 'tap', disabled, testID }: { icon: Icon; label: string; onPress: () => void; variant?: 'default' | 'plain' | 'accent' | 'raised'; badge?: ReactNode; hapticKind?: HapticKind; disabled?: boolean; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const look = {
    default: { bg: colors.surface2, press: colors.surfacePress, fg: colors.text },
    plain: { bg: 'transparent', press: colors.surface2, fg: colors.text2 },
    accent: { bg: colors.accent, press: colors.accentPress, fg: colors.onAccent },
    raised: { bg: colors.surface, press: colors.surface2, fg: colors.text },
  }[variant];
  return (
    <Tappable testID={testID} label={label} onPress={onPress} disabled={disabled} hapticKind={hapticKind} pressedStyle={{ backgroundColor: look.press }} style={[styles.btn, { backgroundColor: look.bg, borderRadius: radius.pill }, variant === 'raised' ? theme.shadow(2) : null]}>
      <View>
        <IconC size={size.iconMd} color={look.fg} />
        {badge ? <View style={styles.badge}>{badge}</View> : null}
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  btn: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -8 },
});
