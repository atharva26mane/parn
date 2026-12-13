// Home, matched to Daily Log Next (src/features/today/HomeNext.tsx): the hero with the proverb, greeting and bell,
// the week, Next up, the check-in of the moment and Today's to-dos. Today's logs are one tap away in History.
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteEntry, getDb, restoreEntry, setTodoDone } from '../db';
import { SyncDot } from '../components/SyncDot';
import { DayDetailSheet } from '../components/DayDetailSheet';
import { Alert, Card, Icons, KitText, RowCard, WeekStrip, useToast } from '../components/kit';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { useTodayKey } from '../lib/useTodayKey';
import { emitDayChanged } from '../lib/dayEvents';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { weekStrip } from '../logic/weekStrip';
import { slotNow } from '../logic/checkinSlots';
import { planAt } from '../plan';
import { homeBottleStep, homeModel } from '../home/model';
import { useHomeData } from '../home/useHomeData';
import { NextUpCard } from '../home/NextUp';
import { TodayTodosCard } from '../home/TodayTodosCard';
import { TodosSheet } from '../home/TodosSheet';
import { todayTodos } from '../home/todayTodos';
import { Hero, UpdatesSheet } from '../home/Hero';
import { bellCount, dueSoon, seenNow } from '../home/updates';
import { CheckInCard, type AddTarget } from '../home/CheckInCard';
import { sleepCardShows, summaryText } from '../welcome/rules';

export type { AddTarget };

type Props = {
  name?: string;
  userId: string;
  restoreFailed: boolean;
  recoveryWaiting?: boolean;
  recoveryNotice?: boolean;
  onLogged?: (result: LoggedResult) => void;
  /** Opens the + sheet, on a panel when given (for example Food for lunch). */
  onAdd?: (target?: AddTarget | { panel: 'water' }) => void;
  /** Opens the morning welcome at the sleep step (the "Log last night's sleep" card). */
  onLogSleep?: () => void;
  /** Opens the Water tab: the tank, the day's plan, the bottle and body signals. */
  onOpenWater?: () => void;
  /** Opens where reminders are set (Next up's Reminders button). */
  onOpenReminders?: () => void;
  /** Goes up by one each time the + sheet's To-do tile asks Home to open the to-do sheet. */
  todosSignal?: number;
  /** Goes up by one each time the Water tab's bell asks Home to open Updates. */
  updatesSignal?: number;
};

export function HomeScreen({ userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged, onAdd, onLogSleep, onOpenWater, onOpenReminders, todosSignal = 0, updatesSignal = 0 }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const today = useTodayKey();
  const { data, now } = useHomeData(userId, today, 0);
  const [day, setDay] = useState<string | null>(null);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  // Reminders counted when Updates was last opened today; the bell clears on open.
  const [seen, setSeen] = useState<{ day: string; ids: string[] }>({ day: '', ids: [] });
  const [todos, setTodos] = useState<{ open: boolean; editId: string | null }>({ open: false, editId: null });
  const [lastSignal, setLastSignal] = useState(todosSignal);
  if (todosSignal !== lastSignal) {
    setLastSignal(todosSignal);
    if (todosSignal) setTodos({ open: true, editId: null });
  }
  const [lastUpdates, setLastUpdates] = useState(updatesSignal);
  if (updatesSignal !== lastUpdates) {
    setLastUpdates(updatesSignal);
    if (updatesSignal) setUpdatesOpen(true);
  }

  // The plan is built at the last load; planAt only moves the time forward.
  const plan = data.plan && data.plan.dayKey === today ? planAt(data.plan, now) : data.plan;
  const bottle = useMemo(() => homeBottleStep(data.bottle.open, data.bottle.loggedMl, now), [data.bottle, now]);
  const glass = useMemo(() => ({ total: data.total, goal: data.goal, wake: data.routine.wake, bed: data.routine.bed, glass: data.units.glass }), [data.total, data.goal, data.routine, data.units.glass]);
  const model = useMemo(() => homeModel({ now, today, plan, todos: data.todos, reminders: data.reminders, bottle, glass: data.ready ? glass : undefined }), [now, today, plan, data.todos, data.reminders, bottle, glass, data.ready]);
  const week = useMemo(() => weekStrip(today, data.week, data.goal), [today, data.week, data.goal]);
  const due = useMemo(() => dueSoon(data.reminders, today, now), [data.reminders, today, now]);
  const todoView = useMemo(() => todayTodos(data.todos, today, now), [data.todos, today, now]);
  // The morning is the welcome screen now, so the wake check-in never shows here and does not hide breakfast.
  const slot = slotNow({ wake: data.routine.wake, bed: data.routine.bed }, now, { ...data.slots, done: { ...data.slots.done, wake: true } });
  // A meal check-in is not needed once that meal is logged.
  const showSlot = slot && slot !== 'wake' && !(slot !== 'sleep' && data.food.some((f) => f.meal === slot));
  const morning = summaryText(data.sleep, t);
  const sleepCard = data.ready && sleepCardShows(now, data.welcomeOpen);

  const log = useCallback(async (ml: number) => {
    const result = await logWater(userId, ml);
    onLogged?.(result);
  }, [onLogged, userId]);

  const tick = useCallback(async (id: string, on: boolean) => {
    const db = await getDb();
    const row = data.todos.find((x) => x.id === id);
    await setTodoDone(db, userId, id, on);
    emitDayChanged();
    if (on) toast({ message: t('home.todoDone', { title: row?.title ?? '' }), kind: 'success', actionLabel: t('home.undo'), onAction: () => void setTodoDone(db, userId, id, false).then(emitDayChanged) });
  }, [data.todos, toast, t, userId]);

  const remove = useCallback(async (id: string) => {
    const db = await getDb();
    await deleteEntry(db, userId, 'todos', id);
    emitDayChanged();
    toast({ message: t('home.todoDeleted'), kind: 'warning', actionLabel: t('home.undo'), onAction: () => void restoreEntry(db, userId, 'todos', id).then(emitDayChanged) });
  }, [toast, t, userId]);

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 12 }]}>
      <Hero now={now} count={bellCount(due, seen.day === today ? seen.ids : [])} onBell={() => { setSeen({ day: today, ids: seenNow(due) }); setUpdatesOpen(true); }} right={<SyncDot status={data.status} now={now.getTime()} />} />
      {restoreFailed ? <Alert tone="warn" title={t('home.restoreFailed')} /> : null}
      {recoveryWaiting ? <Alert tone="warn" title={t('recovery.waiting')} /> : null}
      {recoveryNotice ? <Alert tone="accent" title={t('recovery.notice')} /> : null}

      <Card style={styles.week} testID="home-week">
        <WeekStrip days={week} selected={day ?? undefined} onPick={setDay} ringColor="water" />
      </Card>
      {morning ? (
        <View style={styles.morning} testID="home-morning">
          <Icons.Moon size={size.iconSm} color={theme.colors.catSleep} />
          <KitText size="label" role="bodySemi" tone="text2">{morning}</KitText>
        </View>
      ) : null}
      {sleepCard ? <RowCard testID="home-log-sleep" icon={Icons.Moon} iconColor="catSleep" title={t('welcome.cardTitle')} subtitle={t('welcome.cardSub')} onPress={() => onLogSleep?.()} /> : null}
      <NextUpCard
        model={model}
        now={now}
        onLog={(ml) => void log(ml)}
        onDone={(id) => void tick(id, true)}
        onOpenWater={() => (onOpenWater ? onOpenWater() : onAdd?.({ panel: 'water' }))}
        onOpenTodos={() => setTodos({ open: true, editId: null })}
        onOpenReminders={() => onOpenReminders?.()}
      />
      {showSlot && slot ? <CheckInCard userId={userId} today={today} slot={slot} onAdd={(target) => onAdd?.(target)} /> : null}
      <TodayTodosCard
        view={todoView}
        onTick={(id, on) => void tick(id, on)}
        onEdit={(id) => setTodos({ open: true, editId: id })}
        onDelete={(id) => void remove(id)}
        onSeeAll={() => setTodos({ open: true, editId: null })}
      />

      <UpdatesSheet visible={updatesOpen} onClose={() => setUpdatesOpen(false)} due={due} now={now} onOpenReminders={() => onOpenReminders?.()} />
      <TodosSheet visible={todos.open} editId={todos.editId} onClose={() => setTodos({ open: false, editId: null })} userId={userId} todos={data.todos} />
      <DayDetailSheet dayKey={day} userId={userId} goal={data.goal} total={day ? data.week[day] ?? 0 : 0} onClose={() => setDay(null)} onChanged={() => emitDayChanged()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 120, gap: 16 },
  week: { padding: 8 },
  morning: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
});
