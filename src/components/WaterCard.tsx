import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { glassesText, progressPercent } from '../lib/water';

type Props = { total: number; goal: number; glassMl: number };

export function WaterCard({ total, goal, glassMl }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const percent = progressPercent(total, goal);
  const reached = total >= goal;
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
      <Text accessibilityRole="header" style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' }}>
        {t('water.cardTitle')}
      </Text>
      <Text style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
        {t('water.goal', { total, goal })}
      </Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('water.progressLabel', { total, goal })}
        accessibilityValue={{ min: 0, max: goal, now: Math.min(total, goal) }}
        style={[styles.track, { backgroundColor: theme.colors.border }]}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: theme.colors.primary }]} />
      </View>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>
        {t('water.glassesHelp', { glasses: glassesText(total, glassMl), glassMl })}
      </Text>
      {reached ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.success, fontSize: theme.font('body'), fontWeight: '600' }}>
          {t('water.goalReached')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 16, gap: 8 },
  track: { height: 16, borderRadius: 8, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 8 },
});
