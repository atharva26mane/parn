import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Chip, KitText, Stepper } from '../components/kit';
import { DEF_Q, QK_PRESETS, QUICK_MAX, QUICK_MIN, stepQuick } from './quickButtons';

type Props = {
  /** Which button is being changed, or null when the sheet is closed. */
  index: number | null;
  value: number;
  onClose: () => void;
  onSave: (index: number, ml: number) => void;
  onReset: () => void;
};

/**
 * Daily Log Next's "Change this button" sheet (Sheets.tsx QuickSheet): set one quick button to your own glass, cup
 * or bottle with − and + (10 ml steps under 100, else 50) or a preset, or put all four back to 100, 200, 250, 500.
 */
export function QuickButtonSheet({ index, value, onClose, onSave, onReset }: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={index != null} onClose={onClose} title={t('waterScreen.quick.title')} testID="quick-sheet">
      {index != null ? <Body key={`${index}-${value}`} index={index} value={value} onSave={onSave} onReset={onReset} /> : null}
    </BottomSheet>
  );
}

function Body({ index, value, onSave, onReset }: { index: number; value: number; onSave: Props['onSave']; onReset: Props['onReset'] }) {
  const { t, i18n } = useTranslation();
  const [val, setVal] = useState(value);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  return (
    <View style={styles.form}>
      <KitText tone="text2">{t('waterScreen.quick.note')}</KitText>
      <Stepper
        label={t('waterScreen.quick.amount')}
        value={val}
        min={QUICK_MIN}
        max={QUICK_MAX}
        onChange={(v) => setVal(stepQuick(val, v > val ? '+' : '-'))}
        format={(v) => t('waterScreen.mlValue', { ml: fmt(v) })}
        testID="quick-stepper"
      />
      <View style={styles.chips}>
        {QK_PRESETS.map((v) => (
          <Chip key={v} variant="amount" selected={v === val} label={fmt(v)} onPress={() => setVal(v)} testID={`quick-preset-${v}`} />
        ))}
      </View>
      <Button full label={t('water.save')} onPress={() => onSave(index, val)} testID="quick-save" />
      <Button full variant="ghost" label={t('waterScreen.quick.reset', { list: DEF_Q.map(fmt).join(', ') })} onPress={onReset} testID="quick-reset" />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
