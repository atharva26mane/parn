import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { StripDay } from '../../logic/weekStrip';
import { useTheme } from '../../theme/core';
import { usePopAnim } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { Ring } from './Ring';
import { Tappable } from './Tappable';

/**
 * Daily Log Next's .ds-week: seven days, each a short name ("Mon") over a small ring with the date.
 * Today is in the theme colour with a dot under it; the picked day (today unless another is picked) has a soft fill;
 * a met day has a green ring; future days are faded. Home draws the rings in the water colour until the goal is met (ringColor water).
 */
export function WeekStrip({ days, selected, onPick, ringColor = 'accent' }: { days: StripDay[]; selected?: string; onPick?: (key: string) => void; ringColor?: 'accent' | 'water' }) {
  const pick = selected ?? days.find((d) => d.today)?.key;
  return (
    <View style={styles.row} accessibilityRole="list">
      {days.map((d) => <Day key={d.key} d={d} picked={pick === d.key} onPick={onPick} ringColor={ringColor} />)}
    </View>
  );
}

/** One day. A tap pops it (DLN pop(): scale 1, 1.08, 1 over 380 ms) as it opens. */
function Day({ d, picked, onPick, ringColor }: { d: StripDay; picked: boolean; onPick?: (key: string) => void; ringColor: 'accent' | 'water' }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const pop = usePopAnim();
  const name = t(`kit.weekdayShort.${d.weekday}`);
  const status = d.future ? t('kit.dayFuture') : d.met ? t('kit.dayMet') : t('kit.dayPct', { pct: Math.round(d.pct * 100) });
  return (
    <Animated.View style={[styles.slot, pop.style]}>
      <Tappable label={`${t(`kit.weekdayLong.${d.weekday}`)} ${d.date}, ${status}`} state={{ selected: picked }} disabled={d.future || !onPick} onPress={() => { pop.play(); onPick?.(d.key); }} hapticKind="tick" style={[styles.day, { borderRadius: radius.md, backgroundColor: picked ? colors.accentSoft : 'transparent' }, d.future ? styles.future : null]}>
        <KitText size="caption" role={d.today ? 'display' : 'bodySemi'} tone={picked ? 'text' : d.today ? 'accent' : 'text3'} align="center">{name}</KitText>
        <Ring pct={d.future ? 0 : d.pct} size={size.dayRing} stroke={4} color={d.met ? 'good' : ringColor}>
          <KitText size="label" role={d.today ? 'display' : 'bodyBold'} tone={d.today ? 'accent' : 'text'} align="center" tabular>{String(d.date)}</KitText>
        </Ring>
        {d.today ? <View style={[styles.todayDot, { backgroundColor: colors.accent, borderRadius: radius.pill }]} /> : <View style={styles.todayDot} />}
      </Tappable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  slot: { flex: 1 },
  day: { flex: 1, minHeight: size.dayMin, alignItems: 'center', gap: 4, paddingVertical: 8 },
  future: { opacity: 0.5 },
  todayDot: { width: 4, height: 4 },
});
