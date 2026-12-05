import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { daySummaryText } from '../lib/daySummary';
import { Button } from '../components/ui/Button';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayTotal, getCheckIn, getDailyGoal, getDb, getSetting, listActivityForDay, listFoodForDay, listTodosForDay, setSetting, listLogsForDay, listTodosForToday, type WaterLog, setTodoDone, type TodoRow as DbTodo } from '../db';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { SyncDot } from '../components/SyncDot';
import { AddWaterSheet } from '../components/AddWaterSheet';
import { HomeHero } from '../components/HomeHero';
import { GoalCelebration } from '../components/GoalCelebration';
import { InboxScreen } from './InboxScreen';
import { Icon } from '../icons';
import { WaterTimelineScreen } from './WaterTimelineScreen';
import { TodayList } from '../components/TodayList';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { loadPlan } from '../lib/planData';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { reportSyncError } from '../lib/syncReport';
import { planAt, type Plan, type ReasonCode } from '../plan';

type Props = {
  name: string;
  userId: string;
  restoreFailed: boolean;
  recoveryWaiting?: boolean;
  recoveryNotice?: boolean;
  onLogged?: (result: LoggedResult) => void;
  onSeeAllTodos?: () => void;
};

const EMPTY_PLAN: Plan = { state: 'beforeWake', dayKey: '', consumedMl: 0, goalMl: DEFAULT_GOAL_ML, wakeAt: null, cutoffAt: null, slots: [], nextSip: null };

export function HomeScreen({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged, onSeeAllTodos }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [status, setStatus] = useState<SyncStatus>({ pending: 0, lastSyncAt: null });
  const [addOpen, setAddOpen] = useState(false);
  const [todos, setTodos] = useState<DbTodo[]>([]);
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [reason, setReason] = useState<ReasonCode>('onSchedule');
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [shareOn, setShareOn] = useState(false);
  const [plan, setPlan] = useState<Plan>(EMPTY_PLAN);
  // Recomputes the plan as time passes (no database read).
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    const [sum, g, st, bundle, openTodos, rows] = await Promise.all([
      dayTotal(db, userId, todayKey),
      getDailyGoal(db, userId),
      getSyncStatus(db, userId),
      loadPlan(db, userId, current, todayKey),
      listTodosForToday(db, userId, todayKey),
      listLogsForDay(db, userId, todayKey),
    ]);
    setShareOn((await getSetting(db, `shareToday:${userId}`)) === 'yes');
    setTodos(openTodos);
    setLogs(rows);
    setReason(bundle.reason);
    setTotal(sum);
    // First time today the goal is reached: celebrate once (saved, so it never repeats that day).
    const celebKey = `celebrated:${userId}:${todayKey}`;
    if (sum >= g && g > 0 && !(await getSetting(db, celebKey))) {
      await setSetting(db, celebKey, '1');
      setCelebrate(true);
    }
    setGoal(g);
    setStatus(st);
    setPlan(bundle.plan);
    setNow(current);
  }, [userId, todayKey]);

  const sync = useCallback(async () => {
    const db = await getDb();
    const result = await syncNow(db, supabaseRemote, userId);
    if (!result.ok) reportSyncError(result.error);
    await load();
  }, [load, userId]);

  // Refresh when the day changes or Home comes back into view. Any water change also triggers a sync.
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => onWaterChanged(() => void sync()), [sync]);
  useEffect(() => { void Promise.resolve().then(sync); }, [sync]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const onLog = useCallback(async (ml: number) => {
    const result = await logWater(userId, ml);
    onLogged?.(result);
  }, [onLogged, userId]);

  // The plan is built from the last load; planAt only moves the time forward.
  const shownPlan = plan.dayKey === todayKey ? planAt(plan, now) : plan;

  async function shareToday() {
    const db = await getDb();
    const [food, activity, dayTodos, checkIn] = await Promise.all([listFoodForDay(db, userId, todayKey), listActivityForDay(db, userId, todayKey), listTodosForDay(db, userId, todayKey), getCheckIn(db, userId, todayKey)]);
    const [y, m, d] = todayKey.split('-').map(Number);
    const dayLabel = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    const message = daySummaryText(t, { dayLabel, goalMl: goal, water: logs, food, activity, todos: dayTodos, checkIn });
    await Share.share({ message }).catch(() => undefined);
  }

  const hour = now.getHours();
  const greetKey = hour < 12 ? 'home.greetMorning' : hour < 17 ? 'home.greetAfternoon' : 'home.greetEvening';

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700', flex: 1 }}>
          {t(greetKey, { name })}
        </Text>
        <SyncDot status={status} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('inbox.open')} onPress={() => setInboxOpen(true)} style={styles.bell}><Icon name="reminder" size={24} color={theme.colors.text} /></Pressable>
      </View>
      {restoreFailed ? <Text style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('home.restoreFailed')}</Text> : null}
      {recoveryWaiting ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('recovery.waiting')}</Text> : null}
      {recoveryNotice ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('recovery.notice')}</Text> : null}

      <HomeHero plan={shownPlan} totalMl={total} goalMl={goal} now={now} onDrank={(ml) => void onLog(ml)} onAddOther={() => setAddOpen(true)} onOpenTimeline={() => setTimelineOpen(true)} />
      {shareOn ? <Button variant="secondary" label={t('share.button')} onPress={() => void shareToday()} /> : null}
      <InboxScreen visible={inboxOpen} onClose={() => setInboxOpen(false)} />
      <GoalCelebration visible={celebrate} ml={total} onClose={() => setCelebrate(false)} />
      <WaterTimelineScreen visible={timelineOpen} onClose={() => setTimelineOpen(false)} logs={logs} plan={shownPlan} reason={reason} totalMl={total} goalMl={goal} />
      <TodayList todos={todos.map((r) => ({ id: r.id, title: r.title, done: r.done === 1, carried: r.carried }))} onSeeAll={onSeeAllTodos ?? (() => undefined)} onToggle={(id, done) => void getDb().then((db) => setTodoDone(db, userId, id, done)).then(() => load())} />

      <AddWaterSheet visible={addOpen} userId={userId} onClose={() => setAddOpen(false)} onLogged={(r) => onLogged?.(r)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, gap: 24 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
