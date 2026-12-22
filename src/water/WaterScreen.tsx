import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type HostInstance } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../db';
import { getSetting, setSetting } from '../db/profile';
import { CountDot, IconButton, Icons, KitText, useTabBarSpace, useToast } from '../components/kit';
import { haptic } from '../lib/haptics';
import { emitWaterChanged } from '../lib/waterEvents';
import { emitRemindersChanged } from '../reminders/events';
import { keepApart, logWater, removeWater } from '../lib/waterActions';
import { formatTime } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { bottleState, type FinishChoice, type OpenBottle } from '../logic/bottle';
import { useTheme } from '../theme/core';
import { pageEnter, useBellRing, useMotionEnabled } from '../theme/motion';
import { useFocusReplayKey } from '../theme/useFocusReplayKey';
import { useWaterBell } from './bell';
import { BottleCard } from './BottleCard';
import { BottleSheet, type BottleSheetMode } from './BottleSheet';
import { finishBottle, finishIn, planRate, restToLog, saveBottleSize, saveOpen, startBottleNow, undoBottle } from './bottleStore';
import { CELEBRATE_DELAY_MS, shouldCelebrate } from './fx';
import { PlanCard } from './PlanCard';
import { QuickButtonSheet } from './QuickButtonSheet';
import { DEF_Q, loadQuickButtons, POUR_TIP_DELAY_MS, saveQuickButtons, setQuickButton, takePourTip } from './quickButtons';
import { Tank, type TankApi } from './Tank';
import { waterTimeline } from './timeline';
import { useWaterData } from './useWaterData';
import { bestDay, dayMin, ghostLine } from './tankText';
import { clockOn, type MealId } from './dayBar';
import { scheduleFor } from '../plan';
import { Shore } from './Shore';
import { shells } from './walk';
import { WaterWalk } from './WaterWalk';
import { Fireflies } from './WaterFx';
import { useAppActive, useScreenFocused } from './useLive';
import { urineWhy } from './words';

type Props = {
  userId: string;
  /** The bell: opens Updates (reminders due soon) on Home. */
  onOpenUpdates?: () => void;
  /** A shell on "Your week": opens that day in History. */
  onOpenDay?: (key: string) => void;
};

const MEALS: MealId[] = ['breakfast', 'lunch', 'dinner'];
/** The day the goal was last celebrated, on this phone (DLN daily_log_goal_fx_v1). */
const GOAL_FX_KEY = 'water.goalFx';

/**
 * The Water screen, from Daily Log Next's Water view: the tank with live water, drag-to-pour and quick amounts, the
 * water walk, the day's plan, and the water bottle (a row, and its plan card while it is open).
 */
export function WaterScreen({ userId, onOpenUpdates, onOpenDay }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, name: themeName } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const toast = useToast();
  const moving = useMotionEnabled();
  const replay = useFocusReplayKey();
  const focused = useScreenFocused();
  const appActive = useAppActive();
  const today = useTodayKey();
  const { data, now, reload } = useWaterData(userId, today, true);
  const [sheet, setSheet] = useState<BottleSheetMode | null>(null);
  // "Drank it" held down: the step's planned ml, for the "How much did you drink?" sheet.
  const [stepMl, setStepMl] = useState(0);
  const setStep = (ml: number) => { setStepMl(ml); setSheet('step'); };
  const [quick, setQuick] = useState<number[]>(DEF_Q.slice());
  const [quickAt, setQuickAt] = useState<number | null>(null);
  const [flies, setFlies] = useState<{ id: number; x: number; y: number } | null>(null);
  const root = useRef<HostInstance>(null);
  const tank = useRef<TankApi | null>(null);
  const bell = useWaterBell(userId, today, now, true);
  const ring = useBellRing(bell.count);
  const plan = data.plan;
  const total = plan?.consumedMl ?? data.logs.reduce((s, l) => s + l.amount_ml, 0);
  const goal = plan?.goalMl ?? 0;
  const bottleNow = data.bottle.open ? bottleState(data.bottle.open, now.getTime(), data.bottle.loggedMl) : null;
  const timeline = plan ? waterTimeline(plan, data.logs.map((l) => ({ at: new Date(l.logged_at), ml: l.amount_ml })), now, bottleNow) : null;
  const rate = () => (plan ? planRate(plan.goalMl, plan.consumedMl, plan.cutoffAt, Date.now()) : 0);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const drinks = useMemo(() => data.logs.map((l) => ({ at: new Date(l.logged_at), ml: l.amount_ml })), [data.logs]);
  const best = useMemo(() => bestDay(data.past, goal), [data.past, goal]);
  const ghost = data.ready ? ghostLine(best, dayMin(now), total, goal) : null;
  const week = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const d of data.past) totals[d.key] = d.drinks.reduce((n, x) => n + x.ml, 0);
    totals[today] = total;
    return shells(totals, today, goal);
  }, [data.past, today, total, goal]);
  const walkMeals = timeline ? MEALS.map((id) => ({ id, at: clockOn(timeline.start, data.meals[id]) })) : [];
  const sleepAt = data.settings ? scheduleFor(now, data.settings).sleepAt : timeline?.end ?? now;
  const next = timeline?.next ? { at: timeline.next.at, ml: timeline.next.ml } : plan?.nextSip ?? null;
  const bottleSteps = bottleNow ? { done: bottleNow.steps.filter((x) => x.done).length, total: bottleNow.steps.length, next: bottleNow.target ? { ml: bottleNow.targetMl, at: new Date(bottleNow.target.at) } : null } : null;

  // The quick buttons, per user on this phone.
  useEffect(() => {
    let live = true;
    void getDb().then((db) => loadQuickButtons(db, userId)).then((q) => { if (live) setQuick(q); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);
  const saveQuick = async (list: number[], message: string) => {
    setQuickAt(null);
    setQuick(list);
    try {
      await saveQuickButtons(await getDb(), userId, list);
      toast({ message, kind: 'success' });
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    }
  };

  // A one-time tip about the gestures, 3.5 s after the Water tab first opens (DLN POUR_TIP).
  useEffect(() => {
    const id = setTimeout(() => {
      void getDb().then(takePourTip).then((first) => { if (first) toast({ message: t('waterScreen.pourTip'), kind: 'info' }); }).catch(() => undefined);
    }, POUR_TIP_DELAY_MS);
    return () => clearTimeout(id);
    // Once per mount; the phone remembers that it was shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watcher after every change of today's total (DLN WaterLayer): the goal celebration once a day. The plop's watcher
  // runs app-wide (useWaterPlop in AppTabs), so water logged anywhere plays it.
  const lastDone = useRef<boolean | null>(null);
  const inFront = useRef(focused);
  useEffect(() => { inFront.current = focused; }, [focused]);
  useEffect(() => {
    if (!data.ready) return;
    if (!(goal > 0)) return;
    const done = total >= goal;
    const was = lastDone.current;
    lastDone.current = done;
    // The celebration plays on the Water tab only; a goal reached elsewhere still gets the goal toast.
    if (!inFront.current || !done || was !== false) return;
    void (async () => {
      const db = await getDb();
      if (!shouldCelebrate(was, done, await getSetting(db, GOAL_FX_KEY), today)) return;
      await setSetting(db, GOAL_FX_KEY, today);
      setTimeout(() => {
        haptic.success();
        tank.current?.celebrate((x, y) => {
          root.current?.measureInWindow((rx, ry) => { if (moving) setFlies({ id: Date.now(), x: x - rx, y: y - ry }); });
        });
      }, CELEBRATE_DELAY_MS);
    })().catch(() => undefined);
  }, [data.ready, goal, moving, today, total]);

  /** `quick`: tank, plan and walk buttons (asked once whether it counts in an open bottle); false for a bottle step. */
  const log = async (ml: number, quickTap = true) => {
    try {
      const before = total;
      const r = await logWater(userId, ml, undefined, { quick: quickTap });
      if (r.bottle === 'ask') {
        haptic.success();
        toast({ message: t('waterScreen.bottle.countedIn', { ml: fmt(ml) }), kind: 'success', actionLabel: t('waterScreen.bottle.keepApart'), onAction: () => void keepApart(userId, r.log.id).then(() => toast({ message: t('waterScreen.bottle.keptApart'), kind: 'success' })) });
      } else if (r.bottle === 'apart') {
        haptic.success();
        toast({ message: t('waterScreen.bottle.addedApart', { ml: fmt(ml) }), kind: 'success', actionLabel: t('water.undo'), onAction: () => void removeWater(userId, r.log.id) });
      } else if (goal > 0 && before < goal && before + ml >= goal) {
        haptic.success();
        toast({ message: t('waterScreen.goalToast'), kind: 'success', actionLabel: t('water.undo'), onAction: () => void removeWater(userId, r.log.id) });
      } else {
        haptic.success();
        toast({ message: r.slowDown ? `${t('water.logged', { ml: fmt(ml) })} ${t('water.slowDown')}` : t('water.logged', { ml: fmt(ml) }), kind: 'success', actionLabel: t('water.undo'), onAction: () => void removeWater(userId, r.log.id) });
      }
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    }
  };

  const withDb = async (fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<unknown>, message?: string) => {
    try {
      await fn(await getDb());
      // The bottle changed: its step reminders follow.
      emitRemindersChanged();
      if (message) toast({ message, kind: 'success' });
      await reload();
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    }
  };

  const start = () => withDb(async (db) => { haptic.success(); await startBottleNow(db, userId, data.bottle.size, Date.now(), rate()); }, t('waterScreen.bottle.startedToast', { time: formatTime(new Date()) }));
  const by = (open: OpenBottle, choice: FinishChoice) => withDb((db) => finishIn(db, userId, open, choice, Date.now(), rate()));
  const saveSize = (size: number, thenStart: boolean) => {
    setSheet(null);
    void withDb(async (db) => {
      await saveBottleSize(db, userId, size, data.bottle.open);
      if (thenStart) await startBottleNow(db, userId, size, Date.now(), rate());
      haptic.success();
    }, thenStart ? t('waterScreen.bottle.startedToast', { time: formatTime(new Date()) }) : t('waterScreen.bottle.sizeSaved', { ml: fmt(size) }));
  };
  const finish = (input: { ml: number; startMs: number; endMs: number }) => {
    setSheet(null);
    void withDb(async (db) => {
      const last = await finishBottle(db, userId, { ...input, day: today, now: new Date() });
      emitWaterChanged();
      haptic.success();
      if (!last) { toast({ message: t('waterScreen.bottle.closed'), kind: 'success' }); return; }
      toast({ message: t('waterScreen.bottle.logged', { ml: fmt(last.ml), count: last.parts }), kind: 'success', actionLabel: t('water.undo'), onAction: () => void withDb(async (d) => { await undoBottle(d, userId, last); emitWaterChanged(); }, t('waterScreen.bottle.removed')) });
    });
  };
  /** All sips done: log what is still missing (never twice), then start a fresh bottle of the same size. */
  const startNew = () => withDb(async (db) => {
    const open = data.bottle.open;
    const nowMs = Date.now();
    if (open) {
      const rest = await restToLog(db, userId, open, open.size, nowMs);
      await finishBottle(db, userId, { ml: rest, startMs: open.start, endMs: nowMs, day: today, now: new Date(nowMs) });
      emitWaterChanged();
    }
    haptic.success();
    await startBottleNow(db, userId, data.bottle.size || open?.size || 0, nowMs, rate());
  }, t('waterScreen.bottle.startedToast', { time: formatTime(new Date()) }));
  const undoLast = () => {
    const last = data.bottle.last;
    if (!last) return;
    void withDb(async (db) => { haptic.warn(); await undoBottle(db, userId, last); emitWaterChanged(); }, t('waterScreen.bottle.removed'));
  };
  const drop = () => {
    setSheet(null);
    void withDb(async (db) => { haptic.warn(); await saveOpen(db, userId, null); }, t('waterScreen.bottle.dropped'));
  };

  // Every visit replays the cards' rise (DLN hx-anim), 40 ms apart.
  const enter = (i: number) => pageEnter(i, moving);
  const bellLabel = bell.count ? t('home.bellCount', { count: bell.count }) : t('home.bell');
  return (
    <View ref={root} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 12, paddingBottom: tabSpace + 24 }]}>
        <Animated.View key={`head-${replay}`} entering={enter(0)}>
          {/* DLN #hx-wtitle: a small spaced capital "WATER" over the heavy 30 title, the bell on the right. */}
          <View style={styles.head}>
            <View style={styles.headText}>
              <KitText size="badge" role="bodyBold" tone="text2" style={i18n.language === 'en' ? styles.kicker : null}>{t('waterScreen.eyebrow')}</KitText>
              <KitText size="heading" role="display" header>{t('waterScreen.heading')}</KitText>
            </View>
            {onOpenUpdates ? (
              <Animated.View style={ring}>
                <IconButton icon={Icons.Bell} label={bellLabel} badge={bell.count ? <CountDot count={bell.count} label="" /> : null} onPress={() => { bell.open(); onOpenUpdates(); }} variant="raised" testID="water-bell" />
              </Animated.View>
            ) : null}
          </View>
        </Animated.View>
        <Animated.View key={`tank-${replay}`} entering={enter(1)}>
          <Tank
            total={total}
            goal={goal}
            onLog={(ml) => void log(ml)}
            since={drinks}
            ghost={ghost}
            quick={quick}
            onHoldQuick={(i) => { haptic.tap(); setQuickAt(i); }}
            live={focused && appActive}
            replay={replay}
            api={tank}
            crab={{ wakeAt: plan?.wakeAt ?? null, sleepAt: plan?.wakeAt ? sleepAt : null, behind: timeline?.status === 'behind', next: next ? { ...next, now: !!timeline?.due } : null }}
          />
        </Animated.View>
        {plan && timeline ? (
          <Animated.View key={`walk-${replay}`} entering={enter(2)}>
            <WaterWalk plan={plan} now={now} sleepAt={sleepAt} slotMin={data.settings?.slotMinutes ?? 60} meals={walkMeals} drinks={drinks} next={next} due={!!timeline.due} sips={timeline.planned.map((p) => ({ at: p.at, ml: p.ml }))} onLog={(ml) => void log(ml)} live={focused && appActive} />
          </Animated.View>
        ) : null}
        {plan ? (
          <Animated.View key={`plan-${replay}`} entering={enter(3)}>
            <PlanCard plan={plan} reason={data.reason} timeline={timeline} now={now} bottleOpen={!!data.bottle.open} bottleSteps={bottleSteps} settings={data.settings} meals={data.meals} drinks={drinks} onLog={(ml) => void log(ml)} />
          </Animated.View>
        ) : null}
        <Animated.View key={`bottle-${replay}`} entering={enter(4)}>
          <BottleCard
            bottle={data.bottle}
            day={today}
            now={now}
            onSetup={() => setSheet(data.bottle.size ? 'size' : 'sizeThenStart')}
            onChangeSize={() => setSheet('size')}
            onStart={() => void start()}
            onDone={(ml) => void log(ml, false)}
            onHoldDone={(ml) => setStep(ml)}
            onStartNew={() => void startNew()}
            onFinishIn={(o, c) => void by(o, c)}
            onFinish={() => setSheet('finish')}
            onUndo={undoLast}
            why={plan?.urine ? urineWhy(t, plan.urine) : null}
          />
        </Animated.View>
        {/* In Forest the shells live on Home's shore (Daily Log Next PR 42); other themes keep them here. */}
        {data.ready && themeName !== 'forest' ? (
          <Animated.View key={`shore-${replay}`} entering={enter(5)}>
            <Shore list={week} onOpenDay={(key) => onOpenDay?.(key)} />
          </Animated.View>
        ) : null}
      </ScrollView>
      <BottleSheet mode={sheet} bottle={data.bottle} day={today} stepMl={stepMl} onLogStep={(ml) => { setSheet(null); void log(ml, false); }} onClose={() => setSheet(null)} onSaveSize={saveSize} onLog={finish} onChangeSize={() => setSheet('size')} onDrop={drop} />
      <QuickButtonSheet
        index={quickAt}
        value={quickAt != null ? quick[quickAt] : 0}
        onClose={() => setQuickAt(null)}
        onSave={(i, ml) => void saveQuick(setQuickButton(quick, i, ml), t('waterScreen.quick.saved', { ml: fmt(ml) }))}
        onReset={() => void saveQuick(DEF_Q.slice(), t('waterScreen.quick.resetDone'))}
      />
      {flies ? <Fireflies key={flies.id} x={flies.x} y={flies.y} onDone={() => setFlies(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 4, paddingBottom: 8 },
  headText: { flex: 1, gap: 8 },
  // DLN .hx-lab: 11 px bold, letter spacing 0.14 em, capitals (English only: spacing would break Hindi and Marathi letters).
  kicker: { letterSpacing: 1.5, textTransform: 'uppercase' },
});
