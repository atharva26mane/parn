import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip } from './ui/Chip';

export type FoodMode = 'food' | 'supplement' | 'note';
/** Food · Supplement · Note switch at the top of the Food sheet family. */
export function FoodModeChips({ value, onChange }: { value: FoodMode; onChange: (m: FoodMode) => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="tablist" style={styles.row}>
      {(['food', 'supplement', 'note'] as FoodMode[]).map((m) => <Chip key={m} label={t(`supplement.${m}`)} selected={value === m} onPress={() => onChange(m)} />)}
    </View>
  );
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 } });
