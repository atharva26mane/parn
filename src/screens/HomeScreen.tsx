// Home, matched to Daily Log Next (src/features/today/HomeNext.tsx): the hero with the proverb, greeting and bell,
// the week, Next up, the check-in of the moment and Today's to-dos. Today's logs are one tap away in History.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteEntry, getDb, restoreEntry, setTodoDone } from '../db';
import { SyncDot } from '../components/SyncDot';
import { Alert, Button, Card, Icons, KitText, RowCard, WeekStrip, useTabBarSpace, useToast } from '../components/kit';
import { healthProblems, healthRefresh, runFix, useHealth, warnText } from '../reminders/health';
import { openFullScreenSettings } from '../reminders/call';
import { getSetting, setSetting } from '../db/profile';
import { useFocusReplayKey } from '../theme/useFocusReplayKey';
import { HOME_GAP, Rise } from '../home/Rise';
import { OfflineBar } from '../home/OfflineBar';
import { OtaBanner } from '../updates/OtaBanner';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { useTodayKey } from '../lib/useTodayKey';
import { emitDayChanged } from '../lib/dayEvents';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { weekStrip } from '../logic/weekStrip';
import { HOME_ICON, homeCheckin } from '../checkin/deck';
import type { SlotId } from '../logic/checkinSlots';
import { planAt } from '../plan';
import { homeBottleStep, homeModel } from '../home/model';
import { useHomeData } from '../home/useHomeData';
import { NextUpCard } from '../home/NextUp';
import { TodayTodosCard } from '../home/TodayTodosCard';
import { TodosSheet } from '../home/TodosSheet';
import { HabitsCard, MedsCard } from '../track/HomeTrack';
import { ReviewCard } from '../track/ReviewCard';
import { CopyBar } from '../home/CopyBar';
import { ShoreStrip } from '../shore/ShoreStrip';
import { FriendsCard } from '../social/FriendsCard';
import { runBadges } from '../forest/badges';
import { FriendsSheet } from '../social/FriendsSheet';
import { onScreen } from '../shore/shore';
import { useIsFocused } from '@react-navigation/native';
import { shells } from '../water/walk';
import { CustomiseHome } from '../home/CustomiseHome';
import { TodayStripCard } from '../home/TodayStripCard';
import { homeLayout, loadHomeLayout, saveHomeLayout, shownCards, todayStrip, type HomeCardId, type HomeLayout } from '../home/layout';
import { usePlans } from '../plans/usePlans';
import { activePlans, progress, stepDone } from '../dln/plans/plans';
import type { Invoke } from '../ai/client';
import { HabitsSheet } from '../track/HabitsSheet';
import { MedsSheet } from '../track/MedsSheet';
import { useTrack } from '../track/useTrack';
import { stripTodos, todayTodos } from '../home/todayTodos';
import { Hero, UpdatesSheet } from '../home/Hero';
import { bellCount, dueSoon, seenNow } from '../home/updates';
import type { AddTarget } from '../add/AddSheet';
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
  /** Home's check-in card opens the cards for that check-in */
  onOpenCheckin?: (slot: SlotId) => void;
  /** Opens the Water tab: the tank, the day's plan, the bottle and body signals. */
  onOpenWater?: () => void;
  /** Opens where reminders are set (Next up's Reminders button). */
  onOpenReminders?: () => void;
  /** Opens a day in History (a day on the week strip, a shell on the shore). */
  onOpenDay?: (key: string) => void;
  /** Opens Plans (the plan strip). */
  onOpenPlans?: () => void;
  /** The AI call for the weekly review (null: written from the numbers). */
  invoke?: Invoke | null;
  /** Opens Settings → Alerts at the health check (the "Some reminders may not ring" card, with more than one problem). */
  onOpenAlerts?: () => void;
  /** Goes up by one each time the + sheet's To-do tile asks Home to open the to-do sheet. */
  todosSignal?: number;
  /** Goes up by one each time the Water tab's bell asks Home to open Updates. */
  updatesSignal?: number;
  /** Goes up by one each time the + sheet's Medicines or Habits tile asks Home to open that sheet. */
  trackSignal?: { which: 'meds' | 'habits'; n: number };
};

/** Home's check-in card icons (Daily Log Next: sun, bowl, moon). */
const ROW_ICON = { sun: Icons.Sun, bowl: Icons.Bowl, moon: Icons.Moon } as const;

export function HomeScreen({ userId, restoreFailed, recoveryWaiting, recoveryNotice, onLogged, onAdd, onLogSleep, onOpenCheckin, onOpenWater, onOpenReminders, onOpenAlerts, onOpenPlans, onOpenDay, invoke = null, todosSignal = 0, updatesSignal = 0, trackSignal }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The last card ends above the floating tab bar, on any phone (gesture bar or buttons).
  const tabSpace = useTabBarSpace();
  const toast = useToast();
  const today = useTodayKey();
  const { data, now } = useHomeData(userId, today, 0);
  const replay = useFocusReplayKey();
  const track = useTrack(userId, today);
  const [trackOpen, setTrackOpen] = useState<'meds' | 'habits' | null>(null);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const plansData = usePlans(userId);
  const [layout, setLayout] = useState<HomeLayout>(() => homeLayout(null));
  const [customOpen, setCustomOpen] = useState(false);
  const [friends, setFriends] = useState({ open: false, n: 0 });
  useEffect(() => {
    let live = true;
    void getDb().then((db) => loadHomeLayout(db, userId)).then((l) => { if (live) setLayout(l); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);
  const saveLayout = useCallback((l: HomeLayout) => {
    setLayout(l);
    void getDb().then((db) => saveHomeLayout(db, userId, l)).catch(() => undefined);
  }, [userId]);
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

  const [lastTrack, setLastTrack] = useState(trackSignal?.n ?? 0);
  if (trackSignal && trackSignal.n !== lastTrack) {
    setLastTrack(trackSignal.n);
    setTrackOpen(trackSignal.which);
  }

  // The plan is built at the last load; planAt only moves the time forward.
  const plan = data.plan && data.plan.dayKey === today ? planAt(data.plan, now) : data.plan;
  const bottle = useMemo(() => homeBottleStep(data.bottle.open, data.bottle.loggedMl, now), [data.bottle, now]);
  const glass = useMemo(() => ({ total: data.total, goal: data.goal, wake: data.routine.wake, bed: data.routine.bed, glass: data.units.glass }), [data.total, data.goal, data.routine, data.units.glass]);
  const model = useMemo(() => homeModel({ now, today, plan, todos: data.todos, reminders: data.reminders, bottle, glass: data.ready ? glass : undefined }), [now, today, plan, data.todos, data.reminders, bottle, glass, data.ready]);
  const week = useMemo(() => weekStrip(today, data.week, data.goal), [today, data.week, data.goal]);
  const due = useMemo(() => dueSoon(data.reminders, today, now), [data.reminders, today, now]);
  const todoView = useMemo(() => todayTodos(data.todos, today, now), [data.todos, today, now]);
  // Daily Log Next's check-in card: while a check-in is open now, how many quick questions it has.
  const ck = data.checkin;
  const checkin = ck ? homeCheckin(ck.routine, ck.slots, now, ck.enabled, { welcomeAnswered: ck.welcomeAnswered, eaten: (m) => ck.eaten[m] }) : null;
  const morning = summaryText(data.sleep, t);
  const sleepCard = data.ready && sleepCardShows(now, data.welcomeOpen);
  // Daily Log Next's plan strip: the first active plan, its progress and its next step (shown while a plan is open).
  const active = activePlans(plansData.plans);
  const planLine = active.length ? (() => {
    const p = active[0];
    const g = progress(p, plansData.todos);
    const next = p.steps.find((s) => !stepDone({ ...s }, plansData.todos));
    return {
      title: active.length === 1 ? t('plans.strip.one', { title: p.title, pct: g.pct }) : t('plans.strip.many', { count: active.length, title: p.title, pct: g.pct }),
      sub: next ? t('plans.next', { text: next.text }) : t('plans.strip.allDone'),
    };
  })() : null;
  // Reminder health check (Daily Log Next PR 24): a card when something on the phone can stop reminders.
  const health = useHealth();
  const problems = health ? healthProblems(health.st, health.ctx, t) : [];
  // "Hide for today" on the warning card (DLN dl_health_hide): the day it was hidden, kept on this phone.
  const [healthHidden, setHealthHidden] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void getDb().then((db) => getSetting(db, healthHideKey(userId))).then((v) => { if (live) setHealthHidden(v); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);
  const hideHealth = useCallback(() => {
    setHealthHidden(today);
    void getDb().then((db) => setSetting(db, healthHideKey(userId), today)).catch(() => undefined);
  }, [today, userId]);
  // DLN: with one problem Fix opens that phone setting at once; with more it opens Settings → Alerts.
  const fixHealth = () => {
    if (problems.length === 1) runFix(problems[0], openFullScreenSettings);
    else onOpenAlerts?.();
  };
  useEffect(() => {
    healthRefresh(userId);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') healthRefresh(userId); });
    return () => sub.remove();
  }, [userId]);

  const log = useCallback(async (ml: number) => {
    // The next card's "Drank it" is a bottle step while a bottle is open; otherwise it is quick water.
    const result = await logWater(userId, ml, undefined, { quick: !bottle });
    onLogged?.(result);
  }, [onLogged, userId, bottle]);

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

  // Badges (Daily Log Next runBadges): checked after each change; a badge earned today shows once, after the welcome.
  useEffect(() => {
    if (!data.ready || data.welcomeOpen) return;
    let live = true;
    void getDb()
      .then((db) => runBadges(db, userId))
      .then((r) => {
        if (live && r.earned.length) toast({ message: t('forest.toast', { names: r.earned.map((id) => t(`forest.badge.${id}`)).join(', ') }), kind: 'success' });
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [data.ready, data.welcomeOpen, data.total, data.todos, userId, today, toast, t]);

  // The shore only moves while someone can see it: Home is the open tab, the app is in front and it is on screen.
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setAppActive(st === 'active'));
    return () => sub.remove();
  }, []);
  const shoreBox = useRef<{ y: number; h: number } | null>(null);
  const scrollView = useRef({ y: 0, h: 0 });
  const [shoreSeen, setShoreSeen] = useState(true);
  const checkShore = useCallback(() => setShoreSeen(onScreen(shoreBox.current, scrollView.current)), []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollView.current = { y: e.nativeEvent.contentOffset.y, h: e.nativeEvent.layoutMeasurement.height };
    checkShore();
  }, [checkShore]);
  const onViewLayout = useCallback((e: LayoutChangeEvent) => {
    scrollView.current = { ...scrollView.current, h: e.nativeEvent.layout.height };
    checkShore();
  }, [checkShore]);
  const onShoreLayout = useCallback((e: LayoutChangeEvent) => {
    shoreBox.current = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
    checkShore();
  }, [checkShore]);

  // Customise Home: the cards below the hero follow the saved order and hidden list (Daily Log Next PR 34).
  const strip = todayStrip({ waterMl: data.total, goalMl: data.goal, todos: stripTodos(data.todos, today, now), sleepHours: data.sleep && !data.sleep.skipped ? data.sleep.hours : data.lineSleep });
  const card = (id: HomeCardId) => {
    switch (id) {
      case 'today':
        return data.ready ? <TodayStripCard strip={strip} onWater={() => (onOpenWater ? onOpenWater() : onAdd?.({ panel: 'water' }))} onTodos={() => setTodos({ open: true, editId: null })} onSleep={() => onLogSleep?.()} /> : null;
      case 'week':
        return (
          <Card style={styles.week} testID="home-week">
            <WeekStrip days={week} onPick={(key) => onOpenDay?.(key)} ringColor="water" />
          </Card>
        );
      case 'shore':
        return theme.name === 'forest' && data.ready ? <ShoreStrip userId={userId} list={shells(data.week, today, data.goal)} total={data.total} goal={data.goal} onOpenDay={(key) => onOpenDay?.(key)} active={focused && appActive && shoreSeen} /> : null;
      case 'friends':
        return <FriendsCard userId={userId} today={today} signal={friends.n} onOpen={() => setFriends((f) => ({ ...f, open: true }))} />;
      case 'sleep':
        return (
          <View style={styles.stack}>
            {morning ? (
              <View style={styles.morning} testID="home-morning">
                <Icons.Moon size={size.iconSm} color={theme.colors.catSleep} />
                <KitText size="label" role="bodySemi" tone="text2">{morning}</KitText>
              </View>
            ) : null}
            {sleepCard ? <RowCard testID="home-log-sleep" icon={Icons.Moon} iconColor="catSleep" title={t('welcome.cardTitle')} subtitle={t('welcome.cardSub')} onPress={() => onLogSleep?.()} /> : null}
          </View>
        );
      case 'next':
        return (
          <NextUpCard
            model={model}
            now={now}
            onLog={(ml) => void log(ml)}
            onDone={(id2) => void tick(id2, true)}
            onOpenWater={() => (onOpenWater ? onOpenWater() : onAdd?.({ panel: 'water' }))}
            onOpenTodos={() => setTodos({ open: true, editId: null })}
            onOpenReminders={() => onOpenReminders?.()}
            bottle={data.bottle.open ? data.bottle : undefined}
            day={today}
          />
        );
      case 'checkin':
        return checkin ? <RowCard testID="home-checkin" icon={ROW_ICON[HOME_ICON[checkin.slot]]} iconColor="catSleep" title={t(`checkin.deck.title.${checkin.slot}`)} subtitle={checkin.count ? t('checkin.deck.home.sub', { count: checkin.count }) : t('checkin.deck.home.few')} onPress={() => onOpenCheckin?.(checkin.slot)} /> : null;
      case 'todos':
        return (
          <TodayTodosCard
            view={todoView}
            onTick={(id2, on) => void tick(id2, on)}
            onEdit={(id2) => setTodos({ open: true, editId: id2 })}
            onDelete={(id2) => void remove(id2)}
            onSeeAll={() => setTodos({ open: true, editId: null })}
          />
        );
      case 'review':
        return <ReviewCard userId={userId} now={now} invoke={invoke} />;
      case 'plans':
        return planLine ? <RowCard testID="home-plans" icon={Icons.Target} iconColor="accent" title={planLine.title} subtitle={planLine.sub} onPress={() => onOpenPlans?.()} /> : null;
      case 'habits':
        return <HabitsCard userId={userId} today={today} data={track.data} changed={track.changed} onOpenHabits={() => setTrackOpen('habits')} onOpenMeds={() => setTrackOpen('meds')} />;
      case 'meds':
        return <MedsCard userId={userId} today={today} data={track.data} changed={track.changed} onOpenHabits={() => setTrackOpen('habits')} onOpenMeds={() => setTrackOpen('meds')} />;
      default:
        return null;
    }
  };

  const showHealth = problems.length > 0 && healthHidden !== today;
  const cards = shownCards(layout);
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 12, paddingBottom: tabSpace + 24 }]} onScroll={onScroll} scrollEventThrottle={250} onLayout={onViewLayout} testID="home-scroll">
        <Rise i={0} replay={replay}>
          <Hero now={now} active={focused && appActive} count={bellCount(due, seen.day === today ? seen.ids : [])} onBell={() => { setSeen({ day: today, ids: seenNow(due) }); setUpdatesOpen(true); }} right={<SyncDot status={data.status} now={now.getTime()} />} />
        </Rise>
        {restoreFailed ? <Alert tone="warn" title={t('home.restoreFailed')} /> : null}
        {recoveryWaiting ? <Alert tone="warn" title={t('recovery.waiting')} /> : null}
        {recoveryNotice ? <Alert tone="accent" title={t('recovery.notice')} /> : null}
        <OtaBanner />

        {cards.map((id, i) => <Rise key={id} i={i + 1} replay={replay} onLayout={id === 'shore' ? onShoreLayout : undefined} testID={`home-card-${id}`}>{card(id)}</Rise>)}
        <Rise i={cards.length + 1} replay={replay} style={styles.custom}>
          <Button variant="ghost" icon={Icons.PencilSimple} label={t('home.custom.open')} onPress={() => setCustomOpen(true)} testID="home-customise" />
        </Rise>
        {/* Daily Log Next order: the reminder warning and the copy buttons come after Customise Home. */}
        {showHealth ? (
          <Alert
            tone="warn"
            title={t('alerts.health.warnTitle')}
            text={warnText(problems, t)}
            actions={problems.length === 1 || onOpenAlerts ? <Button small label={t('alerts.health.fix')} onPress={fixHealth} testID="home-health-fix" /> : undefined}
            onClose={hideHealth}
            closeLabel={t('home.health.hide')}
            testID="home-health"
          />
        ) : null}
        <CopyBar userId={userId} goal={data.goal} />
        <FriendsSheet visible={friends.open} onClose={() => setFriends((f) => ({ open: false, n: f.n + 1 }))} userId={userId} today={today} />
        <CustomiseHome visible={customOpen} onClose={() => setCustomOpen(false)} layout={layout} onChange={saveLayout} />

        <UpdatesSheet visible={updatesOpen} onClose={() => setUpdatesOpen(false)} due={due} now={now} onOpenReminders={() => onOpenReminders?.()} />
        <MedsSheet visible={trackOpen === 'meds'} onClose={() => setTrackOpen(null)} userId={userId} today={today} />
        <HabitsSheet visible={trackOpen === 'habits'} onClose={() => setTrackOpen(null)} userId={userId} today={today} />
        <TodosSheet visible={todos.open} editId={todos.editId} onClose={() => setTodos({ open: false, editId: null })} userId={userId} todos={data.todos} />
      </ScrollView>
      <OfflineBar />
    </View>
  );
}

/** Where "Hide for today" keeps the day the warning card was hidden (this phone only). */
const healthHideKey = (userId: string) => `home.healthHide:${userId}`;

const styles = StyleSheet.create({
  root: { flex: 1 },
  // DLN #hx: 12 px between Home's cards (--sp-3).
  container: { flexGrow: 1, paddingHorizontal: 16, gap: HOME_GAP },
  week: { padding: 8 },
  morning: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  stack: { gap: 12 },
  custom: { alignItems: 'center' },
});
