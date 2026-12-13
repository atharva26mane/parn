import { StyleSheet, View } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import { size } from '../../theme/tokens';
import { Check, type Icon } from './icons';
import { KitText, type Tone } from './KitText';
import { Tappable } from './Tappable';

export type ChipVariant = 'default' | 'amount' | 'suggest' | 'tank';

/**
 * Daily Log's .ds-chip: a pill 36 tall (padded to 44 for the finger), semibold 14.
 * A picked chip turns the theme colour and shows a check, so it never relies on colour alone.
 * "amount" is the water amount look (water on soft water); "suggest" is an outline with an accent icon.
 * "tank" is the plain pill on the water card (Daily Log Next's +100, +200 buttons); block makes it share a row equally.
 * dot adds a small category colour dot (catFood, catMeds and so on); dotColor is a category's own colour (Log by category).
 */
export function Chip({ label, selected = false, onPress, icon: IconC, variant = 'default', dot, dotColor, block, testID }: { label: string; selected?: boolean; onPress?: () => void; icon?: Icon; variant?: ChipVariant; dot?: keyof Palette; dotColor?: string; block?: boolean; testID?: string }) {
  const { colors, radius } = useTheme();
  const look = selected
    ? { bg: colors.accent, press: colors.accentPress, fg: 'onAccent', border: 'transparent', icon: colors.onAccent }
    : {
        default: { bg: colors.surface2, press: colors.surfacePress, fg: 'text', border: 'transparent', icon: colors.text },
        amount: { bg: colors.waterSoft, press: colors.water, fg: 'water', border: 'transparent', icon: colors.water },
        suggest: { bg: 'transparent', press: colors.surface2, fg: 'text', border: colors.line, icon: colors.accent },
        tank: { bg: colors.surface, press: colors.surface2, fg: 'text', border: colors.line, icon: colors.text },
      }[variant];
  return (
    <Tappable
      testID={testID}
      label={label}
      role={onPress ? 'button' : 'text'}
      state={{ selected }}
      onPress={onPress}
      hapticKind={onPress ? 'tick' : 'none'}
      pressedStyle={{ backgroundColor: look.press }}
      style={block ? [styles.hit, styles.block] : styles.hit}
    >
      <View style={[styles.chip, { borderRadius: radius.chip, backgroundColor: look.bg, borderColor: look.border }]}>
        {dot || dotColor ? <View style={[styles.dot, { backgroundColor: dotColor ?? colors[dot as keyof Palette], borderRadius: radius.pill, borderColor: selected ? colors.onAccent : 'transparent' }]} /> : null}
        {selected ? <Check size={size.iconSm} color={look.icon} /> : IconC ? <IconC size={size.iconSm} color={look.icon} /> : null}
        <KitText size="label" role={variant === 'amount' || variant === 'tank' ? 'bodyBold' : 'bodySemi'} tone={look.fg as Tone} tabular={variant === 'amount' || variant === 'tank'}>{label}</KitText>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  hit: { justifyContent: 'center' },
  block: { flex: 1 },
  chip: { minHeight: size.controlSmall, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1 },
  dot: { width: size.dot, height: size.dot, borderWidth: 2 },
});
