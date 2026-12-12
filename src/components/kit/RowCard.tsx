import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import { size } from '../../theme/tokens';
import { CaretRight, type Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Daily Log's .ds-row-card: a round icon, a title, a line under it, and an arrow or anything on the right. */
export function RowCard({ title, subtitle, icon: IconC, iconColor = 'accent', right, onPress, testID }: { title: string; subtitle?: string; icon?: Icon; iconColor?: keyof Palette; right?: ReactNode; onPress?: () => void; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const content = (
    <>
      {IconC ? (
        <View style={[styles.badge, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
          <IconC size={size.iconMd} color={colors[iconColor]} />
        </View>
      ) : null}
      <View style={styles.main}>
        <KitText role="bodyBold">{title}</KitText>
        {subtitle ? <KitText size="label" tone="text2">{subtitle}</KitText> : null}
      </View>
      <View style={styles.end}>
        {right}
        {onPress ? <CaretRight size={size.iconSm} color={colors.text3} /> : null}
      </View>
    </>
  );
  const box = [styles.row, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)];
  if (!onPress) return <View testID={testID} style={box}>{content}</View>;
  return (
    <Tappable testID={testID} label={subtitle ? `${title}, ${subtitle}` : title} onPress={onPress} pressedStyle={{ backgroundColor: colors.surface2 }} style={box}>
      {content}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.tap + 32, paddingVertical: 12, paddingHorizontal: 16 },
  badge: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 0 },
  end: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
