import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Card, Chip, Divider, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import type { Plan, Sip } from '../plan';
import type { Palette } from '../theme/core';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';
import { cupText } from './PlanCard';
import type { MealId } from './dayBar';
import { eqAt, walkModel, walkRows, type WalkInput, type WalkKind, type WalkModel, type WalkRow } from './walk';

type Props = {
  plan: Plan;
  now: Date;
  sleepAt: Date;
  slotMin: number;
  meals: readonly { id: MealId; at: Date }[];
  drinks: readonly { at: Date; ml: number }[];
  next: Sip | null;
  due: boolean;
  sips: readonly Sip[];
  onLog: (ml: number) => void;
};

/** The scene is drawn in this box and scaled to the card's width. */
const SCENE_W = 340;
const SCENE_H = 150;
const PAD = 16;
const WALKER_W = 28;
const WALKER_H = 44;
const DOT = 10;
const SIGN_W = 14;
/** Gentle up and down of the walker while it walks, in ms per step. */
const STEP_MS = 420;

/** The ground line in the scene's box. */
const groundY = (x: number) => 112 + 5 * Math.sin(x / 38);
const sceneX = (f: number) => PAD + f * (SCENE_W - PAD * 2);

/** The colour of the status dot, from the walker's state. Daily Log Next uses fixed colours; these are the theme's. */
function dotColor(colors: Palette, m: WalkModel): string {
  if (m.meal) return colors.catFood;
  const k: Record<WalkKind, keyof Palette> = { run: 'good', walk: 'accent', slow: 'warn', tired: 'bad', done: 'good' };
  return colors[k[m.k]];
}

/**
 * Daily Log Next's "Today's water walk" card: a walker crosses the day from wake to sleep and slows down when you
 * fall behind the plan. Tap it for the full day.
 */
export function WaterWalk({ plan, now, sleepAt, slotMin, meals, drinks, next, due, sips, onLog }: Props) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  if (!plan.wakeAt || !plan.cutoffAt || plan.state === 'invalid') return null;
  const input: WalkInput = { state: plan.state, wakeAt: plan.wakeAt, cutoffAt: plan.cutoffAt, sleepAt, goal: plan.goalMl, drunk: plan.consumedMl, now, meals };
  const m = walkModel(input);
  const status = m.meal ? t('waterScreen.walk.eat', { meal: t(`waterScreen.plan.meal.${m.meal}`).toLocaleLowerCase(i18n.language) }) : t(`waterScreen.walk.k.${m.k}`);
  const lead =
    m.lead === 'done' ? t('waterScreen.walk.lead.done', { ml: fmt(plan.goalMl) })
      : m.lead === 'closed' ? t('waterScreen.walk.lead.closed')
        : m.lead === 'behind' ? t('waterScreen.walk.lead.behind', { ml: fmt(m.gap) })
          : m.lead === 'ahead' ? t('waterScreen.walk.lead.ahead', { ml: fmt(-m.gap) })
            : t('waterScreen.walk.lead.on');
  const parts = [lead, t('waterScreen.walk.of', { ml: fmt(plan.consumedMl), goal: fmt(plan.goalMl) })];
  if (next) parts.push(t('waterScreen.walk.nextSip', { time: formatTime(next.at) }));
  const sub = parts.join(' · ');
  return (
    <>
      <Card
        title={t('waterScreen.walk.title')}
        right={
          <View style={styles.more}>
            <KitText size="label" role="bodySemi">{t('waterScreen.walk.fullDay')}</KitText>
            <Icons.CaretRight size={16} color={colors.text} />
          </View>
        }
        onPress={() => setOpen(true)}
        label={t('waterScreen.walk.aria', { status, sub })}
        testID="water-walk"
      >
        <Scene input={input} m={m} meals={meals} />
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: dotColor(colors, m), borderRadius: DOT / 2 }]} />
          <KitText role="bodyBold">{status}</KitText>
        </View>
        <KitText size="label" tone="text2" tabular style={styles.sub}>{sub}</KitText>
      </Card>
      <WalkSheet visible={open} onClose={() => setOpen(false)} input={input} m={m} plan={plan} slotMin={slotMin} drinks={drinks} next={next} due={due} sips={sips} onLog={(ml) => { setOpen(false); onLog(ml); }} />
    </>
  );
}

function Scene({ input, m, meals }: { input: WalkInput; m: WalkModel; meals: readonly { id: MealId; at: Date }[] }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const moving = useMotionEnabled();
  const [w, setW] = useState(0);
  const k = w / SCENE_W;
  const h = SCENE_H * k;
  const span = Math.max(input.sleepAt.getTime() - input.wakeAt.getTime(), 60_000);
  const at = (d: Date) => sceneX(Math.max(0, Math.min(1, (d.getTime() - input.wakeAt.getTime()) / span)));
  const wx = sceneX(m.x);
  const wy = groundY(wx);
  const nextMeal = meals.find((x) => x.at.getTime() + 25 * 60_000 >= input.now.getTime() && x.at.getTime() <= input.sleepAt.getTime());
  const bob = useSharedValue(0);
  const walking = moving && m.k !== 'done' && !m.meal && input.state === 'active';
  useEffect(() => {
    if (walking) bob.set(withRepeat(withTiming(-2, { duration: STEP_MS * (m.k === 'run' ? 0.6 : m.k === 'tired' ? 1.8 : m.k === 'slow' ? 1.4 : 1) }), -1, true));
    else { cancelAnimation(bob); bob.set(0); }
    return () => cancelAnimation(bob);
  }, [walking, m.k, bob]);
  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() }] }));
  const hills = `M0 ${SCENE_H} L0 92 C40 70 80 78 120 86 C160 94 190 66 240 74 C280 80 310 70 ${SCENE_W} 78 L${SCENE_W} ${SCENE_H} Z`;
  let ground = `M0 ${SCENE_H} L0 ${groundY(0)}`;
  for (let x = 10; x <= SCENE_W; x += 10) ground += ` L${x} ${groundY(x).toFixed(1)}`;
  ground += ` L${SCENE_W} ${SCENE_H} Z`;
  let path = `M0 ${groundY(0) + 6}`;
  for (let x = 10; x <= SCENE_W; x += 10) path += ` L${x} ${(groundY(x) + 6).toFixed(1)}`;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[styles.scene, { borderRadius: radius.md, backgroundColor: colors.waterSoft, height: w ? h : undefined }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('waterScreen.walk.sceneLabel', { from: formatTime(input.wakeAt), to: formatTime(input.sleepAt) })}
      testID="water-walk-scene"
    >
      {w > 0 ? (
        <>
          <Svg width={w} height={h} viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}>
            <Circle cx={SCENE_W * 0.28} cy={36} r={11} fill={colors.warn} opacity={0.85} />
            <Path d={hills} fill={colors.accentSoft} />
            <Path d={ground} fill={colors.good} opacity={0.35} />
            <Path d={path} stroke={colors.surface} strokeWidth={4} fill="none" strokeLinecap="round" />
            {meals.map((x) => {
              const sx = at(x.at);
              const sy = groundY(sx);
              return (
                <Rect key={x.id} x={sx - SIGN_W / 2} y={sy - 26} width={SIGN_W} height={12} rx={2} fill={colors.catFood} />
              );
            })}
            {meals.map((x) => {
              const sx = at(x.at);
              return <Line key={`p-${x.id}`} x1={sx} y1={groundY(sx) - 14} x2={sx} y2={groundY(sx) + 2} stroke={colors.text2} strokeWidth={2} />;
            })}
          </Svg>
          <Animated.View style={[styles.walker, { left: wx * k - WALKER_W / 2, top: (wy + 4) * k - WALKER_H }, bobStyle]} testID="water-walker">
            <Walker kind={m.k} color={colors.text} bottle={colors.water} />
          </Animated.View>
          {nextMeal ? (
            <View style={[styles.mealLabel, { left: Math.min(w - 96, Math.max(0, at(nextMeal.at) * k - 48)), top: (groundY(at(nextMeal.at)) + 12) * k }]}>
              <KitText size="caption" tone="text2" align="center" tabular>{`${t(`waterScreen.plan.meal.${nextMeal.id}`)} ${formatTime(nextMeal.at)}`}</KitText>
            </View>
          ) : null}
          <View style={styles.ends} pointerEvents="none">
            <KitText size="caption" tone="text2" tabular>{formatTime(input.wakeAt)}</KitText>
            <KitText size="caption" tone="text2" tabular>{formatTime(input.sleepAt)}</KitText>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** A simple walker: leans forward when jogging, bends over when out of breath, holds a bottle. */
function Walker({ kind, color, bottle }: { kind: WalkKind; color: string; bottle: string }) {
  const lean = kind === 'run' ? 8 : kind === 'tired' ? 16 : kind === 'slow' ? 8 : 0;
  const stride = kind === 'run' ? 8 : kind === 'tired' ? 3 : kind === 'slow' ? 4 : 6;
  const cx = 14 + lean / 2;
  return (
    <Svg width={WALKER_W} height={WALKER_H} viewBox={`0 0 ${WALKER_W} ${WALKER_H}`}>
      <Circle cx={cx + lean / 2} cy={7} r={5} fill={color} />
      <Line x1={cx + lean / 2} y1={12} x2={14} y2={28} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Line x1={14} y1={28} x2={14 - stride} y2={42} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Line x1={14} y1={28} x2={14 + stride} y2={42} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Line x1={cx + lean / 3} y1={16} x2={cx + lean / 3 + 6} y2={24} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
      <Rect x={cx + lean / 3 + 4} y={20} width={5} height={9} rx={1.5} fill={bottle} />
    </Svg>
  );
}

function WalkSheet({ visible, onClose, input, m, plan, slotMin, drinks, next, due, sips, onLog }: { visible: boolean; onClose: () => void; input: WalkInput; m: WalkModel; plan: Plan; slotMin: number; drinks: readonly { at: Date; ml: number }[]; next: Sip | null; due: boolean; sips: readonly Sip[]; onLog: (ml: number) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const rows = visible ? walkRows({ ...input, slotMin, drinks, next, due, sips }) : [];
  const why =
    m.k === 'tired' || m.k === 'slow' ? t('waterScreen.walk.why.behind', { time: formatTime(new Date(eqAt(input, input.drunk))) })
      : m.k === 'run' ? t('waterScreen.walk.why.ahead')
        : t('waterScreen.walk.why.steady', { from: formatTime(input.wakeAt), to: formatTime(input.cutoffAt) });
  const pillTone: Record<WalkKind, [keyof Palette, keyof Palette]> = { run: ['goodSoft', 'text'], walk: ['accentSoft', 'text'], slow: ['warnSoft', 'text'], tired: ['badSoft', 'text'], done: ['goodSoft', 'text'] };
  const [bg, fg] = pillTone[m.k];
  const left = Math.max(0, plan.goalMl - plan.consumedMl);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('waterScreen.walk.sheetTitle')} testID="water-walk-sheet">
      <View style={styles.sheetBody}>
        <View style={styles.tot}>
          <KitText size="subhead" role="bodyBold" tabular style={styles.grow}>{t('waterScreen.plan.total', { ml: fmt(plan.consumedMl), goal: fmt(plan.goalMl) })}</KitText>
          <View style={[styles.pill, { backgroundColor: colors[bg], borderRadius: radius.pill }]}>
            <KitText size="label" role="bodySemi" tone={fg}>{t(`waterScreen.walk.pill.${m.k}`)}</KitText>
          </View>
        </View>
        <KitText size="label" tone="text2">{why}</KitText>
        <View accessibilityLabel={t('waterScreen.plan.yourDay')}>
          {rows.map((r, i) => (
            <View key={`${r.at.getTime()}-${r.kind}-${r.mark ?? ''}`}>
              {i > 0 ? <Divider /> : null}
              <Row r={r} onLog={onLog} />
            </View>
          ))}
        </View>
        <View style={styles.foot}>
          <View style={styles.grow}>
            <KitText role="bodyBold" tabular>{t('waterScreen.plan.total', { ml: fmt(plan.consumedMl), goal: fmt(plan.goalMl) })}</KitText>
            <KitText size="caption" tone="text2" tabular>{t('waterScreen.walk.left', { ml: fmt(left) })}</KitText>
          </View>
          {next ? <Button label={t('waterScreen.plan.log', { ml: fmt(next.ml) })} onPress={() => onLog(next.ml)} testID="water-walk-log" />
            : <KitText size="label" tone="text2">{t(plan.state === 'goalReached' ? 'waterScreen.walk.pill.done' : 'waterScreen.walk.nothing')}</KitText>}
        </View>
      </View>
    </BottomSheet>
  );
}

function Row({ r, onLog }: { r: WalkRow; onLog: (ml: number) => void }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const dot: Record<WalkRow['kind'], string> = { mark: colors.text3, done: colors.water, miss: colors.line, due: colors.accent, next: colors.accent, up: colors.waterSoft };
  const title = r.kind === 'mark'
    ? (r.mark === 'wake' ? t('waterScreen.walk.wake') : r.mark === 'sleep' ? t('waterScreen.walk.sleep') : t(`waterScreen.plan.meal.${r.mark}`))
    : `${fmt(r.ml ?? 0)} ${t('home.ml')}`;
  const sub =
    r.kind === 'done' ? (r.planned ? t('waterScreen.walk.planned', { ml: fmt(r.planned) }) : t('waterScreen.walk.extra'))
      : r.kind === 'miss' ? t('waterScreen.walk.missed')
        : r.kind === 'due' ? cupText(t, r.ml ?? 0, true) || t('waterScreen.plan.dueNow')
          : r.kind === 'next' ? cupText(t, r.ml ?? 0, true) || t('waterScreen.walk.next')
            : r.kind === 'up' ? cupText(t, r.ml ?? 0, true)
              : '';
  return (
    <View style={styles.row}>
      <KitText role={r.kind === 'mark' ? 'body' : 'bodyBold'} tone={r.kind === 'mark' ? 'text2' : 'text'} tabular style={styles.time}>{formatTime(r.at)}</KitText>
      <View style={[styles.rowDot, { backgroundColor: dot[r.kind], borderRadius: DOT / 2 }]} />
      <View style={styles.grow}>
        <KitText role={r.kind === 'mark' ? 'body' : 'bodySemi'} tone={r.kind === 'miss' || r.kind === 'mark' ? 'text2' : 'text'} tabular>{title}</KitText>
        {sub ? <KitText size="caption" tone="text2">{sub}</KitText> : null}
      </View>
      {(r.kind === 'due' || r.kind === 'next') && r.ml ? <Chip label={t('waterScreen.walk.log')} onPress={() => onLog(r.ml as number)} testID="water-walk-row-log" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  scene: { overflow: 'hidden', width: '100%', marginTop: 4 },
  walker: { position: 'absolute', width: WALKER_W, height: WALKER_H },
  mealLabel: { position: 'absolute', width: 96 },
  ends: { position: 'absolute', left: 8, right: 8, bottom: 4, flexDirection: 'row', justifyContent: 'space-between' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  dot: { width: DOT, height: DOT },
  sub: { marginLeft: 20 },
  sheetBody: { gap: 12 },
  tot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8 },
  time: { width: 64 },
  rowDot: { width: DOT, height: DOT },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 },
});
