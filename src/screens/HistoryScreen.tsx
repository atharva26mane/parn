// History, matched to Daily Log Next: the month calendar, the picked day with "Open day", search, best and worst
// day, the weekly summary and every day with entries. A day opens as a past day, where its entries can be
// changed for 30 days.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb } from '../db';
import { Button, PageHeader } from '../components/kit';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { onDayChanged } from '../lib/dayEvents';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../logic/dates';
import { bestWorst, canEdit, computeBadges, rangeKeys, type RangeKind } from '../logic/history';
import { loggedRows, type LoggedRow } from '../home/LoggedCard';
import { HISTORY_SPAN_DAYS, dayStats, entryCount, firstLogKey, loadHistory, waterMl, type HistoryRange } from '../history/historyData';
import { addMonths, monthOf, type Month } from '../history/calendar';
import { AllDaysCard, BestWorstCard, CalendarCard, DayPanel, SearchCard, WeeklyCard, type CalendarDay } from '../history/HistoryCards';
import { WeekSheet } from '../history/WeekSheet';
import { PastDaySheet } from '../history/PastDaySheet';

type Props = {
  userId: string;
  /** From the Water tab's week of shells: show this day. */
  openDaySignal?: { key: string; n: number } | null;
  /** "Today" goes to Home. */
  onGoToday?: () => void;
};

export function HistoryScreen({ userId, openDaySignal, onGoToday }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const from = shiftKey(today, -HISTORY_SPAN_DAYS);
  const [range, setRange] = useState<HistoryRange>({ from, to: today, days: {} });
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState<Month>(() => monthOf(today));
  const [bw, setBw] = useState<RangeKind>('week');
  const [weekOpen, setWeekOpen] = useState(false);
  const [past, setPast] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const calendarY = useRef(0);

  const load = useCallback(async () => {
    const db = await getDb();
    const [r, g] = await Promise.all([loadHistory(db, userId, from, today), getDailyGoal(db, userId)]);
    setRange(r);
    setGoal(g);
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
  const bwResult = useMemo(() => {
    const keys = new Set(rangeKeys(bw, today));
    return bestWorst(stats.filter((d) => keys.has(d.key)), goal, today);
  }, [bw, stats, goal, today]);
  const allDays = useMemo(
    () => Object.keys(rowsByDay).filter((k) => rowsByDay[k].length > 0 && k <= today).sort().reverse().map((key) => ({ key, ml: waterMl(range.days[key]), entries: rowsByDay[key].length })),
    [range, rowsByDay, today],
  );

  const info = useCallback((key: string): CalendarDay | undefined => {
    const rows = rowsByDay[key];
    if (!rows || !rows.length) return undefined;
    return { ml: waterMl(range.days[key]), entries: entryCount(range.days[key]), cats: [...new Set(rows.map((r) => r.cat))] };
  }, [range, rowsByDay]);

  const firstMonth = monthOf(from);
  const canPrev = month.year * 12 + month.month0 > firstMonth.year * 12 + firstMonth.month0;

  // A shell tapped on the Water tab: show that day in the calendar, once per tap.
  const lastSignal = useRef(0);
  useEffect(() => {
    if (!openDaySignal || openDaySignal.n === lastSignal.current) return;
    lastSignal.current = openDaySignal.n;
    setSelected(openDaySignal.key);
    setMonth(monthOf(openDaySignal.key));
    const id = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, calendarY.current - 16), animated: true }), 300);
    return () => clearTimeout(id);
  }, [openDaySignal]);

  const goToday = () => {
    setPast(null);
    setSelected(today);
    setMonth(monthOf(today));
    onGoToday?.();
  };

  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.container, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 16 }]} keyboardShouldPersistTaps="handled">
      <PageHeader title={t('history.title')} subtitle={t('history.subtitle')} right={<Button small variant="ghost" label={t('history.today')} onPress={goToday} testID="history-today" />} />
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
        <DayPanel dayKey={selected} rows={rowsByDay[selected] ?? []} ml={waterMl(range.days[selected])} viewOnly={!canEdit(selected, today)} onOpen={() => setPast(selected)} />
      </View>
      <SearchCard rowsByDay={rowsByDay} today={today} onOpenDay={setPast} />
      <BestWorstCard result={bwResult} range={bw} onRange={setBw} onOpenDay={setPast} />
      <WeeklyCard onOpen={() => setWeekOpen(true)} />
      <AllDaysCard days={allDays} goal={goal} today={today} onOpenDay={setPast} />

      <WeekSheet visible={weekOpen} onClose={() => setWeekOpen(false)} stats={stats} goal={goal} today={today} firstLog={firstLogKey(range)} badges={badges} />
      <PastDaySheet userId={userId} dayKey={past} today={today} onClose={() => setPast(null)} onToday={goToday} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 120, gap: 16 },
  group: { gap: 16 },
});
