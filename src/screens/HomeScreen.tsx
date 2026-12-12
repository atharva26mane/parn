import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canEdit, dayTotal, getDailyGoal, getDb, getWaterUnits, listLogsForDay, type WaterLog } from '../db';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { SyncDot } from '../components/SyncDot';
import { WaterCard } from '../components/WaterCard';
import { NextSipCard } from '../components/NextSipCard';
import { LogRow } from '../components/LogRow';
import { EditLogSheet } from '../components/EditLogSheet';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, type WaterUnits } from '../lib/water';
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
};

const EMPTY_PLAN: Plan = {
  state: 'beforeWake',
  dayKey: '',
  consumedMl: 0,
  goalMl: DEFAULT_GOAL_ML,
  wakeAt: null,
  cutoffAt: null,
  slots: [],
  nextSip: null,
  baseGoalMl: DEFAULT_GOAL_ML,
  goalPct: 0,
  signalMl: 0,
  signalKinds: [],
  signalLimited: false,
  slowUntil: null,
};

export function HomeScreen({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [status, setStatus] = useState<SyncStatus>({ pending: 0, lastSyncAt: null });
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [plan, setPlan] = useState<Plan>(EMPTY_PLAN);
  const [reason, setReason] = useState<ReasonCode>('onSchedule');
  // Recomputes the plan as time passes (no database read).
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    const [sum, g, u, rows, st, bundle] = await Promise.all([
      dayTotal(db, userId, todayKey),
      getDailyGoal(db, userId),
      getWaterUnits(db, userId),
      listLogsForDay(db, userId, todayKey),
      getSyncStatus(db, userId),
      loadPlan(db, userId, current, todayKey),
    ]);
    setTotal(sum);
    setGoal(g);
    setUnits(u);
    setLogs([...rows].reverse());
    setStatus(st);
    setPlan(bundle.plan);
    setReason(bundle.reason);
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

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background, paddingTop: insets.top + 24 }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('heading'), flex: 1 }}>
          {t('home.hello', { name })}
        </Text>
        <SyncDot status={status} />
      </View>
      {restoreFailed ? <Text style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('home.restoreFailed')}</Text> : null}
      {recoveryWaiting ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('recovery.waiting')}</Text> : null}
      {recoveryNotice ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('recovery.notice')}</Text> : null}

      <WaterCard total={total} goal={goal} glassMl={units.glass} />

      <NextSipCard plan={shownPlan} reason={reason} onLog={(ml) => void onLog(ml)} />

      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
        {t('water.todayLogs')}
      </Text>
      {logs.length === 0 ? (
        <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('water.noLogsToday')}</Text>
      ) : (
        <View style={styles.list}>
          {logs.map((log) => (
            <LogRow key={log.id} log={log} editable={canEdit(log)} onPress={setEditing} />
          ))}
        </View>
      )}

      <EditLogSheet log={editing} userId={userId} onClose={() => setEditing(null)} onChanged={() => void load()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  list: { gap: 8 },
});
