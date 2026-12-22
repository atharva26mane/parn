// History, calendar first as in Daily Log Next PR 32: the month calendar with today picked, then the picked day's
// lines in time order (tap or swipe right to edit, swipe left to delete with Undo) and "View all days". Tap the picked
// day again to hide it. Search and Best and worst day open from the small header buttons as sheets. "Open day" shows
// the whole past day (water, copy); entries can be changed for 30 days, older days say "View day".
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb } from '../db';
import { BottomSheet, Button, Icons, IconButton, PageHeader, useTabBarSpace } from '../components/kit';
import { EditLogSheet } from '../components/EditLogSheet';
import { EditEntrySheet } from '../history/EditEntrySheet';
import type { WaterLog } from '../db/types';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { emitDayChanged, onDayChanged } from '../lib/dayEvents';
import { onWaterChanged } from '../lib/waterEvents';
import { shiftKey } from '../logic/dates';
import { bestWorst, computeBadges, rangeKeys, type RangeKind } from '../logic/history';
import { loggedRows, type LoggedRow } from '../home/LoggedCard';
import { HISTORY_SPAN_DAYS, dayStats, entryCount, firstLogKey, loadHistory, waterMl, type HistoryRange } from '../history/historyData';
import { addMonths, monthOf, type Month } from '../history/calendar';
import { AllDaysCard, BestWorstCard, CalendarCard, SearchCard, WeeklyCard, type CalendarDay } from '../history/HistoryCards';
import { WeekSheet } from '../history/WeekSheet';
import { DayLines, useDayExtras } from '../history/DayLines';
import { keep } from '../history/keep';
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
  const tabSpace = useTabBarSpace();
  const today = useTodayKey();
  const from = shiftKey(today, -HISTORY_SPAN_DAYS);
  const [range, setRange] = useState<HistoryRange>({ from, to: today, days: {} });
  const [ready, setReady] = useState(false);
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [selected, setSelected] = useState<string | null>(today);
  const [month, setMonth] = useState<Month>(() => monthOf(today));
  const [bw, setBwState] = useState<RangeKind>(keep.bw);
  const setBw = (r: RangeKind) => { keep.bw = r; setBwState(r); };
  const [weekOpen, setWeekOpen] = useState(false);
  const [past, setPast] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'search' | 'bw' | 'all' | null>(null);
  const [waterEdit, setWaterEdit] = useState<WaterLog | null>(null);
  const [edit, setEdit] = useState<{ row: LoggedRow | null; open: boolean; n: number }>({ row: null, open: false, n: 0 });
  const scroll = useRef<ScrollViewInstance>(null);
  const calendarY = useRef(0);

  const load = useCallback(async () => {
    const db = await getDb();
    const [r, g] = await Promise.all([loadHistory(db, userId, from, today), getDailyGoal(db, userId)]);
    setRange(r);
    setGoal(g);
    setReady(true);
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

  /** A day picked in a sheet: the sheet closes and the day opens. */
  const openFromSheet = (key: string) => { setSheet(null); setSelected(key); setMonth(monthOf(key)); setPast(key); };
  // The picked day in time order, oldest first.
  const dayRows = useMemo(() => (selected ? [...(rowsByDay[selected] ?? [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()) : []), [rowsByDay, selected]);
  const extras = useDayExtras(userId, selected, today);
  /** Daily Log Next's toggleSelected: the picked day again clears the pick and hides its card. */
  const pick = (key: string) => setSelected((s) => (s === key ? null : key));

  const goToday = () => {
    setPast(null);
    setSelected(today);
    setMonth(monthOf(today));
    onGoToday?.();
  };

  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.container, { backgroundColor: theme.colors.bg, paddingTop: insets.top, paddingBottom: tabSpace + 24 }]} keyboardShouldPersistTaps="handled">
      {/* Daily Log Next's .hist-in > .ds-header has 4 px under it (the kit header has 12), then the page's 12 px gap. */}
      <View style={styles.header}>
      <PageHeader
        title={t('history.title')}
        right={
          <View style={styles.actions}>
            <IconButton icon={Icons.MagnifyingGlass} label={t('history.search.title')} onPress={() => setSheet('search')} testID="history-open-search" />
            <IconButton icon={Icons.Star} label={t('history.bestWorst.title')} onPress={() => setSheet('bw')} testID="history-open-bw" />
            <Button small variant="ghost" label={t('history.today')} onPress={goToday} testID="history-today" />
          </View>
        }
      />
      </View>
      <View onLayout={(e) => { calendarY.current = e.nativeEvent.layout.y; }} style={styles.group}>
        <CalendarCard
          month={month}
          canPrev={canPrev}
          onMonth={(step) => setMonth((m) => addMonths(m, step))}
          info={info}
          goal={goal}
          today={today}
          selected={selected}
          onSelect={pick}
        />
        {selected ? (
          <DayLines
            userId={userId}
            day={selected}
            today={today}
            rows={dayRows}
            ml={waterMl(range.days[selected])}
            ready={ready}
            extras={extras}
            onEditWater={setWaterEdit}
            onEditRow={(row) => setEdit((e) => ({ row, open: true, n: e.n + 1 }))}
            onOpen={() => setPast(selected)}
          />
        ) : null}
      </View>
      <Button full variant="secondary" icon={Icons.ListChecks} label={t('history.allDays.view')} onPress={() => setSheet('all')} testID="history-open-all" />
      <WeeklyCard onOpen={() => setWeekOpen(true)} />

      <BottomSheet visible={sheet === 'search'} onClose={() => setSheet(null)} title={t('history.search.title')} testID="history-search-sheet">
        {sheet === 'search' ? <SearchCard rowsByDay={rowsByDay} today={today} onOpenDay={openFromSheet} /> : null}
      </BottomSheet>
      <BottomSheet visible={sheet === 'bw'} onClose={() => setSheet(null)} title={t('history.bestWorst.title')} testID="history-bw-sheet">
        {sheet === 'bw' ? <BestWorstCard result={bwResult} range={bw} onRange={setBw} onOpenDay={openFromSheet} /> : null}
      </BottomSheet>
      <BottomSheet visible={sheet === 'all'} onClose={() => setSheet(null)} title={t('history.allDays.title')} testID="history-all-sheet">
        {sheet === 'all' ? <AllDaysCard days={allDays} goal={goal} today={today} onOpenDay={openFromSheet} /> : null}
      </BottomSheet>
      <EditLogSheet log={waterEdit} userId={userId} onClose={() => setWaterEdit(null)} onChanged={() => emitDayChanged()} />
      <EditEntrySheet key={edit.n} userId={userId} row={edit.row} day={selected ?? today} visible={edit.open} onClose={() => setEdit((e) => ({ ...e, open: false }))} />
      <WeekSheet visible={weekOpen} onClose={() => setWeekOpen(false)} stats={stats} goal={goal} today={today} firstLog={firstLogKey(range)} badges={badges} />
      <PastDaySheet userId={userId} dayKey={past} today={today} onClose={() => setPast(null)} onToday={goToday} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Daily Log Next's #history-screen: the page's own padding (the header brings 16 above the title), 12 between cards and
  // room under the last card for the floating tab bar.
  container: { flexGrow: 1, paddingHorizontal: 16, gap: 12 },
  header: { marginBottom: -8 },
  group: { gap: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
