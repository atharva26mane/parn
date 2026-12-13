import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb, setTodoDone, type WaterLog } from '../db';
import { SyncDot } from '../components/SyncDot';
import { EditLogSheet } from '../components/EditLogSheet';
import { DayDetailSheet } from '../components/DayDetailSheet';
import { Alert, Chip, HeroCard, Icons, KitText, PageHeader, WeekStrip, useToast } from '../components/kit';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { emitDayChanged } from '../lib/dayEvents';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { weekStrip } from '../logic/weekStrip';
import { slotNow } from '../logic/checkinSlots';
import { planAt } from '../plan';
import { homeBottleStep, homeModel, greetingKey } from '../home/model';
import { useHomeData } from '../home/useHomeData';
import { LaterCard, LateTodos, NextUpCard } from '../home/NextUp';
import { TodosCard } from '../home/TodosCard';
import { CheckInCard, type AddTarget } from '../home/CheckInCard';
import { LoggedCard, loggedRows } from '../home/LoggedCard';

export type { AddTarget };

type Props = {
  name: string;
  userId: string;
  restoreFailed: boolean;
  recoveryWaiting?: boolean;
  recoveryNotice?: boolean;
  onLogged?: (result: LoggedResult) => void;
  /** Opens the + sheet, on a panel when given (for example Food for lunch). */
  onAdd?: (target?: AddTarget | { panel: 'water' }) => void;
  onStartMorning?: () => void;
  /** Opens the Water screen: the tank, the day's plan, the bottle and body signals. */
  onOpenWater?: () => void;
};

export function HomeScreen({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged, onAdd, onStartMorning, onOpenWater }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const today = useTodayKey();
  const lines = t('welcome.lines', { returnObjects: true }) as unknown;
  const lineCount = Array.isArray(lines) ? lines.length : 0;
  const { data, now } = useHomeData(userId, today, lineCount);
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [wholeDay, setWholeDay] = useState(false);

  // The plan is built at the last load; planAt only moves the time forward.
  const plan = data.plan && data.plan.dayKey === today ? planAt(data.plan, now) : data.plan;
  const bottle = useMemo(() => homeBottleStep(data.bottle.open, data.bottle.loggedMl, now), [data.bottle, now]);
  const model = useMemo(() => homeModel({ now, today, plan, todos: data.todos, reminders: data.reminders, all: wholeDay, bottle }), [now, today, plan, data.todos, data.reminders, wholeDay, bottle]);
  const week = useMemo(() => weekStrip(today, data.week, data.goal), [today, data.week, data.goal]);
  const slot = slotNow({ wake: data.routine.wake, bed: data.routine.bed }, now, data.slots);
  // A meal check-in is not needed once that meal is logged.
  const showSlot = slot && !(slot !== 'wake' && slot !== 'sleep' && data.food.some((f) => f.meal === slot));
  const rows = useMemo(() => loggedRows(t, data), [t, data]);

  const log = useCallback(async (ml: number) => {
    const result = await logWater(userId, ml);
    onLogged?.(result);
  }, [onLogged, userId]);

  const done = useCallback(async (id: string) => {
    const db = await getDb();
    const row = data.todos.find((x) => x.id === id);
    await setTodoDone(db, userId, id, true);
    emitDayChanged();
    toast({ message: t('home.todoDone', { title: row?.title ?? '' }), kind: 'success', actionLabel: t('home.undo'), onAction: () => void setTodoDone(db, userId, id, false).then(emitDayChanged) });
  }, [data.todos, toast, t, userId]);

  const left = Math.max(0, data.goal - data.total);
  const pct = data.goal > 0 ? Math.min(1, data.total / data.goal) : 0;
  const amounts = [...new Set([data.units.cup, data.units.glass, 500])].sort((a, b) => a - b);
  const line = Array.isArray(lines) ? String(lines[data.line] ?? '') : '';
  const dateText = now.toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 16 }]}>
      <PageHeader title={t(`home.greeting.${greetingKey(now)}`, { name })} subtitle={dateText} right={<SyncDot status={data.status} now={now.getTime()} />} />
      {line ? (
        <View style={styles.line}>
          <KitText size="caption" role="bodyBold" tone="text2">{t('home.lineLabel')}</KitText>
          <KitText size="subhead" role="bodyMedium">{line}</KitText>
        </View>
      ) : null}
      {restoreFailed ? <Alert tone="warn" title={t('home.restoreFailed')} /> : null}
      {recoveryWaiting ? <Alert tone="warn" title={t('recovery.waiting')} /> : null}
      {recoveryNotice ? <Alert tone="accent" title={t('recovery.notice')} /> : null}

      <WeekStrip days={week} selected={day ?? undefined} onPick={setDay} />
      <LateTodos model={model} now={now} onDone={(id) => void done(id)} />
      <NextUpCard model={model} now={now} onLog={(ml) => void log(ml)} onDone={(id) => void done(id)} onOpenWater={() => (onOpenWater ? onOpenWater() : onAdd?.({ panel: 'water' }))} />

      <HeroCard
        label={t('home.waterToday')}
        value={data.total.toLocaleString(i18n.language)}
        unit={t('home.ml')}
        caption={left > 0 ? t('home.toGo', { ml: left.toLocaleString(i18n.language) }) : t('home.goalMet')}
        pct={pct}
        ringColor="water"
        ringLabel={t('home.ringLabel', { pct: Math.round(pct * 100) })}
        ringText={`${Math.round(pct * 100)}%`}
      >
        {amounts.map((ml) => (
          <Chip key={ml} variant="amount" icon={Icons.Plus} label={String(ml)} onPress={() => void log(ml)} testID={`home-add-${ml}`} />
        ))}
        {onOpenWater ? <Chip icon={Icons.Drop} label={t('home.openWater')} onPress={onOpenWater} testID="home-open-water" /> : null}
      </HeroCard>

      {showSlot && slot ? <CheckInCard userId={userId} today={today} slot={slot} onStartMorning={() => onStartMorning?.()} onAdd={(target) => onAdd?.(target)} /> : null}
      <LaterCard model={model} now={now} onDone={(id) => void done(id)} onSeeDay={() => setWholeDay(true)} />
      <TodosCard userId={userId} todos={data.todos} />
      <LoggedCard userId={userId} rows={rows} onEditWater={setEditing} />

      <EditLogSheet log={editing} userId={userId} onClose={() => setEditing(null)} onChanged={() => emitDayChanged()} />
      <DayDetailSheet dayKey={day} userId={userId} goal={data.goal} total={day ? data.week[day] ?? 0 : 0} onClose={() => setDay(null)} onChanged={() => emitDayChanged()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 48, gap: 16 },
  line: { gap: 4 },
});
