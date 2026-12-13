// Insights sheet, matched to Daily Log Next (Settings > Insights): streaks, water for the last 7 days with the goal
// line, the 5-week map, the sleep trend, and a summary of the last 7 days to copy.
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Divider, Icons, KitText, Tappable, useToast } from '../components/kit';
import { useTheme } from '../theme';
import { getDb } from '../db';
import { loadDiary } from '../db/diary';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/copy';
import { keyToDate, shiftKey } from '../logic/dates';
import { mix } from '../water/walk';
import { BAR_H, heatMap, insightBars, insightStats, weekCopyText, weekStats } from '../dln/insights/streaks';
import { sleepView } from '../dln/insights/trends';
import type { AllData } from '../dln/storage/types';
import { copyDeps } from './dayCopy';
import { formatDayForCopy } from '../dln/copy/dayCopy';
import { dateYear } from './format';

const SPAN = 70; // enough for 5 weeks, 14 nights and the week before

type Props = { visible: boolean; onClose: () => void; userId: string; goal: number; today: string; onOpenDay: (key: string) => void };

/** Noon on the app's day, so Daily Log Next's 4 AM rule lands on the same day as Parn's. */
const noonOf = (key: string) => { const d = keyToDate(key); d.setHours(12, 0, 0, 0); return d; };

export function InsightsSheet({ visible, onClose, userId, goal, today, onOpenDay }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { colors, radius } = useTheme();
  const [data, setData] = useState<AllData>({});

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb().then((db) => loadDiary(db, userId, shiftKey(today, -SPAN), today)).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [visible, today, userId]);

  const now = useMemo(() => noonOf(today), [today]);
  const ctx = useMemo(() => ({ data, target: goal }), [data, goal]);
  const stats = useMemo(() => insightStats(ctx, now), [ctx, now]);
  const bars = useMemo(() => insightBars(ctx, now), [ctx, now]);
  const heat = useMemo(() => heatMap(ctx, now), [ctx, now]);
  const sleep = useMemo(() => sleepView(data, now), [data, now]);
  const week = useMemo(() => weekStats(ctx, now), [ctx, now]);
  const lang = i18n.language;
  const dayShort = (k: string) => keyToDate(k).toLocaleDateString(lang, { weekday: 'short' });

  const tiles = [
    { value: String(stats.cur), label: t('insights.streak') },
    { value: String(stats.best), label: t('insights.bestStreak') },
    { value: String(stats.avg), label: t('insights.avg') },
    { value: `${stats.logged}/7`, label: t('insights.loggedWeek') },
  ];
  // Daily Log Next's four steps: empty, light, halfway between light and full, full.
  const lvlColor = [colors.surface2, colors.accentSoft, mix(colors.accentSoft, colors.accent, 0.5), colors.accent];

  const copy = async () => {
    const at = new Date();
    const text = weekCopyText(week, goal, ctx, (k) => formatDayForCopy(data, k, at, copyDeps(goal)));
    if (!text) {
      haptic.warn();
      toast({ message: t('insights.copyEmpty'), kind: 'warning' });
      return;
    }
    const ok = await copyText(text);
    if (ok) haptic.success();
    else haptic.warn();
    toast({ message: t(ok ? 'insights.copied' : 'insights.copyFail'), kind: ok ? 'success' : 'warning' });
  };

  const open = (k: string) => { onClose(); onOpenDay(k); };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('insights.title')} testID="insights-sheet">
      {[0, 2].map((row) => (
        <View key={row} style={styles.row}>
          {tiles.slice(row, row + 2).map((tile) => (
            <View key={tile.label} style={styles.stat} accessible accessibilityLabel={`${tile.value} ${tile.label}`}>
              <KitText size="heading" role="displayBold" tabular>{tile.value}</KitText>
              <KitText size="label" tone="text2">{tile.label}</KitText>
              {row === 0 ? <Divider /> : null}
            </View>
          ))}
        </View>
      ))}

      <KitText size="subhead" role="bodyBold" header>{t('insights.bars')}</KitText>
      <View>
        <View style={[styles.chart, { height: BAR_H }]}>
          {bars.bars.map((b) => (
            <Tappable key={b.k} label={t('insights.barLabel', { day: dateYear(lang, b.k), ml: b.ml })} onPress={() => open(b.k)} style={styles.barCol} testID={`ins-bar-${b.k}`}>
              <View style={[styles.bar, { height: Math.max(4, b.h), backgroundColor: b.met ? colors.water : colors.waterSoft, borderRadius: radius.sm }]} />
            </Tappable>
          ))}
          <View pointerEvents="none" style={[styles.goal, { bottom: Math.max(0, bars.goalBottom - 24) }]}>
            <Svg width="100%" height={2}>
              <Line x1="0" y1="1" x2="100%" y2="1" stroke={colors.text3} strokeWidth={1} strokeDasharray="4 4" />
            </Svg>
          </View>
        </View>
        <View style={styles.labels}>
          {bars.bars.map((b) => <KitText key={b.k} size="caption" role={b.today ? 'bodyBold' : 'body'} tone={b.today ? 'text' : 'text2'} align="center" style={styles.labelCol}>{dayShort(b.k)}</KitText>)}
        </View>
      </View>
      <Divider />
      <KitText size="label" tone="text2">{t('insights.barsNote', { goal })}</KitText>

      <KitText size="subhead" role="bodyBold" header>{t('insights.heat')}</KitText>
      <View style={styles.heat}>
        {[0, 1, 2, 3, 4].map((r) => (
          <View key={r} style={styles.row8}>
            {heat.slice(r * 7, r * 7 + 7).map((c, i) => (
              c.k ? (
                <Tappable key={c.k} label={t('insights.cellLabel', { day: dateYear(lang, c.k), what: t(`insights.lvl${c.lvl}`) })} onPress={() => open(c.k as string)} style={styles.cellWrap} testID={`ins-heat-${c.k}`}>
                  <View style={[styles.cell, { backgroundColor: lvlColor[c.lvl], borderRadius: radius.md, borderColor: c.now ? colors.text : 'transparent' }]} />
                </Tappable>
              ) : <View key={`e${i}`} style={styles.cellWrap} />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {[3, 2, 1, 0].map((l) => (
          <View key={l} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: lvlColor[l] }]} />
            <KitText size="caption" tone="text2">{t(`insights.lvl${l}`)}</KitText>
          </View>
        ))}
      </View>

      <KitText size="subhead" role="bodyBold" header>{t('insights.sleep')}</KitText>
      {sleep.view ? (
        <View style={styles.gap8} testID="ins-sleep">
          <View style={styles.sleepHead}>
            <KitText size="heading" role="displayBold" tabular>{sleep.view.top.replace(/^(\d+)h (\d+)m$/, (_, h: string, m: string) => t('insights.hm', { h, m: String(Number(m)) }))}</KitText>
            <KitText size="label" tone="text2">{t('insights.sleepAvg')}</KitText>
          </View>
          <View style={[styles.chart, { height: BAR_H }]}>
            {sleep.view.bars.map((b, i) => (
              <View key={i} style={styles.sleepCol}>
                <View style={[styles.bar, { height: `${b.h}%`, backgroundColor: b.good ? colors.accent : colors.accentSoft, borderRadius: radius.sm }]} />
              </View>
            ))}
          </View>
          <View style={styles.labels}>
            {sleep.view.days.map((d, i) => <KitText key={i} size="caption" tone="text2" align="center" style={styles.labelCol}>{d}</KitText>)}
          </View>
          <KitText size="label" tone="text2">{t('insights.sleepNote')}</KitText>
        </View>
      ) : (
        <KitText tone="text2">{t('insights.sleepEmpty')}</KitText>
      )}

      <KitText size="subhead" role="bodyBold" header>{t('insights.week')}</KitText>
      <KitText tone="text2">{week.logged.length ? t('insights.weekNote', { logged: week.logged.length, met: week.met, avg: week.avg }) : t('insights.weekNone')}</KitText>
      <Button full icon={Icons.CopyIcon} label={t('insights.copy')} onPress={() => void copy()} testID="insights-copy" />
      <KitText size="label" tone="text2">{t('insights.copyNote')}</KitText>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, gap: 4, paddingBottom: 8 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  barCol: { flex: 1, justifyContent: 'flex-end', alignItems: 'stretch', minHeight: 44 },
  bar: { width: '100%' },
  goal: { position: 'absolute', left: 0, right: 0, height: 2 },
  labels: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  labelCol: { flex: 1 },
  // Stretches to the chart's height so a bar's % height has something to measure against.
  sleepCol: { flex: 1, alignSelf: 'stretch', justifyContent: 'flex-end' },
  heat: { gap: 8 },
  row8: { flexDirection: 'row', gap: 8 },
  cellWrap: { flex: 1, aspectRatio: 1 },
  cell: { flex: 1, borderWidth: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  gap8: { gap: 8 },
  sleepHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
});
