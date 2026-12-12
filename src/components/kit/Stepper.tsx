import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import { Minus, Plus } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Minus, the value, plus. Screen readers can also swipe up and down to change it. */
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 100, format = String, testID }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  const shown = format(value);
  return (
    <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: shown }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))} style={styles.row}>
      <Tappable label={t('kit.decrease', { label })} onPress={() => set(value - step)} disabled={value <= min} hapticKind="tick" style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
        <Minus size={20} weight="bold" color={colors.text} />
      </Tappable>
      <KitText size="title" role="displayBold" align="center" style={styles.value}>{shown}</KitText>
      <Tappable label={t('kit.increase', { label })} onPress={() => set(value + step)} disabled={value >= max} hapticKind="tick" style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}>
        <Plus size={20} weight="bold" color={colors.text} />
      </Tappable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 72 },
});
