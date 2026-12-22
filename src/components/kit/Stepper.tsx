import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../theme/core';
import { usePop } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { Minus, Plus } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** Daily Log's .ds-stepper: minus, the value (bold 18), plus, on one quiet pill. The value pops on each step. Screen readers can also swipe up and down to change it. */
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 100, format = String, testID }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  const shown = format(value);
  const pop = usePop(value);
  return (
    <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: shown }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))} style={[styles.row, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
      <Tappable label={t('kit.decrease', { label })} onPress={() => set(value - step)} disabled={value <= min} hapticKind="tick" pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.btn, { backgroundColor: colors.surface, borderRadius: radius.pill }]}>
        <Minus size={size.iconSm} color={colors.text} />
      </Tappable>
      <Animated.View style={[styles.value, pop]}><KitText size="subhead" role="bodyBold" align="center" tabular>{shown}</KitText></Animated.View>
      <Tappable label={t('kit.increase', { label })} onPress={() => set(value + step)} disabled={value >= max} hapticKind="tick" pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.btn, { backgroundColor: colors.surface, borderRadius: radius.pill }]}>
        <Plus size={size.iconSm} color={colors.text} />
      </Tappable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 4, alignSelf: 'flex-start' },
  btn: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 72 },
});
