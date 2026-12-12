import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';

/** A small round number, for example how many to-dos are late. Shows 9+ above nine. Hidden at zero. */
export function countText(n: number): string { return n > 9 ? '9+' : String(n); }

/** Daily Log's .ds-badge: red with a ring of the surface colour. dotOnly draws the small 10 px dot without a number. */
export function CountDot({ count, label, dotOnly }: { count: number; label?: string; dotOnly?: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (count <= 0) return null;
  const ring = { backgroundColor: colors.bad, borderRadius: radius.pill, borderColor: colors.surface };
  if (dotOnly) return <View accessible accessibilityLabel={label ?? t('kit.count', { count })} style={[styles.dot, ring]} />;
  return (
    <View accessible accessibilityLabel={label ?? t('kit.count', { count })} style={[styles.badge, ring]}>
      <KitText size="badge" role="display" tone="surface" align="center" tabular>{countText(count)}</KitText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: size.badge + 4, height: size.badge + 4, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  dot: { width: size.dot + 4, height: size.dot + 4, borderWidth: 2 },
});
