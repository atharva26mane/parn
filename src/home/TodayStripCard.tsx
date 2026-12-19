// The Today strip (Daily Log Next features/today/HomeLayout TodayStrip): water % of the goal with a bar, to-dos
// done of total, and last night's sleep. Each one opens its place.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Icons, KitText, Tappable } from '../components/kit';
import type { Icon } from '../components/kit/icons';
import { useTheme } from '../theme';
import type { Palette } from '../theme/palettes';
import { size } from '../theme/tokens';
import type { TodayStrip } from './layout';

function Cell({ icon: IconC, color, value, label, a11y, bar, onPress, testID }: { icon: Icon; color: keyof Palette; value: string; label: string; a11y: string; bar?: number; onPress: () => void; testID: string }) {
  const { colors, radius } = useTheme();
  return (
    <Tappable label={a11y} onPress={onPress} style={styles.cell} testID={testID}>
      <IconC size={size.iconSm} color={colors[color]} />
      <KitText size="subhead" role="bodyBold" tabular>{value}</KitText>
      <KitText size="caption" tone="text2" numberOfLines={2}>{label}</KitText>
      {bar != null ? (
        <View style={[styles.track, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
          <View style={[styles.fill, { width: `${Math.round(bar * 100)}%`, backgroundColor: colors[color], borderRadius: radius.pill }]} />
        </View>
      ) : null}
    </Tappable>
  );
}

export function TodayStripCard({ strip, onWater, onTodos, onSleep }: { strip: TodayStrip; onWater: () => void; onTodos: () => void; onSleep: () => void }) {
  const { t } = useTranslation();
  const water = t('home.strip.pct', { pct: strip.pct });
  const todos = strip.total ? t('home.strip.todos', { done: strip.done, total: strip.total }) : '0';
  const sleep = strip.sleep == null ? t('home.strip.log') : t('share.hours', { h: Math.floor(strip.sleep), m: String(Math.round((strip.sleep % 1) * 60)).padStart(2, '0') });
  const sleepLabel = t(strip.sleep == null ? 'home.strip.sleepLog' : 'home.strip.slept');
  return (
    <Card style={styles.card} testID="home-today">
      <View style={styles.row}>
        <Cell icon={Icons.Drop} color="catWater" value={water} label={t('home.strip.water')} a11y={`${water} ${t('home.strip.water')}`} bar={strip.barPct} onPress={onWater} testID="home-today-water" />
        <Cell icon={Icons.CheckCircle} color="accent" value={todos} label={t('home.strip.todosSub')} a11y={`${todos} ${t('home.strip.todosSub')}`} onPress={onTodos} testID="home-today-todos" />
        <Cell icon={Icons.Moon} color="catSleep" value={sleep} label={sleepLabel} a11y={`${sleep} ${sleepLabel}`} onPress={onSleep} testID="home-today-sleep" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12 },
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, gap: 4, paddingVertical: 4, paddingHorizontal: 4 },
  track: { height: 4, overflow: 'hidden', marginTop: 4 },
  fill: { height: 4 },
});
