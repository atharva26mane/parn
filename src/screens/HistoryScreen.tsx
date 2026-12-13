// History: this week's summary, the month calendar with the chosen day's logs (changeable for 30 days),
// search, best and worst day, streak and badges, and the last 30 days.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb, getSetting, setSetting, type WaterLog } from '../db';
import { EditLogSheet } from '../components/EditLogSheet';
import { PageHeader } from '../components/kit';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { haptic } from '../lib/haptics';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../logic/dates';
import { bestWorst, canEdit, computeBadges, rangeKeys, waterStreak, weekKeys, weeklySummary, type RangeKind } from '../logic/history';
import { LoggedCard, loggedRows, type LoggedRow } from '../home/LoggedCard';
import { HISTORY_SPAN_DAYS, dayStats, emptyBundle, entryCount, firstLogKey, keysBetween, loadHistory, waterMl, waterTotals, type HistoryRange } from '../history/historyData';
import { addMonths, monthOf, type Month } from '../history/calendar';
import { AllDaysCard, BestWorstCard, CalendarCard, SearchCard, StreakCard, WeekCard, dayName, weekText, type CalendarDay } from '../history/HistoryCards';
import { EditEntrySheet } from '../history/EditEntrySheet';

const hiddenKey = (userId: string) => `historyWeekHidden:${userId}`;

export function HistoryScreen({ userId, openDaySignal }: { userId: string; /** From the Water tab's week of shells: open this day. */ openDaySignal?: { key: string; n: number } | null }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const from = shiftKey(today, -HISTORY_SPAN_DAYS);
  const [range, setRange] = useState<HistoryRange>({ from, to: today, days: {} });
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [hiddenWeek, setHiddenWeek] = useState<string | null>(null);
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState<Month>(() => monthOf(today));
  const [bw, setBw] = useState<RangeKind>('week');
  const [waterEdit, setWaterEdit] = useState<WaterLog | null>(null);
  const [edit, setEdit] = useState<{ row: LoggedRow | null; open: boolean; n: number }>({ row: null, open: false, n: 0 });
  const scroll = useRef<ScrollViewInstance>(null);
  const calendarY = useRef(0);

  const load = useCallback(async () => {
    const db = await getDb();
    const [r, g, h] = await Promise.all([loadHistory(db, userId, from, today), getDailyGoal(db, userId), getSetting(db, hiddenKey(userId))]);
    setRange(r);
    setGoal(g);
    setHiddenWeek(h);
  }, [from, today, userId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => onWaterChanged(() => void load()), [load]);
  useEffect(() => onDayChanged(() => void load()), [load]);

  const rowsByDay = useMemo(() => {
    const out: Record<string, LoggedRow[]> = {};
    for (const [k, b] of Object.entries(range.days)) out[k] = loggedRows(t, b);
    return out;
  }, [range, t]);

  const stats = useMemo(() => dayStats(range), [range]);
  const badges = useMemo(() => computeBadges(stats, goal), [stats, goal]);
  const streak = useMemo(() => waterStreak(waterTotals(range), goal, range.from, today), [range, goal, today]);
  const week = useMemo(() => weeklySummary(stats, goal, today, firstLogKey(range), badges), [stats, goal, today, range, badges]);
  const bwResult = useMemo(() => {
    const keys = new Set(rangeKeys(bw, today));
    return bestWorst(stats.filter((d) => keys.has(d.key)), goal, today);
  }, [bw, stats, goal, today]);
  const last30 = useMemo(() => keysBetween(shiftKey(today, -29), today).reverse().map((key) => ({ key, ml: waterMl(range.days[key]), entries: entryCount(range.days[key]) })), [range, today]);

  const info = useCallback((key: string): CalendarDay | undefined => {
    const rows = rowsByDay[key];
    if (!rows) return undefined;
    return { ml: waterMl(range.days[key]), entries: entryCount(range.days[key]), cats: [...new Set(rows.map((r) => r.cat))] };
  }, [range, rowsByDay]);

  const firstMonth = monthOf(from);
  const canPrev = month.year * 12 + month.month0 > firstMonth.year * 12 + firstMonth.month0;

  const openDay = (key: string) => {
    setSelected(key);
    setMonth(monthOf(key));
    scroll.current?.scrollTo({ y: Math.max(0, calendarY.current - 16), animated: true });
  };

  // A shell tapped on the Water tab: show that day, once per tap.
  const lastSignal = useRef(0);
  useEffect(() => {
    if (!openDaySignal || openDaySignal.n === lastSignal.current) return;
    lastSignal.current = openDaySignal.n;
    setSelected(openDaySignal.key);
    setMonth(monthOf(openDaySignal.key));
    const id = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, calendarY.current - 16), animated: true }), 300);
    return () => clearTimeout(id);
  }, [openDaySignal]);

  const share = async () => {
    try {
      await Share.share({ message: weekText(t, i18n.language, week, goal) });
    } catch {
      // Closing the share sheet is not an error worth showing.
    }
  };

  const hide = async () => {
    const db = await getDb();
    await setSetting(db, hiddenKey(userId), week.keys[0]);
    haptic.success();
    setHiddenWeek(week.keys[0]);
  };

  const day = range.days[selected] ?? emptyBundle();
  const editable = canEdit(selected, today);
  const dayRows = rowsByDay[selected] ?? [];
  const summary = t('history.day.summary', { ml: waterMl(day), count: entryCount(day) });

  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.container, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 16 }]} keyboardShouldPersistTaps="handled">
      <PageHeader title={t('history.title')} subtitle={t('history.subtitle')} />
      {hiddenWeek !== weekKeys(today)[0] && week.loggedDays > 0 ? (
        <WeekCard week={week} goal={goal} today={today} onShare={() => void share()} onHide={() => void hide()} onOpenDay={openDay} />
      ) : null}
      <View onLayout={(e) => { calendarY.current = e.nativeEvent.layout.y; }} style={styles.group}>
        <CalendarCard
          month={month}
          canPrev={canPrev}
          onMonth={(step) => setMonth((m) => addMonths(m, step))}
          info={info}
          goal={goal}
          today={today}
          selected={selected}
          onSelect={setSelected}
        />
        <LoggedCard
          userId={userId}
          rows={dayRows}
          title={dayName(t, i18n.language, selected, today)}
          subtitle={summary + (editable ? '' : ` · ${t('history.day.readOnly')}`)}
          emptyText={t('history.day.empty')}
          readOnly={!editable}
          onEditWater={setWaterEdit}
          onEditRow={(row) => setEdit((e) => ({ row, open: true, n: e.n + 1 }))}
          testID="history-day"
        />
      </View>
      <SearchCard rowsByDay={rowsByDay} today={today} onOpenDay={openDay} />
      <BestWorstCard result={bwResult} range={bw} onRange={setBw} today={today} onOpenDay={openDay} />
      <StreakCard streak={streak} badges={badges} />
      <AllDaysCard days={last30} goal={goal} today={today} onOpenDay={openDay} />

      <EditLogSheet log={waterEdit} userId={userId} onClose={() => setWaterEdit(null)} onChanged={() => emitDayChanged()} />
      <EditEntrySheet key={edit.n} userId={userId} row={edit.row} day={selected} visible={edit.open} onClose={() => setEdit((e) => ({ ...e, open: false }))} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 120, gap: 16 },
  group: { gap: 16 },
});
