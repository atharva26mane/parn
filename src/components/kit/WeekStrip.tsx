import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { StripDay } from '../../logic/weekStrip';
import { useTheme } from '../../theme/core';
import { Check } from './icons';
import { KitText } from './KitText';
import { Ring } from './Ring';
import { Tappable } from './Tappable';

/** Seven days with a small goal ring each. Today has a filled background; a met day has a check. */
export function WeekStrip({ days, onPick }: { days: StripDay[]; onPick?: (key: string) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="list">
      {days.map((d) => {
        const name = t(`kit.weekday.${d.weekday}`);
        const status = d.future ? t('kit.dayFuture') : d.met ? t('kit.dayMet') : t('kit.dayPct', { pct: Math.round(d.pct * 100) });
        return (
          <Tappable key={d.key} label={`${t(`kit.weekdayLong.${d.weekday}`)} ${d.date}, ${status}`} state={{ selected: d.today }} disabled={d.future || !onPick} onPress={() => onPick?.(d.key)} hapticKind="tick" style={[styles.day, { borderRadius: radius.md, backgroundColor: d.today ? colors.accentSoft : 'transparent' }]}>
            <KitText size="caption" role={d.today ? 'bodyBold' : 'bodyMedium'} tone={d.today ? 'text' : 'muted'} align="center">{name}</KitText>
            <Ring pct={d.future ? 0 : d.pct} size={34} stroke={4}>
              {d.met ? <Check size={14} weight="bold" color={colors.accent} /> : <KitText size="caption" role="bodySemi" align="center">{String(d.date)}</KitText>}
            </Ring>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8 },
});
