// "Your forest" (Daily Log Next features/forest): a tree for every day the water goal was reached over the last
// 8 weeks, three numbers (trees, day streak, best streak), the badge row, and a line for the day you tap.
// The trees are Daily Log Next's own drawing (lib/forest plantSvg), shown with react-native-svg's SvgXml.
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SvgXml } from 'react-native-svg';
import { getDb } from '../db';
import { getDailyGoal } from '../db/water';
import { loadDiary } from '../db/diary';
import { BottomSheet, Card, KitText, Tappable } from '../components/kit';
import { getWaterTotal } from '../dln/history/water';
import { BADGE_IDS, type BadgeId, type Badges } from '../dln/rewards';
import { dayKind, firstDay, forestCells, forestStats, plantSvg, FOREST_ROWS, type DayKind, type DayKindName, type ForestCell, type ForestStats } from '../dln/forest/forest';
import { keyToDate, shiftDateKey } from '../dln/time/day';
import { useTheme } from '../theme';
import { runBadges } from './badges';
import { sceneXml } from './scene';

type Model = { cells: ForestCell[]; stats: ForestStats; kindOf: (key: string) => DayKind; badges: Badges };

export function ForestSheet({ visible, onClose, userId, today }: { visible: boolean; onClose: () => void; userId: string; today: string }) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('forest.title')} testID="forest-sheet">
      {visible ? <ForestBody userId={userId} today={today} /> : null}
    </BottomSheet>
  );
}

function ForestBody({ userId, today }: { userId: string; today: string }) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const [model, setModel] = useState<Model | null>(null);
  const [sel, setSel] = useState(today);

  useEffect(() => {
    let live = true;
    void (async () => {
      const db = await getDb();
      const from = shiftDateKey(today, -7 * FOREST_ROWS - 400);
      const [data, goal, b] = await Promise.all([loadDiary(db, userId, from, today), getDailyGoal(db, userId), runBadges(db, userId).catch(() => ({ badges: {} as Badges }))]);
      const waterOf = (k: string) => getWaterTotal(data[k] ?? []);
      const first = firstDay(data, today);
      if (live)
        setModel({
          cells: forestCells(first, today, waterOf, goal),
          stats: forestStats(first, today, waterOf, goal),
          kindOf: (k) => dayKind(k, first, today, waterOf, goal),
          badges: b.badges,
        });
    })().catch(() => undefined);
    return () => { live = false; };
  }, [userId, today]);

  if (!model) return <KitText tone="text2">…</KitText>;
  const w = Math.min(width - 32, 480);
  const h = (w * 310) / 360;
  const scale = w / 360;
  const day = (k: string) => keyToDate(k).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' });
  const ml = (n: number) => Math.round(n).toLocaleString(i18n.language);
  const caption = (k: string) => {
    const K = model.kindOf(k);
    return t(`forest.${K.k}`, { day: day(k), ml: ml(K.ml) });
  };
  const { stats } = model;

  return (
    <View style={styles.body}>
      <View style={styles.stats} testID="forest-stats">
        <Stat n={stats.trees} label={t('forest.trees', { count: stats.trees })} />
        <Stat n={stats.cur} label={t('forest.streak')} />
        <Stat n={stats.best} label={t('forest.best')} />
      </View>
      <BadgeRow badges={model.badges} day={day} />
      <View style={{ width: w, height: h }} accessibilityLabel={t('forest.label')} testID="forest-scene">
        <SvgXml xml={sceneXml(model.cells, sel)} width={w} height={h} />
        {model.cells
          .filter((c) => c.kind.k !== 'future')
          .map((c) => (
            <Tappable
              key={c.key}
              label={caption(c.key)}
              onPress={() => setSel(c.key)}
              style={[styles.hit, { left: (c.x - 18 * c.scale) * scale, top: (c.y - 44 * c.scale) * scale, width: 36 * c.scale * scale, height: 50 * c.scale * scale }]}
              testID={`forest-day-${c.key}`}
            >
              <View />
            </Tappable>
          ))}
      </View>
      <View testID="forest-caption">
        <KitText tone="text2">{sel ? caption(sel) : t('forest.tap')}</KitText>
      </View>
      <View style={styles.legend}>
        <Legend kind="tree" label={t('forest.legendTree')} />
        <Legend kind="young" label={t('forest.legendYoung')} />
        <Legend kind="dry" label={t('forest.legendDry')} />
      </View>
      <KitText size="caption" tone="text2">{t('forest.note')}</KitText>
    </View>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <KitText size="title" role="displayBold" tabular>{String(n)}</KitText>
      <KitText size="caption" tone="text2" align="center">{label}</KitText>
    </View>
  );
}

function Legend({ kind, label }: { kind: DayKindName; label: string }) {
  return (
    <View style={styles.legendItem}>
      <SvgXml xml={`<svg viewBox="-18 -48 36 52">${plantSvg(kind, 0.2, 1)}</svg>`} width={18} height={26} />
      <KitText size="caption" tone="text2">{label}</KitText>
    </View>
  );
}

export function BadgeRow({ badges, day }: { badges: Badges; day: (k: string) => string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.stack} testID="forest-badges">
      <KitText size="label" role="bodySemi" tone="text2" header>{t('forest.badges')}</KitText>
      <View style={styles.badges}>
        {BADGE_IDS.map((id: BadgeId) => {
          const b = badges[id];
          const sub = b ? ((b.n ?? 1) > 1 && id === 'comeback' ? t('forest.earnedTimes', { date: day(b.on), n: b.n }) : t('forest.earned', { date: day(b.on) })) : t(`forest.hint.${id}`);
          return (
            <Card key={id} style={[styles.badge, { borderRadius: radius.card, opacity: b ? 1 : 0.6 }]} testID={`forest-badge-${id}${b ? '-on' : ''}`}>
              <View style={[styles.dot, { backgroundColor: b ? colors.accent : colors.line }]} />
              <KitText size="label" role="bodySemi" align="center">{t(`forest.badge.${id}`)}</KitText>
              <KitText size="caption" tone="text2" align="center">{b ? sub : `${t('forest.notEarned')}. ${sub}`}</KitText>
            </Card>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, alignItems: 'stretch' },
  stack: { gap: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center' },
  hit: { position: 'absolute' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', gap: 8 },
  badge: { flex: 1, alignItems: 'center', gap: 4, padding: 12 },
  dot: { width: 20, height: 20, borderRadius: 10 },
});
