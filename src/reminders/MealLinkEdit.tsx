// The meal, before or after, and the gap for a meal-linked reminder, shown on the confirm card so the person can fix
// what the words or the AI picked before saving. Changing the side picks that side's default gap.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, KitText, SegmentedControl } from '../components/kit';
import { haptic } from '../lib/haptics';
import { DEFAULT_GAP, GAPS, LINK_MEALS, type LinkMeal, type MealLink, type MealSide } from './mealLink';

export function MealLinkEdit({ link, onChange, testID = 'meal-link' }: { link: MealLink; onChange: (next: MealLink) => void; testID?: string }) {
  const { t } = useTranslation();
  const set = (next: MealLink) => { haptic.tick(); onChange(next); };
  return (
    <View style={styles.wrap} testID={testID}>
      <SegmentedControl<LinkMeal>
        label={t('reminders.meal.mealLabel')}
        options={LINK_MEALS.map((m) => ({ value: m, label: t(`reminders.meal.mealsCap.${m}`) }))}
        value={link.meal}
        onChange={(meal) => set({ ...link, meal })}
        testID={`${testID}-meal`}
      />
      <SegmentedControl<MealSide>
        label={t('reminders.meal.sideLabel')}
        options={(['before', 'after'] as MealSide[]).map((s) => ({ value: s, label: t(`reminders.meal.sideCap.${s}`) }))}
        value={link.side}
        onChange={(side) => set({ ...link, side, gap: side === link.side ? link.gap : DEFAULT_GAP[side] })}
        testID={`${testID}-side`}
      />
      <KitText size="caption" tone="text2">{t('reminders.meal.gapLabel')}</KitText>
      <View style={styles.gaps}>
        {GAPS[link.side].map((g) => (
          <Chip key={g} label={t('reminders.meal.gapValue', { gap: g })} selected={g === link.gap} onPress={() => set({ ...link, gap: g })} testID={`${testID}-gap-${g}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, paddingTop: 4 },
  gaps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
