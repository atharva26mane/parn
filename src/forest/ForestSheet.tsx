// "Your forest" (Daily Log Next features/forest): a tree for every day the water goal was reached over the last
// 8 weeks, three numbers (trees, day streak, best streak), the badge row with Daily Log Next's drawings, and a line
// for the day you tap. Daily Log Next has no motion here, so neither does Parn.
// The trees are Daily Log Next's own drawing (lib/forest plantSvg), shown with react-native-svg's SvgXml.
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { getDb } from '../db';
import { getDailyGoal } from '../db/water';
import { loadDiary } from '../db/diary';
import { BottomSheet, KitText, Tappable } from '../components/kit';
import { getWaterTotal } from '../dln/history/water';
import { BADGE_IDS, type BadgeId, type Badges } from '../dln/rewards';
import { dayKind, firstDay, forestCells, forestStats, plantSvg, FOREST_ROWS, type DayKind, type DayKindName, type ForestCell, type ForestStats } from '../dln/forest/forest';
import { keyToDate, shiftDateKey } from '../dln/time/day';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { runBadges } from './badges';
import { sceneXml } from './scene';

type Model = { cells: ForestCell[]; stats: ForestStats; kindOf: (key: string) => DayKind; badges: Badges };

export function ForestSheet({ visible, onClose, userId, today }: { visible: boolean; onClose: () => void; userId: string; today: string }) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('forest.title')} doneLabel={t('forest.done')} testID="forest-sheet">
      {visible ? <ForestBody userId={userId} today={today} /> : null}
    </BottomSheet>
  );
}

function ForestBody({ userId, today }: { userId: string; today: string }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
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

  const w = Math.min(width - 32, 480);
  const h = (w * 310) / 360;
  // While the days load, keep the page's shape (three empty numbers and the empty scene) so nothing jumps.
  if (!model) return <Loading w={w} h={h} />;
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
      <View style={[styles.scene, { width: w, height: h, backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radius.xl }]} accessibilityLabel={t('forest.label')} testID="forest-scene">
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
      <View testID="forest-caption" accessibilityLiveRegion="polite" style={styles.caption}>
        <KitText size="label" role="bodySemi" align="center">{sel ? caption(sel) : t('forest.tap')}</KitText>
      </View>
      <View style={styles.legend}>
        <Legend kind="tree" label={t('forest.legendTree')} />
        <Legend kind="young" label={t('forest.legendYoung')} />
        <Legend kind="dry" label={t('forest.legendDry')} />
      </View>
      <KitText size="label" tone="text2">{t('forest.note')}</KitText>
    </View>
  );
}

function Stat({ n, label }: { n: number | null; label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card }]}>
      <KitText size="title" role="display" tabular>{n == null ? ' ' : String(n)}</KitText>
      <KitText size="caption" role="bodySemi" tone="text2" align="center">{label}</KitText>
    </View>
  );
}

function Loading({ w, h }: { w: number; h: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.body} testID="forest-loading" accessibilityLabel={t('forest.loading')}>
      <View style={styles.stats}>
        <Stat n={null} label={t('forest.trees', { count: 0 })} />
        <Stat n={null} label={t('forest.streak')} />
        <Stat n={null} label={t('forest.best')} />
      </View>
      <View style={[styles.scene, { width: w, height: h, backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radius.xl }]} />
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
  const theme = useTheme();
  const { colors, radius } = theme;
  return (
    <View style={styles.stack} testID="forest-badges">
      <KitText size="label" role="bodyBold" tone="text2" header style={styles.badgesHead}>{t('forest.badges')}</KitText>
      <View style={styles.badges}>
        {BADGE_IDS.map((id: BadgeId) => {
          const b = badges[id];
          const sub = b ? ((b.n ?? 1) > 1 && id === 'comeback' ? t('forest.earnedTimes', { date: day(b.on), n: b.n }) : t('forest.earned', { date: day(b.on) })) : t(`forest.hint.${id}`);
          return (
            <View
              key={id}
              accessible
              accessibilityLabel={`${t(`forest.badge.${id}`)}: ${b ? sub : `${t('forest.notEarned')}. ${sub}`}`}
              style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.cardEdge, borderRadius: radius.md }, theme.shadow(1)]}
              testID={`forest-badge-${id}${b ? '-on' : ''}`}
            >
              <BadgeIcon id={id} color={b ? colors.accent : colors.text3} />
              <View style={[styles.badgeText, { opacity: b ? 1 : 0.7 }]}>
                <KitText size="label" role="bodyBold" align="center">{t(`forest.badge.${id}`)}</KitText>
                <KitText size="caption" role="bodySemi" tone="text2" align="center">{sub}</KitText>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Daily Log Next's badge drawings (features/insights/badges.tsx ICON): a pencil, a flame and a turn-back arrow.
const BADGE_PATHS: Record<BadgeId, string[]> = {
  first: ['M5 19l1-4L17 4l3 3L9 18z', 'M14 7l3 3'],
  streak7: ['M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z'],
  comeback: ['M4 12a8 8 0 1 0 3-6.2', 'M4 4v4h4'],
};

function BadgeIcon({ id, color }: { id: BadgeId; color: string }) {
  return (
    <Svg width={size.iconLg} height={size.iconLg} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {(BADGE_PATHS[id] ?? []).map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // DLN .r5-stack: 12 between the parts. The badge heading sits 16 in from the edge, 8 above the badges (.bd-h).
  body: { gap: 12, alignItems: 'stretch' },
  stack: { gap: 0 },
  badgesHead: { marginHorizontal: 16, marginBottom: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 8, borderWidth: 1 },
  scene: { alignSelf: 'center', overflow: 'hidden', borderWidth: 1 },
  caption: { minHeight: 24, justifyContent: 'center' },
  hit: { position: 'absolute' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', gap: 8 },
  badge: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 8, minHeight: 44, borderWidth: 1 },
  badgeText: { alignItems: 'center', gap: 4 },
});
