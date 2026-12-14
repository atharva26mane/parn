// A habit's streak, "5 days", with a small snowflake and count when a freeze kept it going (Daily Log Next's Frozen).
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icons, KitText } from '../components/kit';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';

export function Streak({ n, frozen }: { n: number; frozen: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (n <= 0) return null;
  const label = frozen ? `${t('track.habits.streak', { count: n })}, ${t('track.habits.frozen', { count: frozen })}` : t('track.habits.streak', { count: n });
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <KitText size="label" role="bodySemi" tone="text2" tabular>{t('track.habits.streak', { count: n })}</KitText>
      {frozen ? <Icons.Snowflake size={size.iconSm} color={colors.water} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
