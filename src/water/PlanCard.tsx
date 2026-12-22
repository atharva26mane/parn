import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, Card, Icons, KitText, Tappable } from '../components/kit';
import { motion, useMotionEnabled } from '../theme/motion';
import { formatTime } from '../lib/water';
import { scheduleFor, type Plan, type PlanSettings, type Sip } from '../plan';
import type { ReasonCode } from '../plan/reason';
import type { UsualMeals } from '../reminders/mealLink';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { clockOn, cupCode, dayBar, mealNear, type DayBar, type MealId } from './dayBar';
import type { WaterTimeline } from './timeline';
import { urineWhy } from './words';

type Props = {
  plan: Plan;
  reason: ReasonCode;
  timeline: WaterTimeline | null;
  now: Date;
  /** An open bottle sets the next step, so this card shows no next sip of its own. */
  bottleOpen?: boolean;
  /** The open bottle's steps: how many are done, and the next one (DLN "Step 4 of 10 · next 100 ml at 10:38"). */
  bottleSteps?: { done: number; total: number; next: { ml: number; at: Date } | null } | null;
  settings: PlanSettings | null;
  meals: UsualMeals;
  /** Today's drinks, for the drunk blocks on the bar. */
  drinks: readonly { at: Date }[];
  onLog: (ml: number) => void;
};

const MEALS: MealId[] = ['breakfast', 'lunch', 'dinner'];

/** "A small glass": Daily Log Next's cup words, with a capital first letter when asked. */
export function cupText(t: TFunction, ml: number, cap = false): string {
  const c = cupCode(ml);
  if (!c) return '';
  const s = t(`waterScreen.cup.${c}`);
  return cap ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
}

/**
 * The water plan card, from Daily Log Next's Wp2Plan: what is drunk of the goal, the next sip with its Log button,
 * the "Your day" bar with meals, wake and sleep, the next three sips, and the plan's rule.
 */
export function PlanCard({ plan, reason, timeline, now, bottleOpen, bottleSteps, settings, meals, drinks, onLog }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  // The bottle's steps start closed (DLN Wp2Plan): open the list only when you want it.
  const [stepsOpen, setStepsOpen] = useState(false);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const sip = timeline?.next ? { at: timeline.next.at, ml: timeline.next.ml } : plan.nextSip;
  const due = !!timeline?.due;
  const slotMin = settings?.slotMinutes ?? 60;
  const mealAt = timeline ? MEALS.map((id) => ({ id, at: clockOn(timeline.start, meals[id]) })) : [];
  let bar: DayBar | null = null;
  if (timeline && plan.wakeAt && plan.cutoffAt) {
    const sleepAt = settings ? scheduleFor(now, settings).sleepAt : timeline.end;
    const sips: Sip[] = timeline.planned.map((p) => ({ at: p.at, ml: p.ml }));
    bar = dayBar({ wakeAt: plan.wakeAt, cutoffAt: plan.cutoffAt, sleepAt, now, slotMin, drinks, sips, next: sip, meals: mealAt });
  }
  const live = !!sip && (plan.state === 'active' || plan.state === 'beforeWake');
  const state =
    plan.state === 'invalid' ? t('plan.invalid')
      : plan.state === 'goalReached' ? t('waterScreen.plan.done')
        : plan.state === 'afterCutoff' || plan.state === 'nothingPlanned' ? t('waterScreen.plan.closed')
          : t('waterScreen.plan.nothing');
  const rows = timeline?.comingUp ?? [];

  return (
    <Card testID="water-plan" style={{ borderRadius: radius.xl }}>
      <View style={styles.head}>
        <Icons.Drop size={size.iconSm} color={colors.water} />
        <KitText role="bodyBold" header style={styles.grow}>{t('waterScreen.plan.title')}</KitText>
        <KitText size="label" role="bodySemi" tone="text2" tabular>{t('waterScreen.plan.total', { ml: fmt(plan.consumedMl), goal: fmt(plan.goalMl) })}</KitText>
      </View>
      <View style={styles.hero} accessibilityLiveRegion="polite">
        {bottleOpen ? (
          <>
            <KitText size="subhead" role="bodyBold">{t('waterScreen.planBottle.on')}</KitText>
            {bottleSteps ? (
              <KitText size="label" tone="text2" tabular>
                {bottleSteps.next
                  ? t('waterScreen.planBottle.now', { n: Math.min(bottleSteps.done + 1, bottleSteps.total), total: bottleSteps.total, ml: fmt(bottleSteps.next.ml), time: formatTime(bottleSteps.next.at) })
                  : t('waterScreen.planBottle.allDone')}
              </KitText>
            ) : null}
          </>
        ) : live && sip ? (
          <>
            {/* DLN .wr2-when: bold 16; only "Due now" sits in a soft pill in the theme colour. */}
            <View style={due ? [styles.when, { backgroundColor: colors.accentSoft, borderRadius: radius.pill }] : null}>
              <KitText role="bodyBold" tone={due ? 'accent' : 'text2'} tabular>{due ? t('waterScreen.plan.dueNow') : t('waterScreen.plan.nextAt', { time: formatTime(sip.at) })}</KitText>
            </View>
            <View style={styles.amount}>
              <KitText size="hero" role="display" tabular>{fmt(sip.ml)}</KitText>
              <KitText size="subhead" role="bodyBold" tone="text2">{t('home.ml')}</KitText>
            </View>
            <KitText size="label" tone="text2">{cupText(t, sip.ml, true)}</KitText>
          </>
        ) : (
          <KitText size="title" role="display">{state}</KitText>
        )}
      </View>
      {live && sip && !bottleOpen ? <Button full variant="primary" label={t('waterScreen.plan.log', { ml: fmt(sip.ml) })} hint={t('waterScreen.plan.logHint', { ml: sip.ml })} onPress={() => onLog(sip.ml)} testID="water-drank" /> : null}
      {live && !bottleOpen && reason !== 'onSchedule' ? <KitText size="label" tone="text2">{t(`plan.reason.${reason}`)}</KitText> : null}
      {live && !bottleOpen && plan.urine ? <KitText size="label" tone="text2">{urineWhy(t, plan.urine)}</KitText> : null}
      {bottleOpen && bottleSteps ? (
        <Fold open={stepsOpen} onToggle={() => setStepsOpen((v) => !v)} title={t('waterScreen.bottle.stepsTitle')} sub={t('waterScreen.bottle.stepsDone', { done: bottleSteps.done, total: bottleSteps.total })} />
      ) : null}
      {bar && (!bottleOpen || stepsOpen) ? (
        <>
          {bottleOpen ? null : <KitText size="label" role="bodyBold" header style={styles.sec}>{t('waterScreen.plan.yourDay')}</KitText>}
          <Bar bar={bar} />
          <View style={styles.legend}>
            <Legend kind="done" label={t('waterScreen.plan.legendDrunk')} />
            <Legend kind="next" label={t('waterScreen.plan.legendNext')} />
            <Legend kind="plan" label={t('waterScreen.plan.legendPlanned')} />
            <Legend kind="now" label={t('waterScreen.plan.legendNow')} />
          </View>
        </>
      ) : null}
      {rows.length && (!bottleOpen || stepsOpen) ? (
        <View accessibilityLabel={t(bottleOpen ? 'waterScreen.plan.bottleSteps' : 'waterScreen.plan.comingUp')} testID={bottleOpen ? 'water-bottle-steps' : 'water-coming-up'}>
          {rows.map((s, i) => {
            const meal = bottleOpen ? null : mealNear(s.at, slotMin, mealAt);
            const note = [cupText(t, s.ml), meal ? t(`waterScreen.plan.around.${meal}`) : ''].filter(Boolean).join(' · ');
            const tag = i === 0 ? (due ? t('waterScreen.plan.tagNow') : t('waterScreen.plan.tagNext')) : '';
            return (
              // DLN .wr2-up li: plain rows 44 tall with a thin line between them (no extra space around the line).
              <View key={s.at.getTime()} style={[styles.row, i > 0 ? { borderTopWidth: size.line, borderTopColor: colors.line } : null]}>
                <KitText role="bodyBold" tabular style={styles.time}>{formatTime(s.at)}</KitText>
                <View style={styles.grow}>
                  <KitText role="bodySemi" tabular>{`${fmt(s.ml)} ${t('home.ml')}`}</KitText>
                  {note ? <KitText size="caption" tone="text2">{note}</KitText> : null}
                </View>
                {tag ? <KitText size="label" role="bodyBold" tone={i === 0 ? 'accent' : 'text2'}>{tag}</KitText> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {settings ? <KitText size="caption" tone="text2">{t('waterScreen.plan.rule', { count: settings.stopHours })}</KitText> : null}
    </Card>
  );
}

/** DLN wr2-fold: a header row that opens the bottle's steps; its arrow turns over in 220 ms. */
function Fold({ open, onToggle, title, sub }: { open: boolean; onToggle: () => void; title: string; sub: string }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const turn = useSharedValue(open ? 180 : 0);
  useEffect(() => { turn.set(moving ? withTiming(open ? 180 : 0, { duration: motion.base, easing: motion.ease }) : open ? 180 : 0); }, [moving, open, turn]);
  const caret = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Tappable label={`${title}, ${sub}`} state={{ expanded: open }} onPress={onToggle} style={styles.fold} testID="water-bottle-steps-toggle">
      <View style={styles.foldText}>
        <KitText size="label" role="bodyBold">{title}</KitText>
        <KitText size="label" tone="text3">{sub}</KitText>
      </View>
      <Animated.View style={caret}><Icons.CaretDown size={size.iconSm} color={colors.text2} /></Animated.View>
    </Tappable>
  );
}

const TRACK = 24;
const BLOCK = 16;
const MEAL_W = 96;
/** The meal row: the fork and knife, then two caption lines. */
const MEALS_H_ICON = 22;
const MEALS_H_TEXT = 36;
/** The legend's small blocks match the bar's rounded blocks. */
const LEGEND_R = 2;

/** The "Your day" bar, drawn to the card's width. */
function Bar({ bar }: { bar: DayBar }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  // The meal labels sit in a row of their own; it grows with the phone's text size so two lines never run into Wake / Sleep.
  const { fontScale } = useWindowDimensions();
  const px = (p: number) => (p / 100) * w;
  const label = t('waterScreen.plan.barLabel', { from: formatTime(bar.wakeAt), to: formatTime(bar.sleepAt) });
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label} testID="water-day-bar">
      {w > 0 ? (
        <Svg width={w} height={TRACK + 4}>
          <Defs>
            <Pattern id="hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <Line x1={0} y1={0} x2={0} y2={6} stroke={colors.line} strokeWidth={2} />
            </Pattern>
          </Defs>
          <Rect x={0} y={2} width={w} height={TRACK} rx={TRACK / 2} fill={colors.surface2} />
          {bar.sleepWidth > 0 ? <Rect x={px(bar.sleepLeft)} y={2} width={px(bar.sleepWidth)} height={TRACK} rx={TRACK / 2} fill="url(#hatch)" /> : null}
          {bar.segs.map((s, i) => {
            const x = px(s.left) + 1;
            const sw = Math.max(2, px(s.width) - 2);
            if (s.state === 'next') return <Rect key={i} x={x} y={0} width={sw} height={TRACK + 4} rx={4} fill={colors.accent} />;
            const y = 2 + (TRACK - BLOCK) / 2;
            if (s.state === 'done') return <Rect key={i} x={x} y={y} width={sw} height={BLOCK} rx={3} fill={colors.water} />;
            if (s.state === 'plan') return <Rect key={i} x={x} y={y} width={sw} height={BLOCK} rx={3} fill={colors.waterSoft} stroke={colors.water} strokeWidth={1} />;
            if (s.state === 'missed') return <Rect key={i} x={x} y={y} width={sw} height={BLOCK} rx={3} fill="url(#hatch)" stroke={colors.line} strokeWidth={1} />;
            return <Rect key={i} x={x} y={y} width={sw} height={BLOCK} rx={3} fill={colors.surface} stroke={colors.line} strokeWidth={1} />;
          })}
          {bar.nowAt != null ? <Rect x={Math.min(w - 3, Math.max(0, px(bar.nowAt) - 1.5))} y={0} width={3} height={TRACK + 4} rx={1.5} fill={colors.text} /> : null}
        </Svg>
      ) : <View style={styles.barSpace} />}
      {w > 0 && bar.meals.length ? (
        <View style={[styles.meals, { height: Math.ceil(MEALS_H_ICON + MEALS_H_TEXT * Math.max(1, fontScale)) }]}>
          {bar.meals.map((m) => (
            <View key={m.id} style={[styles.meal, { left: Math.min(w - MEAL_W, Math.max(0, px(m.left) - MEAL_W / 2)) }]}>
              <Icons.ForkKnife size={size.iconSm} color={colors.text3} />
              <KitText size="caption" role="bodyBold" align="center">{t(`waterScreen.plan.meal.${m.id}`)}</KitText>
              <KitText size="caption" tone="text2" tabular>{formatTime(m.at)}</KitText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.ends}>
        <KitText size="caption" role="bodySemi" tone="text2" tabular>{t('waterScreen.plan.wake', { time: formatTime(bar.wakeAt) })}</KitText>
        <KitText size="caption" role="bodySemi" tone="text2" tabular>{t('waterScreen.plan.sleep', { time: formatTime(bar.sleepAt) })}</KitText>
      </View>
    </View>
  );
}

function Legend({ kind, label }: { kind: 'done' | 'next' | 'plan' | 'now'; label: string }) {
  const { colors } = useTheme();
  const look =
    kind === 'done' ? { backgroundColor: colors.water, borderColor: colors.water }
      : kind === 'next' ? { backgroundColor: colors.accent, borderColor: colors.accent }
        : kind === 'plan' ? { backgroundColor: colors.waterSoft, borderColor: colors.water }
          : { backgroundColor: colors.text, borderColor: colors.text };
  return (
    <View style={styles.legendItem}>
      <View style={[kind === 'now' ? styles.legendBar : styles.legendBox, look, { borderRadius: LEGEND_R }]} />
      <KitText size="caption" tone="text2">{label}</KitText>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  hero: { gap: 4, alignItems: 'flex-start', marginBottom: 4 },
  when: { paddingHorizontal: 12, paddingVertical: 4 },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  barSpace: { height: TRACK + 4 },
  meals: { marginTop: 8 },
  meal: { position: 'absolute', top: 0, width: MEAL_W, alignItems: 'center' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendBox: { width: 10, height: 10, borderWidth: 1 },
  legendBar: { width: 3, height: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.tap, paddingVertical: 8 },
  time: { minWidth: 48 },
  // DLN .wr2-sec: 20 above "Your day" (the card already has 12).
  sec: { marginTop: 8 },
  fold: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: size.tap },
  foldText: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8, flex: 1 },
});
