import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb, getWaterUnits, listLogsForDay, type WaterLog } from '../db';
import { getSyncStatus, syncNow, type SyncStatus } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { SyncDot } from '../components/SyncDot';
import { WaterCard } from '../components/WaterCard';
import { NextSipCard } from '../components/NextSipCard';
import { EditLogSheet } from '../components/EditLogSheet';
import { EditEntrySheet, type Entry } from '../components/EditEntrySheet';
import { GlassCard } from '../components/GlassCard';
import { SceneBackground } from '../components/SceneBackground';
import { HomeTodos, ListCard, ProverbCard, StreakLine, WaterQuickAdd, WaterTimeline, WeekStrip } from '../components/HomeSections';
import { confirmDelete } from '../components/confirmDelete';
import { useTheme } from '../theme';
import { timeOfDay } from '../theme/scene';
import { useTodayKey } from '../lib/useTodayKey';
import { onDataChanged } from '../lib/dataEvents';
import { DEFAULT_GOAL_ML, DEFAULT_UNITS, type WaterUnits } from '../lib/water';
import { loadPlan } from '../lib/planData';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { deleteEntry, tickTodo } from '../lib/dailyActions';
import { loadHomeData, type HomeData } from '../lib/homeData';
import { getCopyTodayEnabled } from '../lib/prefs';
import { buildTodaySummary } from '../lib/copyToday';
import { PROVERB_COUNT, proverbIndex } from '../lib/proverbs';
import { offerUndo } from '../lib/undoBus';
import { reportSyncError } from '../lib/syncReport';
import { planAt, type Plan, type ReasonCode } from '../plan';
import type { Todo } from '../db/types';

export type QuickStep = 'food' | 'supplement' | 'note' | 'todo';

type Props = {
  name: string;
  userId: string;
  restoreFailed: boolean;
  recoveryWaiting?: boolean;
  recoveryNotice?: boolean;
  onLogged?: (result: LoggedResult) => void;
  onCustomWater?: () => void;
  onQuickAdd?: (step: QuickStep) => void;
  onSeeAllTasks?: () => void;
};

const EMPTY_PLAN: Plan = { state: 'beforeWake', dayKey: '', consumedMl: 0, goalMl: DEFAULT_GOAL_ML, wakeAt: null, cutoffAt: null, slots: [], nextSip: null };
const EMPTY_DATA: HomeData = { foods: [], supplements: [], notes: [], todosToday: [], todosDay: [], week: [], streak: { current: 0, best: 0 }, checkIn: null };

export function HomeScreen({ name, userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged, onCustomWater, onQuickAdd, onSeeAllTasks }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [logs, setLogs] = useState<WaterLog[]>([]);
  const [status, setStatus] = useState<SyncStatus>({ pending: 0, lastSyncAt: null });
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [plan, setPlan] = useState<Plan>(EMPTY_PLAN);
  const [reason, setReason] = useState<ReasonCode>('onSchedule');
  const [data, setData] = useState<HomeData>(EMPTY_DATA);
  const [copyOn, setCopyOn] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  // Recomputes the plan and the greeting as time passes (no database read).
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const db = await getDb();
    const current = new Date();
    const [g, u, rows, st, bundle, home, copy] = await Promise.all([
      getDailyGoal(db, userId),
      getWaterUnits(db, userId),
      listLogsForDay(db, userId, todayKey),
      getSyncStatus(db, userId),
      loadPlan(db, userId, current, todayKey),
      loadHomeData(db, userId, todayKey),
      getCopyTodayEnabled(db, userId),
    ]);
    setTotal(rows.reduce((sum, r) => sum + r.amount_ml, 0));
    setGoal(g);
    setUnits(u);
    setLogs([...rows].reverse());
    setStatus(st);
    setPlan(bundle.plan);
    setReason(bundle.reason);
    setData(home);
    setCopyOn(copy);
    setNow(current);
  }, [userId, todayKey]);

  const sync = useCallback(async () => {
    const db = await getDb();
    const result = await syncNow(db, supabaseRemote, userId);
    if (!result.ok) reportSyncError(result.error);
    await load();
  }, [load, userId]);

  // Refresh when the day changes or Home comes back into view. Any log (water, food, ...) also triggers a sync.
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => onDataChanged(() => void sync()), [sync]);
  useEffect(() => { void Promise.resolve().then(sync); }, [sync]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const onLog = useCallback(async (ml: number) => {
    const result = await logWater(userId, ml);
    onLogged?.(result);
  }, [onLogged, userId]);

  const toggleTodo = useCallback((todo: Todo) => { void tickTodo(userId, todo.id, todo.done !== 1); }, [userId]);
  const removeTodo = useCallback((todo: Todo) => {
    confirmDelete(t, () => { void deleteEntry(userId, 'todo', todo.id).then(offerUndo).catch(() => undefined); });
  }, [t, userId]);

  async function copyToday() {
    try {
      const text = buildTodaySummary(t, { dayKey: todayKey, waterMl: total, goalMl: goal, food: data.foods, supplements: data.supplements, notes: data.notes, todos: data.todosDay, checkIn: data.checkIn });
      await Clipboard.setStringAsync(text);
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  }

  // The plan is built from the last load; planAt only moves the time forward.
  const shownPlan = plan.dayKey === todayKey ? planAt(plan, now) : plan;
  const proverbs = t('proverbs.list', { returnObjects: true }) as unknown;
  const proverb = Array.isArray(proverbs) && proverbs.length > 0 ? String(proverbs[proverbIndex(todayKey, proverbs.length || PROVERB_COUNT)]) : '';
  const text = { color: theme.colors.text };

  return (
    <SceneBackground now={now}>
      <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 16 }]}>
        <GlassCard>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[text, { fontSize: theme.font('heading'), flex: 1 }]}>
              {t(`home.greeting.${timeOfDay(now)}`, { name })}
            </Text>
            <SyncDot status={status} />
          </View>
          {restoreFailed ? <Text style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('home.restoreFailed')}</Text> : null}
          {recoveryWaiting ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('recovery.waiting')}</Text> : null}
          {recoveryNotice ? <Text accessibilityLiveRegion="polite" style={[text, { fontSize: theme.font('body') }]}>{t('recovery.notice')}</Text> : null}
        </GlassCard>

        {proverb ? <ProverbCard text={proverb} /> : null}

        <HomeTodos items={data.todosToday} onToggle={toggleTodo} onOpen={(todo) => setEntry({ kind: 'todo', row: todo })} onLongPress={removeTodo} onSeeAll={() => onSeeAllTasks?.()} onAdd={() => onQuickAdd?.('todo')} />

        <WaterCard total={total} goal={goal} glassMl={units.glass} />
        <NextSipCard plan={shownPlan} reason={reason} onLog={(ml) => void onLog(ml)} />
        <WaterQuickAdd units={units} onLog={(ml) => void onLog(ml)} onCustom={() => onCustomWater?.()} />
        <WaterTimeline logs={logs} planned={shownPlan.slots} onEdit={setEditing} />

        <ListCard
          title={t('home.foodTitle')}
          rows={data.foods.map((f) => ({ id: f.id, text: `${t(`food.meals.${f.meal}`)}${f.late ? ` (${t('food.late')})` : ''}: ${f.text}`, label: t('home.editEntry', { text: f.text }), onPress: () => setEntry({ kind: 'food', row: f }) }))}
          emptyText={t('home.foodEmpty')} emptyAction={t('home.foodFirst')} onEmptyAction={() => onQuickAdd?.('food')}
        />
        <ListCard
          title={t('home.supplementsTitle')}
          rows={data.supplements.map((s) => ({ id: s.id, text: s.dose ? `${s.name}, ${s.dose}` : s.name, label: t('home.editEntry', { text: s.name }), onPress: () => setEntry({ kind: 'supplement', row: s }) }))}
          emptyText={t('home.supplementsEmpty')} emptyAction={t('home.supplementsFirst')} onEmptyAction={() => onQuickAdd?.('supplement')}
        />
        <ListCard
          title={t('home.notesTitle')}
          rows={data.notes.map((n) => ({ id: n.id, text: n.text, label: t('home.editEntry', { text: n.text }), onPress: () => setEntry({ kind: 'note', row: n }) }))}
          emptyText={t('home.notesEmpty')} emptyAction={t('home.notesFirst')} onEmptyAction={() => onQuickAdd?.('note')}
        />

        <WeekStrip days={data.week} todayKey={todayKey} locale={i18n.language} />
        <StreakLine streak={data.streak} />

        {copyOn ? (
          <GlassCard>
            <CopyButton label={t('copy.button')} onPress={() => void copyToday()} />
            {copied ? <Text accessibilityLiveRegion="polite" style={{ color: copied === 'ok' ? theme.colors.text : theme.colors.warning, fontSize: theme.font('body') }}>{t(copied === 'ok' ? 'copy.done' : 'copy.failed')}</Text> : null}
          </GlassCard>
        ) : null}
      </ScrollView>

      <EditLogSheet log={editing} userId={userId} onClose={() => setEditing(null)} onChanged={() => void load()} />
      <EditEntrySheet entry={entry} userId={userId} onClose={() => setEntry(null)} onChanged={() => void load()} />
    </SceneBackground>
  );
}

function CopyButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.copy, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.pill, minHeight: Math.max(theme.touchTarget, 48) }]}>
      <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, paddingBottom: 48, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  copy: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
