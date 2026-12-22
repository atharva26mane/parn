// Insights sheet, matched to Daily Log Next (More > Insights): four plain figures in two columns (the gentle water
// streak with its snowflake first), water for the last 7 days with the goal line, the 5-week map, the trends switch (Weight with this
// week's average, the change against last month and Log weight; Sleep with yesterday's caffeine and what goes with
// better nights; Stool once there are entries) and a summary of the last 7 days to copy.
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, KitText, SegmentedControl, Tappable, useToast } from '../components/kit';
import { useTheme } from '../theme';
import { getDb } from '../db';
import { loadDiary } from '../db/diary';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/copy';
import { keyToDate, shiftKey } from '../logic/dates';
import { mix } from '../water/walk';
import { BAR_H, heatMap, insightBars, insightStats, weekCopyText, weekStats } from '../dln/insights/streaks';
import { sleepView, stoolView, weightView } from '../dln/insights/trends';
import { saveOps } from '../home/saveCards';
import { emitDayChanged } from '../lib/dayEvents';
import { WeightForm } from '../track/WeightForm';
import { clock } from '../track/text';
import { cafSettings, cafSummary, getCafCutoff, sleepFacts } from '../track/trackLogic';
import type { AllData } from '../dln/storage/types';
import { copyDeps } from './dayCopy';
import { formatDayForCopy } from '../dln/copy/dayCopy';
import { dateYear } from './format';
import { size } from '../theme/tokens';
import { weightStats } from '../dln/track/weight';
import { gentleWaterStreak } from './insightsLogic';
import { keep, type TrendTab } from './keep';
import { StatGrid } from './WeekSheet';

/** "+1.5" / "-0.8" / "0", to one decimal. */
const signed = (d: number) => { const r = Math.round(d * 10) / 10; return (r > 0 ? '+' : '') + String(r); };
/** "72.4" */
const one = (v: number) => String(Math.round(v * 10) / 10);

const SPAN = 70; // enough for 5 weeks, 14 nights and the week before

type Props = { visible: boolean; onClose: () => void; userId: string; goal: number; today: string; onOpenDay: (key: string) => void };

/** Noon on the app's day, so Daily Log Next's 4 AM rule lands on the same day as Parn's. */
const noonOf = (key: string) => { const d = keyToDate(key); d.setHours(12, 0, 0, 0); return d; };

export function InsightsSheet({ visible, onClose, userId, goal, today, onOpenDay }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { colors, radius } = useTheme();
  const [data, setData] = useState<AllData>({});
  const [cutoff, setCutoff] = useState('16:00');
  const [logWeight, setLogWeight] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [tabState, setTabState] = useState<TrendTab>(keep.trend);
  /** The trend tab stays as it was between openings (Daily Log Next's module variable). */
  const setTab = (v: TrendTab) => { keep.trend = v; setTabState(v); };

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb().then(async (db) => {
      const [d, c] = await Promise.all([loadDiary(db, userId, shiftKey(today, -SPAN), today), getCafCutoff(db, userId)]);
      if (live) { setData(d); setCutoff(c); }
    });
    return () => { live = false; };
  }, [visible, today, userId, reload]);

  const now = useMemo(() => noonOf(today), [today]);
  const ctx = useMemo(() => ({ data, target: goal }), [data, goal]);
  const stats = useMemo(() => insightStats(ctx, now), [ctx, now]);
  const bars = useMemo(() => insightBars(ctx, now), [ctx, now]);
  const heat = useMemo(() => heatMap(ctx, now), [ctx, now]);
  const sleep = useMemo(() => sleepView(data, now), [data, now]);
  const week = useMemo(() => weekStats(ctx, now), [ctx, now]);
  const weight = useMemo(() => weightView(data, now), [data, now]);
  const stool = useMemo(() => stoolView(data, now), [data, now]);
  const caf = useMemo(() => cafSummary(data, shiftKey(today, -1), cutoff), [data, today, cutoff]);
  const facts = useMemo(() => sleepFacts(data, cafSettings(cutoff, goal), now), [data, cutoff, goal, now]);
  const gentle = useMemo(() => gentleWaterStreak(ctx, now), [ctx, now]);
  const wStats = useMemo(() => weightStats(data, now), [data, now]);
  // Stool is hidden for new users, so its tab shows only once there are entries.
  const tab: TrendTab = tabState === 'stool' && !stool.view ? 'weight' : tabState;
  const tabs: { value: TrendTab; label: string }[] = [
    { value: 'weight', label: t('insights.tab.weight') },
    { value: 'sleep', label: t('insights.tab.sleep') },
    ...(stool.view ? [{ value: 'stool' as const, label: t('insights.tab.stool') }] : []),
  ];

  const saveWeight = async (op: Parameters<typeof saveOps>[1][number]) => {
    if (busy) return;
    setBusy(true);
    try {
      await saveOps(userId, [op]);
      haptic.success();
      toast({ message: t('track.weight.saved'), kind: 'success' });
      emitDayChanged();
      setLogWeight(false);
      setReload((n) => n + 1);
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    } finally {
      setBusy(false);
    }
  };
  const lang = i18n.language;
  /** "0.8 kg less than last month" or "About the same as last month" (Daily Log Next's weightStats monthLine). */
  const monthLine = (m: number) => {
    const d = Math.round(m * 10) / 10;
    return Math.abs(d) < 0.2 ? t('track.weight.same') : t(d < 0 ? 'track.weight.less' : 'track.weight.more', { kg: one(Math.abs(d)) });
  };
  const dayShort = (k: string) => keyToDate(k).toLocaleDateString(lang, { weekday: 'short' });

  const tiles = [
    { value: String(gentle.n), label: t('insights.streak') },
    { value: String(Math.max(stats.best, gentle.n)), label: t('insights.bestStreak') },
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
      <View testID="ins-stats">
        <StatGrid
          noLastLine
          tiles={tiles.map((tile, i) => {
            const frozen = i === 0 ? gentle.frozen.length : 0;
            return { ...tile, a11y: `${tile.value} ${tile.label}` + (frozen ? `, ${t('insights.frozen', { count: frozen })}` : '') };
          })}
          extra={(i) => (i === 0 && gentle.frozen.length ? <View style={styles.frozen}><Icons.Snowflake size={16} color={colors.water} /></View> : null)}
        />
      </View>

      <KitText role="bodyBold" header style={styles.sec}>{t('insights.bars')}</KitText>
      <View>
        <View style={[styles.chart, { height: BAR_H }]}>
          {bars.bars.map((b) => (
            <Tappable key={b.k} label={t('insights.barLabel', { day: dateYear(lang, b.k), ml: b.ml })} onPress={() => open(b.k)} style={styles.barCol} testID={`ins-bar-${b.k}`}>
              <View style={[styles.waterBar, { height: Math.max(4, b.h), backgroundColor: b.met ? colors.water : colors.waterSoft, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm }]} />
            </Tappable>
          ))}
          <View pointerEvents="none" style={[styles.goal, { bottom: Math.max(0, bars.goalBottom - 24) }]}>
            <Svg width="100%" height={2}>
              <Line x1="0" y1="1" x2="100%" y2="1" stroke={colors.text3} strokeWidth={1} strokeDasharray="3 3" />
            </Svg>
          </View>
        </View>
        <View style={[styles.labels, styles.dayRow, { borderBottomColor: colors.line }]}>
          {bars.bars.map((b) => <KitText key={b.k} size="caption" role={b.today ? 'display' : 'body'} tone={b.today ? 'text' : 'text2'} align="center" style={styles.labelCol}>{dayShort(b.k)}</KitText>)}
        </View>
      </View>
      <KitText size="label" tone="text2" style={styles.note}>{t('insights.barsNote', { goal })}</KitText>

      <KitText role="bodyBold" header style={styles.sec}>{t('insights.heat')}</KitText>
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
            <View style={[styles.swatch, { backgroundColor: lvlColor[l], borderRadius: radius.sm }]} />
            <KitText size="caption" tone="text2">{t(`insights.lvl${l}`)}</KitText>
          </View>
        ))}
      </View>

      <KitText role="bodyBold" header style={styles.sec}>{t('insights.trends')}</KitText>
      <SegmentedControl label={t('insights.trend')} options={tabs} value={tab} onChange={setTab} testID="ins-trend" />
      {tab === 'weight' ? (
        <>
          {weight.pts.length ? (
            <View style={styles.gap8} testID="ins-weight">
              <View style={styles.sleepHead}>
                <KitText size="heading" role="display" tabular>{t('track.weight.kg', { kg: String(weight.pts[weight.pts.length - 1].v) })}</KitText>
                <KitText size="label" tone="text2">{weight.pts.length > 1 ? t('track.weight.since', { kg: signed(weight.pts[weight.pts.length - 1].v - weight.pts[0].v), day: dateYear(lang, weight.pts[0].k) }) : t('track.weight.first')}</KitText>
              </View>
              <Svg width="100%" height={110} viewBox="0 0 300 110" preserveAspectRatio="none">
                <Line x1="0" x2="300" y1="96" y2="96" stroke={colors.line} strokeWidth={1} />
                <Path d={weight.area} fill={colors.accent} fillOpacity={0.12} />
                <Path d={weight.line} stroke={colors.accent} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                {weight.dots.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={3.5} fill={colors.accent} stroke={colors.surface} strokeWidth={2} />)}
              </Svg>
              <KitText size="label" tone="text2">{t('track.weight.note')}</KitText>
            </View>
          ) : (
            <KitText tone="text2">{t('track.weight.empty')}</KitText>
          )}
          {!isNaN(wStats.week) ? <KitText size="label" tone="text2">{t('insights.weightWeek', { kg: one(wStats.week) })}</KitText> : null}
          {!isNaN(wStats.month) ? <KitText size="label" tone="text2">{t('insights.weightMonth', { line: monthLine(wStats.month) })}</KitText> : null}
          {logWeight ? (
            <WeightForm userId={userId} data={data} busy={busy} onSave={(op) => void saveWeight(op)} />
          ) : (
            <Button variant="outline" icon={Icons.Scales} label={t('track.weight.log')} onPress={() => setLogWeight(true)} testID="ins-log-weight" />
          )}
        </>
      ) : null}

      {tab === 'sleep' ? (
        <>
          {sleep.view ? (
            <View style={styles.gap8} testID="ins-sleep">
              <View style={styles.sleepHead}>
                <KitText size="heading" role="display" tabular>{sleep.view.top.replace(/^(\d+)h (\d+)m$/, (_, h: string, m: string) => t('insights.hm', { h, m: String(Number(m)) }))}</KitText>
                <KitText size="label" tone="text2">{t('insights.sleepAvg')}</KitText>
              </View>
              <Bars bars={sleep.view.bars} days={sleep.view.days} />
              <KitText size="label" tone="text2">{t('insights.sleepNote')}</KitText>
            </View>
          ) : (
            <KitText tone="text2">{t('insights.sleepEmpty')}</KitText>
          )}
          {caf.cups ? <KitText size="label" tone="text2">{t('track.caf.yesterday', { count: caf.cups, time: clock(caf.last || '00:00') })}</KitText> : null}
          <KitText role="bodyBold" header style={styles.sec}>{t('insights.betterNights')}</KitText>
          <View style={styles.gap8} testID="ins-sleep-facts">
            {facts.left ? (
              <KitText size="label" tone="text2">{t('track.sleep.wait', { count: facts.left })}</KitText>
            ) : facts.facts.length ? (
              facts.facts.map((f) => (
                <View key={f.kind} style={styles.li}>
                  <KitText size="label">{'\u2022'}</KitText>
                  <KitText size="label" style={styles.grow}>
                    {t(`track.sleep.${f.kind}.${f.more ? 'more' : 'less'}`, { time: f.min >= 60 ? t('insights.hm', { h: Math.floor(f.min / 60), m: f.min % 60 }) : t('track.sleep.min', { m: f.min }), litres: f.litres })}
                  </KitText>
                </View>
              ))
            ) : (
              <KitText tone="text2">{t('track.sleep.nothing')}</KitText>
            )}
            <KitText size="caption" tone="text2" style={styles.smallNote}>{t('track.sleep.note')}</KitText>
          </View>
        </>
      ) : null}

      {tab === 'stool' && stool.view ? (
        <View style={styles.gap8} testID="ins-stool">
          <View style={styles.sleepHead}>
            <KitText size="heading" role="display" tabular>{t('insights.perDay', { n: parseFloat(stool.view.top) })}</KitText>
            <KitText size="label" tone="text2">{t('insights.stoolAvg')}</KitText>
          </View>
          <Bars bars={stool.view.bars} days={stool.view.days} />
          <KitText size="label" tone="text2">{t('insights.stoolNote')}</KitText>
        </View>
      ) : null}

      <KitText role="bodyBold" header style={styles.sec}>{t('insights.week')}</KitText>
      <KitText tone="text2">{week.logged.length ? t('insights.weekNote', { logged: week.logged.length, met: week.met, avg: week.avg }) : t('insights.weekNone')}</KitText>
      <Button full icon={Icons.CopyIcon} label={t('insights.copy')} onPress={() => void copy()} testID="insights-copy" />
      <KitText size="label" tone="text2">{t('insights.copyNote')}</KitText>
    </BottomSheet>
  );
}

/** A trend's bars (sleep or stool, last 14 days): dark bars are the good ones. */
function Bars({ bars, days }: { bars: { h: number; good: boolean }[]; days: string[] }) {
  const { colors, radius } = useTheme();
  return (
    <>
      <View style={[styles.chart, styles.trendChart]}>
        {bars.map((b, i) => (
          <View key={i} style={styles.sleepCol}>
            <View style={[styles.bar, { height: `${b.h}%`, minHeight: 2, backgroundColor: b.good ? colors.accent : colors.accentSoft, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }]} />
          </View>
        ))}
      </View>
      <View style={[styles.labels, styles.trendDays]}>
        {days.map((d, i) => <KitText key={i} size="badge" tone="text2" align="center" style={styles.labelCol}>{d}</KitText>)}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  frozen: { marginTop: 4 },
  // Daily Log Next's .ix-sec: 20 above, 8 under (the sheet's gap is 16).
  sec: { marginTop: 4, marginBottom: -8 },
  note: { marginTop: -8 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  barCol: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', minHeight: 44 },
  // .ix-bar: as wide as the day, at most 32, round on top.
  waterBar: { width: '100%', maxWidth: 32, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  bar: { width: '100%' },
  dayRow: { paddingBottom: 8, borderBottomWidth: size.line },
  goal: { position: 'absolute', left: 0, right: 0, height: 2 },
  labels: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  labelCol: { flex: 1 },
  // Stretches to the chart's height so a bar's % height has something to measure against.
  sleepCol: { flex: 1, alignSelf: 'stretch', justifyContent: 'flex-end' },
  trendChart: { height: 110, gap: 4 },
  trendDays: { gap: 4 },
  heat: { gap: 8 },
  row8: { flexDirection: 'row', gap: 8 },
  cellWrap: { flex: 1, aspectRatio: 1 },
  cell: { flex: 1, borderWidth: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  gap8: { gap: 8 },
  li: { flexDirection: 'row', gap: 8, paddingLeft: 8 },
  grow: { flex: 1 },
  smallNote: { marginTop: 4 },
  sleepHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
});
