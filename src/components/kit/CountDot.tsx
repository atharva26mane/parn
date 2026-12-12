import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { KitText } from './KitText';

/** A small round number, for example how many to-dos are late. Shows 9+ above nine. Hidden at zero. */
export function countText(n: number): string { return n > 9 ? '9+' : String(n); }

export function CountDot({ count, label }: { count: number; label?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (count <= 0) return null;
  return (
    <View accessible accessibilityLabel={label ?? t('kit.count', { count })} style={[styles.dot, { backgroundColor: colors.danger, borderRadius: radius.pill }]}>
      <KitText size="caption" role="bodyBold" tone="onPrimary" align="center">{countText(count)}</KitText>
    </View>
  );
}

const styles = StyleSheet.create({ dot: { minWidth: 20, height: 20, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' } });
