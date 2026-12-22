// The Today strip (Daily Log Next features/today/HomeLayout TodayStrip): water % of the goal with a bar, to-dos
// done of total, and last night's sleep. One card, three taps, thin lines between them; each pops and opens its place.
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Card, Icons, KitText, Tappable } from '../components/kit';
import type { Icon } from '../components/kit/icons';
import { useTheme } from '../theme';
import { usePopAnim } from '../theme/motion';
import type { Palette } from '../theme/palettes';
import { size } from '../theme/tokens';
import type { TodayStrip } from './layout';

/** DLN fmtSleep: rounds the whole night to minutes first, so 7.999 h is "8h 00m", never "7h 60m". */
export function sleepParts(hours: number): { h: number; m: string } {
  const total = Math.round(hours * 60);
  return { h: Math.floor(total / 60), m: String(total % 60).padStart(2, '0') };
}

function Cell({ icon: IconC, color, value, label, a11y, bar, line, onPress, testID }: { icon: Icon; color: keyof Palette; value: string; label: string; a11y: string; bar?: number; line?: boolean; onPress: () => void; testID: string }) {
  const { colors, radius } = useTheme();
  const pop = usePopAnim();
  return (
    <Animated.View style={[styles.slot, pop.style]}>
      {line ? <View style={[styles.line, { borderLeftColor: colors.line }]} /> : null}
      <Tappable label={a11y} onPress={() => { pop.play(); onPress(); }} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.cell, { borderRadius: radius.md }]} testID={testID}>
        <IconC size={size.iconMd} color={colors[color]} />
        <KitText size="subhead" role="bodyBold" tabular>{value}</KitText>
        <KitText size="caption" tone="text2" numberOfLines={2}>{label}</KitText>
        {bar != null ? (
          <View style={[styles.track, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
            <View style={[styles.fill, { width: `${Math.round(bar * 100)}%`, backgroundColor: colors[color], borderRadius: radius.pill }]} />
          </View>
        ) : null}
      </Tappable>
    </Animated.View>
  );
}

export function TodayStripCard({ strip, onWater, onTodos, onSleep }: { strip: TodayStrip; onWater: () => void; onTodos: () => void; onSleep: () => void }) {
  const { t } = useTranslation();
  const water = t('home.strip.pct', { pct: strip.pct });
  const todos = strip.total ? t('home.strip.todos', { done: strip.done, total: strip.total }) : '0';
  const sleep = strip.sleep == null ? t('home.strip.log') : t('share.hours', sleepParts(strip.sleep));
  const sleepLabel = t(strip.sleep == null ? 'home.strip.sleepLog' : 'home.strip.slept');
  return (
    <Card style={styles.card} testID="home-today">
      <View style={styles.row}>
        <Cell icon={Icons.Drop} color="catWater" value={water} label={t('home.strip.water')} a11y={`${water} ${t('home.strip.water')}`} bar={strip.barPct} onPress={onWater} testID="home-today-water" />
        <Cell icon={Icons.CheckCircle} color="accent" value={todos} label={t('home.strip.todosSub')} a11y={`${todos} ${t('home.strip.todosSub')}`} line onPress={onTodos} testID="home-today-todos" />
        <Cell icon={Icons.Moon} color="catSleep" value={sleep} label={sleepLabel} a11y={`${sleep} ${sleepLabel}`} line onPress={onSleep} testID="home-today-sleep" />
      </View>
    </Card>
  );
}

// DLN home.css #hx .hx-today: card padding 4, each cell padding 12 with a 4 gap, min height 44, a hairline on the
// left of cells 2 and 3 inset 12 at the top and bottom.
const styles = StyleSheet.create({
  card: { padding: 4 },
  row: { flexDirection: 'row' },
  slot: { flex: 1, minWidth: 0 },
  line: { position: 'absolute', left: 0, top: 12, bottom: 12, borderLeftWidth: size.line },
  cell: { flex: 1, gap: 4, padding: 12, minHeight: 44 },
  track: { height: 4, width: '100%', overflow: 'hidden' },
  fill: { height: 4 },
});
