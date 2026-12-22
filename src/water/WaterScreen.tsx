import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../db';
import { IconButton, Icons, KitText, PageHeader, useToast } from '../components/kit';
import { haptic } from '../lib/haptics';
import { emitWaterChanged } from '../lib/waterEvents';
import { addBodySignals, deleteEntry } from '../db/dailyLogs';
import type { UrineLevel } from '../logic/urine';
import { emitRemindersChanged } from '../reminders/events';
import { keepApart, logWater, removeWater } from '../lib/waterActions';
import { formatTime } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { bottleState, type FinishChoice, type OpenBottle } from '../logic/bottle';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { BottleCard } from './BottleCard';
import { BottleSheet, type BottleSheetMode } from './BottleSheet';
import { finishBottle, finishIn, planRate, restToLog, saveBottleSize, saveOpen, startBottleNow, undoBottle } from './bottleStore';
import { PlanCard } from './PlanCard';
import { SignalsCard } from './SignalsCard';
import { Tank } from './Tank';
import { waterTimeline } from './timeline';
import { useWaterData } from './useWaterData';
import { bestDay, dayMin, ghostLine } from './tankText';
import { clockOn, type MealId } from './dayBar';
import { scheduleFor } from '../plan';
import { Shore } from './Shore';
import { shells } from './walk';
import { WaterWalk } from './WaterWalk';

type Props = {
  userId: string;
  onTrackSignal: () => void;
  /** The bell: opens Updates (reminders due soon) on Home. */
  onOpenUpdates?: () => void;
  /** A shell on "Your week": opens that day in History. */
  onOpenDay?: (key: string) => void;
};

const MEALS: MealId[] = ['breakfast', 'lunch', 'dinner'];

/**
 * The Water screen, from Daily Log's water card: the tank with drag-to-pour and quick amounts, the day's plan
 * with the next sip and the timeline, the water bottle with "finish in" steps, and body signals.
 */
export function WaterScreen({ userId, onTrackSignal, onOpenUpdates, onOpenDay }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, name: themeName } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const moving = useMotionEnabled();
  const today = useTodayKey();
  const { data, now, reload } = useWaterData(userId, today, true);
  const [sheet, setSheet] = useState<BottleSheetMode | null>(null);
  // "Drank it" held down: the step's planned ml, for the "How much did you drink?" sheet.
  const [stepMl, setStepMl] = useState(0);
  const setStep = (ml: number) => { setStepMl(ml); setSheet('step'); };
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

  /** `quick`: tank, plan and walk buttons (asked once whether it counts in an open bottle); false for a bottle step. */
  const log = async (ml: number, quick = true) => {
    try {
      const before = total;
      const r = await logWater(userId, ml, undefined, { quick });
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

  /** One urine visit at this colour; the plan and the bottle steps follow it. 5 seconds to undo. */
  const logUrine = async (level: UrineLevel) => {
    try {
      const db = await getDb();
      const [row] = await addBodySignals(db, userId, { urine: level });
      emitWaterChanged();
      emitRemindersChanged();
      await reload();
      const name = t(`waterScreen.urine.level.${level}`);
      toast({
        message: t('waterScreen.urine.logged', { level: name.toLocaleLowerCase(i18n.language) }),
        kind: 'success',
        actionLabel: t('water.undo'),
        onAction: () => void withDb(async (d) => { await deleteEntry(d, userId, 'body_signals', row.id); emitWaterChanged(); }, t('waterScreen.urine.removed')),
      });
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    }
  };

  const enter = (i: number) => (moving ? FadeInDown.duration(motion.slow).delay(i * 60) : FadeIn.duration(motion.base));
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top, paddingBottom: insets.bottom + 120 }]}>
        <PageHeader
          eyebrow={t('waterScreen.eyebrow')}
          title={t('waterScreen.heading')}
          right={onOpenUpdates ? <IconButton icon={Icons.Bell} label={t('home.bell')} onPress={onOpenUpdates} variant="raised" testID="water-bell" /> : undefined}
        />
        <Animated.View entering={enter(0)}>
          <Tank total={total} goal={goal} onLog={(ml) => void log(ml)} since={drinks} ghost={ghost} crab={{ wakeAt: plan?.wakeAt ?? null, sleepAt: plan?.wakeAt ? sleepAt : null, behind: timeline?.status === 'behind', next: next ? { ...next, now: !!timeline?.due } : null }} />
        </Animated.View>
        {plan && timeline ? (
          <Animated.View entering={enter(1)}>
            <WaterWalk plan={plan} now={now} sleepAt={sleepAt} slotMin={data.settings?.slotMinutes ?? 60} meals={walkMeals} drinks={drinks} next={next} due={!!timeline.due} sips={timeline.planned.map((p) => ({ at: p.at, ml: p.ml }))} onLog={(ml) => void log(ml)} />
          </Animated.View>
        ) : null}
        {plan ? (
          <Animated.View entering={enter(2)}>
            <PlanCard plan={plan} reason={data.reason} timeline={timeline} now={now} bottleOpen={!!data.bottle.open} settings={data.settings} meals={data.meals} drinks={drinks} onLog={(ml) => void log(ml)} />
          </Animated.View>
        ) : null}
        <Animated.View entering={enter(3)}>
          <BottleCard
            bottle={data.bottle}
            day={today}
            now={now}
            onSetup={() => setSheet(data.bottle.size ? 'size' : 'sizeThenStart')}
            onStart={() => void start()}
            onDone={(ml) => void log(ml, false)}
            onHoldDone={(ml) => setStep(ml)}
            onStartNew={() => void startNew()}
            onFinishIn={(o, c) => void by(o, c)}
            onFinish={() => setSheet('finish')}
            onUndo={undoLast}
          />
        </Animated.View>
        {/* In Forest the shells live on Home's shore (Daily Log Next PR 42); other themes keep them here. */}
        {data.ready && themeName !== 'forest' ? (
          <Animated.View entering={enter(4)}>
            <Shore list={week} onOpenDay={(key) => onOpenDay?.(key)} />
          </Animated.View>
        ) : null}
        <Animated.View entering={enter(5)}>
          <SignalsCard signals={data.signals} plan={plan} onTrack={onTrackSignal} onUrine={(l) => void logUrine(l)} />
        </Animated.View>
        <KitText size="caption" tone="text3">{t('waterScreen.notMedical')}</KitText>
      </ScrollView>
      <BottleSheet mode={sheet} bottle={data.bottle} day={today} stepMl={stepMl} onLogStep={(ml) => { setSheet(null); void log(ml, false); }} onClose={() => setSheet(null)} onSaveSize={saveSize} onLog={finish} onChangeSize={() => setSheet('size')} onDrop={drop} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: 16, gap: 16 },
});
