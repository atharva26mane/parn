import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Card, Chip, Divider, Icons, KitText } from '../components/kit';
import { formatTime } from '../lib/water';
import type { Plan, Sip } from '../plan';
import type { Palette } from '../theme/core';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';
import { cupText } from './PlanCard';
import type { MealId } from './dayBar';
import { C } from '../dln/design/jsPalette';
import { dayMin } from './tankText';
import { armPath, eqAt, gaitOf, gaitPose, gaitStart, gaitStep, GAIT_FPS, ground, land, legPath, mix, night, SCENE, sceneX, sky, skyT, walkModel, walkRows, type Gait, type GaitState, type WalkInput, type WalkKind, type WalkModel, type WalkRow } from './walk';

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
  /** The walker moves only while the Water tab is in front and the app is open. */
  live?: boolean;
};

const PERSON_W = 40;
const PERSON_H = 72;
const DOT = 10;
/** DLN draws the scene's words inside its 340 wide picture: the next meal at 9.5, wake and sleep at 9 (they scale with it). */
const MEAL_FONT = 9.5;
const END_FONT = 9;
const W = SCENE.W;
const H = SCENE.H;
/** The colour of the status dot, from the walker's state. Daily Log Next uses fixed colours; these are the theme's. */
function dotColor(colors: Palette, m: WalkModel): string {
  if (m.meal) return colors.catFood;
  const k: Record<WalkKind, keyof Palette> = { run: 'good', walk: 'accent', slow: 'warn', tired: 'bad', done: 'good' };
  return colors[k[m.k]];
}

const TREES = [0.05, 0.19, 0.3, 0.5, 0.63, 0.78, 0.93];
const CLOUDS = [[30, 24, 1], [160, 40, 0.8], [270, 18, 1.1]] as const;

/**
 * Daily Log Next's "Today's water walk" card: a walker crosses the day from wake to sleep and slows down when you
 * fall behind the plan. Tap it for the full day.
 */
export function WaterWalk({ plan, now, sleepAt, slotMin, meals, drinks, next, due, sips, onLog, live = true }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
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
      {/* DLN .wr-walk: radius 28; a bold 16 title with "Full day" in the theme colour, the scene 12 under it, then the
          status 12 under the scene with its line right below (no gap). */}
      <Card style={{ borderRadius: radius.xl }} onPress={() => setOpen(true)} label={t('waterScreen.walk.aria', { status, sub })} testID="water-walk">
        <View style={styles.head}>
          <KitText role="bodyBold" header style={styles.grow}>{t('waterScreen.walk.title')}</KitText>
          <View style={styles.more}>
            <KitText size="label" role="bodyBold" tone="accent">{t('waterScreen.walk.fullDay')}</KitText>
            <Icons.CaretRight size={16} color={colors.accent} />
          </View>
        </View>
        <Scene input={input} m={m} meals={meals} live={live} />
        <View>
          <View style={styles.status}>
            <View style={[styles.dot, { backgroundColor: dotColor(colors, m), borderRadius: DOT / 2 }]} />
            <KitText size="subhead" role="bodyBold" style={styles.grow}>{status}</KitText>
          </View>
          <KitText size="label" tone="text2" tabular style={styles.sub}>{sub}</KitText>
        </View>
      </Card>
      <WalkSheet visible={open} onClose={() => setOpen(false)} input={input} m={m} plan={plan} slotMin={slotMin} drinks={drinks} next={next} due={due} sips={sips} onLog={(ml) => { setOpen(false); onLog(ml); }} />
    </>
  );
}

function Scene({ input, m, meals, live }: { input: WalkInput; m: WalkModel; meals: readonly { id: MealId; at: Date }[]; live: boolean }) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  const moving = useMotionEnabled();
  const [w, setW] = useState(0);
  const k = w / W;
  const span = Math.max(input.sleepAt.getTime() - input.wakeAt.getTime(), 60_000);
  const at = (d: Date) => sceneX((d.getTime() - input.wakeAt.getTime()) / span);
  const tm = skyT(dayMin(input.now));
  const [top, bottom] = sky(tm);
  const n = night(tm);
  const wx = sceneX(m.x);
  const sunX = 40 + 260 * Math.max(0, Math.min(1, (tm - 390) / 780));
  const nextMeal = meals.find((x) => x.at.getTime() + 25 * 60_000 >= input.now.getTime() && x.at.getTime() >= input.wakeAt.getTime() && x.at.getTime() <= input.sleepAt.getTime());
  let far = 'M0 98';
  for (let i = 0; i <= W + 10; i += 10) far += ` L${i} ${(78 - 12 * Math.abs(Math.sin(i / 37)) - 8 * Math.abs(Math.sin(i / 17 + 1))).toFixed(1)}`;
  far += ' V160 H0Z';
  let near = 'M0 96';
  for (let i = 0; i <= W + 20; i += 16) near += ` L${i} ${(96 - 9 * Math.sin(i / 60) - 5 * Math.sin(i / 23)).toFixed(1)}`;
  near += ' V160 H0Z';
  let field = `M0 ${ground(0)}`;
  for (let i = 0; i <= W; i += 6) field += ` L${i} ${ground(i).toFixed(1)}`;
  field += ' V160 H0Z';
  let path = `M0 ${ground(0) + 3}`;
  for (let i = 0; i <= W; i += 6) path += ` L${i} ${(ground(i) + 3).toFixed(1)}`;
  const label = n > 0.4 ? C.c_d8d6ca : C.c_4e5e45;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[styles.scene, { borderRadius: radius.lg, height: w ? H * k : undefined }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('waterScreen.walk.sceneLabel', { from: formatTime(input.wakeAt), to: formatTime(input.sleepAt) })}
      testID="water-walk-scene"
    >
      {w > 0 ? (
        <>
          <Svg width={w} height={H * k} viewBox={`0 0 ${W} ${H}`}>
            <Defs>
              <LinearGradient id="wt-sk" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={top} />
                <Stop offset="1" stopColor={bottom} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={W} height={H} fill="url(#wt-sk)" />
            {n < 0.5 ? (
              <>
                <Circle cx={sunX} cy={34} r={16} fill={C.c_f7c95c} opacity={0.2} />
                <Circle cx={sunX} cy={34} r={9} fill={C.c_f7c95c} />
              </>
            ) : null}
            {CLOUDS.map(([cx, cy, sc], i) => (
              <G key={i} transform={`translate(${cx} ${cy}) scale(${sc})`} fill={mix(C.c_ffffff, C.c_59627a, n)} opacity={0.85}>
                <Ellipse cx={0} cy={0} rx={14} ry={5} />
                <Ellipse cx={-6} cy={-3} rx={7} ry={5} />
                <Ellipse cx={5} cy={-4} rx={8} ry={6} />
              </G>
            ))}
            <Path d={far} fill={land(C.c_b9ccc2, tm)} />
            <Path d={near} fill={land(C.c_a8c79a, tm)} />
            {TREES.map((f, i) => {
              const x = 22 + f * 296;
              return (
                <G key={i} transform={`translate(${x.toFixed(1)} ${(ground(x) - 5).toFixed(1)}) scale(${i % 2 ? 0.75 : 0.9})`}>
                  <Path d="M0 0V-10" stroke={land(C.c_7a5c3a, tm)} strokeWidth={2.4} strokeLinecap="round" />
                  <Circle cx={0} cy={-15} r={8} fill={land(C.c_6e9a5e, tm)} />
                  <Circle cx={-5} cy={-11} r={5.5} fill={land(C.c_5a8450, tm)} />
                  <Circle cx={5} cy={-12} r={5} fill={land(C.c_6e9a5e, tm)} />
                </G>
              );
            })}
            <Path d={field} fill={land(C.c_8db37c, tm)} />
            <Path d={path} fill="none" stroke={land(C.c_e9dfc2, tm)} strokeWidth={7} strokeLinecap="round" />
            {meals.filter((x) => x.at.getTime() >= input.wakeAt.getTime() && x.at.getTime() <= input.sleepAt.getTime()).map((x) => {
              const px = at(x.at) - 8;
              return (
                <G key={x.id} transform={`translate(${px.toFixed(1)} ${(ground(px) + 2).toFixed(1)})`}>
                  <Path d="M0 0V-16" stroke={C.c_2b2a26} strokeWidth={3.2} strokeLinecap="round" />
                  <Path d="M0 0V-16" stroke={mix(C.c_8a6a48, C.c_3a3a48, n * 0.5)} strokeWidth={1.8} strokeLinecap="round" />
                  <Rect x={-9} y={-26} width={18} height={12} rx={3} fill={mix(C.c_b9824f, C.c_5b4a4a, n * 0.5)} stroke={C.c_2b2a26} strokeWidth={1} />
                  <G transform="translate(0 -20) scale(.62)" fill="none" stroke={C.c_fff7e8} strokeWidth={1.8} strokeLinecap="round">
                    <Path d="M-5-6v4M-2.5-6v4M0-6v4M-5-2a2.5 2.5 0 0 0 5 0M-2.5 0v7M5-6c-2.2 1.2-2.6 5-.2 6.4V7" />
                  </G>
                </G>
              );
            })}
          </Svg>
          {moving ? (
            <Walker kind={m.k} k={k} wanted={gaitOf(m.k, !!m.meal)} running={live} style={[styles.person, { width: PERSON_W * k, height: PERSON_H * k, left: (wx - PERSON_W / 2) * k, top: (ground(wx) + 4 - PERSON_H) * k }]} />
          ) : (
            <View style={[styles.person, { width: PERSON_W * k, height: PERSON_H * k, left: (wx - PERSON_W / 2) * k, top: (ground(wx) + 4 - PERSON_H) * k }]} testID="water-walker">
              <Person kind={m.k} k={k} />
            </View>
          )}
          {nextMeal ? (
            <View style={[styles.mealLabel, { left: Math.min(w - 96, Math.max(0, (at(nextMeal.at) - 8) * k - 48)), top: (ground(at(nextMeal.at) - 8) + 6) * k }]}>
              <KitText size="caption" role="bodyMedium" align="center" tabular style={{ color: n > 0.4 ? C.c_e8e6da : C.c_5e4e38, fontSize: MEAL_FONT * k, lineHeight: MEAL_FONT * 1.5 * k }}>{`${t(`waterScreen.plan.meal.${nextMeal.id}`)} ${formatTime(nextMeal.at)}`}</KitText>
            </View>
          ) : null}
          <View style={styles.ends} pointerEvents="none">
            <KitText size="caption" tabular style={{ color: label, fontSize: END_FONT * k, lineHeight: END_FONT * 1.5 * k }}>{formatTime(input.wakeAt)}</KitText>
            <KitText size="caption" tabular style={{ color: label, fontSize: END_FONT * k, lineHeight: END_FONT * 1.5 * k }}>{formatTime(input.sleepAt)}</KitText>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** The walker, in Daily Log Next's colours: leans forward when jogging, bends over when out of breath, holds a bottle. */
function Person({ kind, k, gait }: { kind: WalkKind; k: number; gait?: GaitAnim }) {
  const lean = kind === 'run' ? 12 : kind === 'tired' ? 22 : kind === 'slow' ? 7 : 3;
  const hip = { x: 20, y: 40 };
  const back = legPath(STILL, -1);
  const front = legPath(STILL, 1);
  return (
    <Svg width={PERSON_W * k} height={PERSON_H * k} viewBox={`0 0 ${PERSON_W} ${PERSON_H}`}>
      <Ellipse cx={22} cy={70} rx={11} ry={2.2} fill={C.c_1e261a} opacity={0.18} />
      <AnimatedPath d={back.d} animatedProps={gait?.leg0} stroke={C.c_2b2a26} strokeWidth={6.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <AnimatedPath d={back.d} animatedProps={gait?.leg0} stroke={C.c_25304a} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <AnimatedEllipse cx={back.foot.x + 2} cy={back.foot.y + 1} animatedProps={gait?.shoe0} rx={4.5} ry={1.8} fill={C.c_f4f1e6} stroke={C.c_2b2a26} strokeWidth={0.9} />
      <AnimatedPath d={front.d} animatedProps={gait?.leg1} stroke={C.c_2b2a26} strokeWidth={6.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <AnimatedPath d={front.d} animatedProps={gait?.leg1} stroke={C.c_2f3b52} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <AnimatedEllipse cx={front.foot.x + 2} cy={front.foot.y + 1} animatedProps={gait?.shoe1} rx={4.5} ry={1.8} fill={C.c_f4f1e6} stroke={C.c_2b2a26} strokeWidth={0.9} />
      <G rotation={lean} origin={`${hip.x}, ${hip.y}`}>
        <Path d={`M${hip.x - 1} ${hip.y - 6} L${hip.x - 2} ${hip.y + 13}`} stroke={C.c_2b2a26} strokeWidth={2} fill="none" />
        <Path d="M16 22 L24 22 L25 42 L15 42 Z" fill={C.c_e3a43a} stroke={C.c_2b2a26} strokeWidth={1.1} strokeLinejoin="round" />
        <AnimatedPath d={armPath(0)} animatedProps={gait?.arm} stroke={C.c_2b2a26} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <AnimatedPath d={armPath(0)} animatedProps={gait?.arm} stroke={C.c_c68a64} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Circle cx={20} cy={13} r={7} fill={C.c_c68a64} stroke={C.c_2b2a26} strokeWidth={1.1} />
        <Path d="M13.4 12 C13 5 20 3.5 24 6 C27 7.5 27.4 10 27 12 C24 9.5 18 9 13.4 12 Z" fill={C.c_2a211c} />
        <Path d="M23 24 L27 32 L32 30" stroke={C.c_2b2a26} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M23 24 L27 32 L32 30" stroke={C.c_c68a64} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Rect x={31} y={24} width={5} height={10} rx={2} fill={C.c_eaf4f8} stroke={C.c_2b2a26} strokeWidth={0.9} />
        <Rect x={32} y={28} width={3} height={5} rx={1.2} fill={C.c_6fb3da} />
      </G>
    </Svg>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
/** The still walker (motion off): mid-stride, as Parn drew it before. */
const STILL = { swing: 7, lift: 0, sin: 1, cos: 0 };
type GaitAnim = ReturnType<typeof useGait>;

/**
 * DLN's walker loop: the gait blends toward the wanted one (walk, slow, run, tired or eating) at 4 a second, the
 * step phase runs at the blended rate, and the legs, shoes, back arm and a small bob are redrawn 24 times a second.
 * With motion off, or while the tab is away, the walker stands still mid-stride.
 */
/** The moving walker: only drawn with motion on. */
function Walker({ kind, k, wanted, running, style }: { kind: WalkKind; k: number; wanted: Gait; running: boolean; style: StyleProp<ViewStyle> }) {
  const gait = useGait(wanted, running);
  return (
    <Animated.View style={[style, gait.bob]} testID="water-walker">
      <Person kind={kind} k={k} gait={gait} />
    </Animated.View>
  );
}

function useGait(wanted: Gait, running: boolean) {
  const [first] = useState(() => gaitStart(wanted));
  const state = useSharedValue<GaitState>(first);
  const want = useSharedValue<Gait>(wanted);
  const acc = useSharedValue(0);
  const pose = useSharedValue<{ swing: number; lift: number; bob: number; arm: number; sin: number; cos: number } | null>(null);
  useEffect(() => { want.set(wanted); }, [want, wanted]);
  const frame = useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.1, (info.timeSincePreviousFrame ?? 16) / 1000);
    const s = state.get();
    gaitStep(s, want.get(), dt);
    acc.set(acc.get() + dt);
    if (acc.get() > 1 / GAIT_FPS) {
      acc.set(0);
      pose.set(gaitPose(s));
    }
  }, false);
  useEffect(() => {
    frame.setActive(running);
    if (!running) pose.set(null);
    return () => frame.setActive(false);
  }, [frame, pose, running]);
  const leg0 = useAnimatedProps(() => ({ d: legPath(pose.get() ?? STILL, -1).d }));
  const leg1 = useAnimatedProps(() => ({ d: legPath(pose.get() ?? STILL, 1).d }));
  const shoe0 = useAnimatedProps(() => { const f = legPath(pose.get() ?? STILL, -1).foot; return { cx: f.x + 2, cy: f.y + 1 }; });
  const shoe1 = useAnimatedProps(() => { const f = legPath(pose.get() ?? STILL, 1).foot; return { cx: f.x + 2, cy: f.y + 1 }; });
  const arm = useAnimatedProps(() => { const p = pose.get(); return { d: armPath(p ? -p.arm * p.sin : 0) }; });
  const bob = useAnimatedStyle(() => { const p = pose.get(); return { transform: [{ translateY: p ? -p.bob * Math.abs(p.sin) : 0 }] }; });
  return { leg0, leg1, shoe0, shoe1, arm, bob };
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
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scene: { overflow: 'hidden', width: '100%' },
  person: { position: 'absolute' },
  mealLabel: { position: 'absolute', width: 96 },
  ends: { position: 'absolute', left: 8, right: 8, bottom: 4, flexDirection: 'row', justifyContent: 'space-between' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: DOT, height: DOT },
  // The line under the status starts under its words (the dot and its gap).
  sub: { marginLeft: DOT + 8 },
  sheetBody: { gap: 12 },
  tot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8 },
  time: { width: 64 },
  rowDot: { width: DOT, height: DOT },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 },
});
