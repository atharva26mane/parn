import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../db';
import { IconButton, Icons, KitText, ToastProvider, useToast } from '../components/kit';
import { haptic } from '../lib/haptics';
import { emitWaterChanged } from '../lib/waterEvents';
import { addBodySignals, deleteEntry } from '../db/dailyLogs';
import type { UrineLevel } from '../logic/urine';
import { emitRemindersChanged } from '../reminders/events';
import { logWater, removeWater } from '../lib/waterActions';
import { formatTime } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { bottleState, type FinishChoice, type OpenBottle } from '../logic/bottle';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { BottleCard } from './BottleCard';
import { BottleSheet, type BottleSheetMode } from './BottleSheet';
import { finishBottle, finishIn, planRate, saveBottleSize, saveOpen, startBottleNow, undoBottle } from './bottleStore';
import { PlanCard } from './PlanCard';
import { SignalsCard } from './SignalsCard';
import { Tank } from './Tank';
import { waterTimeline } from './timeline';
import { useWaterData } from './useWaterData';

type Props = { visible: boolean; userId: string; onClose: () => void; onTrackSignal: () => void };

/**
 * The Water screen, from Daily Log's water card: the tank with drag-to-pour and quick amounts, the day's plan
 * with the next sip and the timeline, the water bottle with "finish in" steps, and body signals.
 */
export function WaterScreen(props: Props) {
  if (!props.visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <ToastProvider bottomOffset={24}>
          <Water {...props} />
        </ToastProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Water({ userId, onClose, onTrackSignal }: Props) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const moving = useMotionEnabled();
  const today = useTodayKey();
  const { data, now, reload } = useWaterData(userId, today, true);
  const [sheet, setSheet] = useState<BottleSheetMode | null>(null);
  const plan = data.plan;
  const total = plan?.consumedMl ?? data.logs.reduce((s, l) => s + l.amount_ml, 0);
  const goal = plan?.goalMl ?? 0;
  const bottleNow = data.bottle.open ? bottleState(data.bottle.open, now.getTime(), data.bottle.loggedMl) : null;
  const timeline = plan ? waterTimeline(plan, data.logs.map((l) => ({ at: new Date(l.logged_at), ml: l.amount_ml })), now, bottleNow) : null;
  const rate = () => (plan ? planRate(plan.goalMl, plan.consumedMl, plan.cutoffAt, Date.now()) : 0);
  const fmt = (n: number) => n.toLocaleString(i18n.language);

  const log = async (ml: number) => {
    try {
      const before = total;
      const r = await logWater(userId, ml);
      if (goal > 0 && before < goal && before + ml >= goal) {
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
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <KitText size="title" role="display" header style={styles.grow}>{t('waterScreen.title')}</KitText>
        <IconButton icon={Icons.X} label={t('water.close')} variant="plain" onPress={onClose} testID="water-close" />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 48 }]}>
        <Animated.View entering={enter(0)}>
          <Tank total={total} goal={goal} onLog={(ml) => void log(ml)} />
        </Animated.View>
        {plan ? (
          <Animated.View entering={enter(1)}>
            <PlanCard plan={plan} reason={data.reason} timeline={timeline} now={now} bottleOpen={!!data.bottle.open} onLog={(ml) => void log(ml)} />
          </Animated.View>
        ) : null}
        <Animated.View entering={enter(2)}>
          <BottleCard
            bottle={data.bottle}
            day={today}
            now={now}
            onSetup={() => setSheet(data.bottle.size ? 'size' : 'sizeThenStart')}
            onStart={() => void start()}
            onDone={(ml) => void log(ml)}
            onFinishIn={(o, c) => void by(o, c)}
            onFinish={() => setSheet('finish')}
            onUndo={undoLast}
          />
        </Animated.View>
        <Animated.View entering={enter(3)}>
          <SignalsCard signals={data.signals} plan={plan} onTrack={onTrackSignal} onUrine={(l) => void logUrine(l)} />
        </Animated.View>
        <KitText size="caption" tone="text3">{t('waterScreen.notMedical')}</KitText>
      </ScrollView>
      <BottleSheet mode={sheet} bottle={data.bottle} day={today} onClose={() => setSheet(null)} onSaveSize={saveSize} onLog={finish} onChangeSize={() => setSheet('size')} onDrop={drop} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  grow: { flex: 1 },
  body: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
});
