import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable } from '../components/kit';
import { URINE_LEVELS, type UrineLevel } from '../logic/urine';
import { useTheme } from '../theme/core';
import { URINE_SWATCHES } from '../theme/palettes';
import { size } from '../theme/tokens';

/**
 * The quick urine log: 4 colours from very light to very dark. One tap logs a visit at that colour; the same 4 steps
 * as the home-screen widget, so both log the same thing.
 */
export function UrineScale({ onLog }: { onLog: (level: UrineLevel) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.wrap} testID="urine-scale">
      <KitText role="bodySemi">{t('waterScreen.urine.title')}</KitText>
      <View style={styles.row}>
        {URINE_LEVELS.map((level) => (
          <Tappable
            key={level}
            label={t('waterScreen.urine.logLevel', { level: t(`waterScreen.urine.level.${level}`) })}
            hapticKind="success"
            onPress={() => onLog(level)}
            style={styles.step}
            testID={`urine-log-${level}`}
          >
            <View style={[styles.swatch, { backgroundColor: URINE_SWATCHES[level], borderColor: colors.line, borderRadius: radius.pill }]} />
            <KitText size="caption" tone="text2" style={styles.center}>{t(`waterScreen.urine.level.${level}`)}</KitText>
          </Tappable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, alignItems: 'center', gap: 4, minHeight: size.tap, paddingVertical: 4 },
  swatch: { width: size.tap - 12, height: size.tap - 12, borderWidth: StyleSheet.hairlineWidth },
  center: { textAlign: 'center' },
});
