import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Button, Card, Glimmer, KitText, Tappable } from '../components/kit';
import { Check, type Icon } from '../components/kit/icons';
import { size as kitSize } from '../theme/tokens';
import { formatTime } from '../lib/water';
import { bottleState, FINISH_CHOICES, type FinishChoice, type OpenBottle } from '../logic/bottle';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { canUndoBottle, type BottleData } from './bottleStore';
import { bottleStepWords } from './bottleWords';
import { spanText } from './words';

const SHAPE = 'M12 2h10v6l5 5v47a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V13l5-5z';
const MIN = 60_000;
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** Daily Log's little bottle: water drops as the sips are done (380 ms, DLN .bp-fill). */
export function BottleArt({ left }: { left: number }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const h = 50 * Math.max(0, Math.min(1, left));
  const level = useSharedValue(h);
  useEffect(() => { level.set(moving ? withTiming(h, { duration: motion.slow, easing: motion.ease }) : h); }, [h, level, moving]);
  const fill = useAnimatedProps(() => ({ y: 60 - level.get(), height: level.get() + 4 }));
  return (
    <Svg width={34} height={64} viewBox="0 0 34 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs><ClipPath id="bottleClip"><Path d={SHAPE} /></ClipPath></Defs>
      <G clipPath="url(#bottleClip)">
        <Rect x={0} y={0} width={34} height={64} fill={colors.waterSoft} />
        <AnimatedRect x={0} y={60 - h} width={34} height={h + 4} animatedProps={fill} fill={colors.water} />
      </G>
      <Path d={SHAPE} fill="none" stroke={colors.text} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

const BIG_BODY = 'M58 18 L82 18 L82 48 C82 70 118 78 118 108 L118 270 Q118 288 100 288 L40 288 Q22 288 22 270 L22 108 C22 78 58 70 58 48 Z';
/** DLN BigBottle's two waves, moved by (x, y): the back one 0.8 opaque in the soft colour, the front one in water. */
function backWave(x: number, y: number) {
  'worklet';
  return `M${-140 + x} ${y} q35 -8 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 V${320 + y} H${-140 + x}Z`;
}
function frontWave(x: number, y: number) {
  'worklet';
  return `M${-140 + x} ${4 + y} q35 8 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 V${320 + y} H${-140 + x}Z`;
}
/** DLN bb-drift: the front wave moves 140 px in 3 s, the back one in 4.6 s the other way; the level drains over 1 s. */
const BB = { front: 3000, back: 4600, drift: 140, drain: 1000 } as const;

/** Marks on the big bottle: one every 100 ml, a number every 200 ml. */
export function bottleMarks(size: number): { ml: number; long: boolean }[] {
  const out: { ml: number; long: boolean }[] = [];
  for (let m = 100; m < size; m += 100) out.push({ ml: m, long: (m / 100) % 2 === 0 });
  return out;
}

/** Daily Log Next PR 41: the big bottle on the bottle plan card. The water drains as you drink, under two slow waves. `left` is 0 to 1. */
export function BigBottle({ left, size }: { left: number; size: number }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const f = Math.max(0, Math.min(1, left));
  const y = 288 - f * 218;
  const level = useSharedValue(y);
  const front = useSharedValue(0);
  const back = useSharedValue(-BB.drift);
  useEffect(() => { level.set(moving ? withTiming(y, { duration: BB.drain, easing: motion.ease }) : y); }, [level, moving, y]);
  useEffect(() => {
    if (!moving) { cancelAnimation(front); cancelAnimation(back); front.set(0); back.set(-BB.drift); return undefined; }
    front.set(0);
    back.set(-BB.drift);
    front.set(withRepeat(withTiming(-BB.drift, { duration: BB.front, easing: Easing.linear }), -1, false));
    back.set(withRepeat(withTiming(0, { duration: BB.back, easing: Easing.linear }), -1, false));
    return () => { cancelAnimation(front); cancelAnimation(back); };
  }, [back, front, moving]);
  const w2 = useAnimatedProps(() => ({ d: backWave(back.get(), level.get()) }));
  const w1 = useAnimatedProps(() => ({ d: frontWave(front.get(), level.get()) }));
  return (
    <Svg width={112} height={206} viewBox="-6 0 170 300" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="bottle-big">
      <Defs><ClipPath id="bigBottleClip"><Path d={BIG_BODY} /></ClipPath></Defs>
      <Rect x={22} y={60} width={96} height={228} clipPath="url(#bigBottleClip)" fill={colors.waterSoft} opacity={0.35} />
      <G clipPath="url(#bigBottleClip)">
        <AnimatedPath d={backWave(-BB.drift, y)} animatedProps={w2} fill={colors.waterSoft} opacity={0.8} />
        <AnimatedPath d={frontWave(0, y)} animatedProps={w1} fill={colors.water} />
      </G>
      <Path d={BIG_BODY} fill="none" stroke={colors.text2} strokeWidth={3} strokeLinejoin="round" />
      <Rect x={52} y={4} width={36} height={14} rx={4} fill={colors.text2} />
      {bottleMarks(size).map((m) => {
        const my = 288 - (m.ml / size) * 218;
        return (
          <G key={m.ml}>
            <Line x1={122} x2={m.long ? 134 : 128} y1={my} y2={my} stroke={colors.text3} strokeWidth={2} />
            {m.long ? <SvgText x={137} y={my + 4} fontSize={11} fill={colors.text3}>{String(m.ml)}</SvgText> : null}
          </G>
        );
      })}
    </Svg>
  );
}

/** DLN BottleIcon: the bottle strip's icon, drawn like the kit's line icons. */
const BottleIcon: Icon = ({ size = 22, color }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M10 2h4" />
    <Path d="M9 6h6" />
    <Path d="M8.5 6A2.5 2.5 0 0 0 6 8.5V20a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8.5A2.5 2.5 0 0 0 15.5 6" />
    <Path d="M6 12h12" />
  </Svg>
);

type Props = {
  bottle: BottleData;
  day: string;
  now: Date;
  onSetup: () => void;
  onStart: () => void;
  /** Logs this much water: what is left to reach the step's mark. */
  onDone: (ml: number) => void;
  onFinishIn: (open: OpenBottle, choice: FinishChoice) => void;
  onFinish: () => void;
  onUndo: () => void;
  /** "Drank it" held down: change the amount (gets the step's planned ml). */
  onHoldDone?: (ml: number) => void;
  /** All sips done: finish this bottle and start a new one. */
  onStartNew?: () => void;
  /** A set bottle that is not open: change its size. */
  onChangeSize?: () => void;
  /** Why the plan moved (a urine log), shown under a catch-up step as in DLN. */
  why?: string | null;
};

/**
 * The water bottle, from Daily Log Next: a bottle row (Set up, Start or Finish) and, while a bottle is open, the
 * bottle plan card with the big bottle, the step to drink to, "Drank it" and "Finish in". Each step logs its
 * water, and Finish logs whatever is still missing. Home and the widget show the same next step.
 */
export function BottleCard(props: Props) {
  return (
    <View style={styles.col} testID="water-bottle">
      <BottleRow {...props} />
      {props.bottle.open ? <BottlePlan {...props} open={props.bottle.open} /> : null}
    </View>
  );
}

/** DLN BottleStrip: a list-row card with one secondary button, and the undo line above it after a log. */
export function BottleRow({ bottle, day, now, onSetup, onStart, onFinish, onUndo, onChangeSize }: Props) {
  const { t, i18n } = useTranslation();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const t0 = now.getTime();
  const { size, open, last } = bottle;
  const undo = !open && canUndoBottle(last, day, t0) ? (
    <View style={styles.undo} accessibilityLiveRegion="polite">
      <KitText size="label" tone="text2">{t('waterScreen.bottle.logged', { ml: fmt(last.ml), count: last.parts })}</KitText>
      <Button small variant="ghost" label={t('water.undo')} onPress={onUndo} testID="bottle-undo" />
    </View>
  ) : null;
  const row = open
    ? { title: t('waterScreen.bottle.openTitle', { ml: fmt(open.size) }), sub: t('waterScreen.bottleRow.since', { time: formatTime(new Date(open.start)), span: spanText(t, t0 - open.start) }), button: t('waterScreen.bottle.finish'), act: onFinish, id: 'bottle-finish', press: onFinish }
    : size
      ? { title: t('waterScreen.bottle.sized', { ml: fmt(size) }), sub: t('waterScreen.bottle.startHelp'), button: t('waterScreen.bottle.start'), act: onStart, id: 'bottle-start', press: onChangeSize }
      : { title: t('waterScreen.bottle.track'), sub: t('waterScreen.bottle.trackHelp'), button: t('waterScreen.bottle.setup'), act: onSetup, id: 'bottle-setup', press: undefined };
  return (
    <>
      {undo}
      <StripRow
        title={row.title}
        sub={row.sub}
        live={!!open}
        onPress={row.press}
        right={<Button variant="secondary" label={row.button} onPress={row.act} testID={row.id} />}
      />
    </>
  );
}

/**
 * DLN .ds-row-card.wr-row: the bottle icon in a round badge (water on soft water while a bottle is open), the title and
 * its line, and one secondary button. No arrow: the row itself opens Finish (open) or the size (set, not started).
 */
function StripRow({ title, sub, live, onPress, right }: { title: string; sub: string; live: boolean; onPress?: () => void; right: ReactNode }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const content = (
    <>
      <View style={[styles.badge, { backgroundColor: live ? colors.waterSoft : colors.surface2, borderRadius: radius.pill }]}>
        <BottleIcon size={kitSize.iconMd} color={live ? colors.water : colors.text2} />
      </View>
      <View style={styles.rowMain}>
        <KitText role="bodyBold">{title}</KitText>
        <KitText size="label" tone="text2">{sub}</KitText>
      </View>
      {right}
    </>
  );
  const box = [styles.strip, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)];
  if (!onPress) return <View style={box} testID="bottle-row">{content}</View>;
  return <Tappable label={`${title}, ${sub}`} onPress={onPress} pressedStyle={{ backgroundColor: colors.surface2 }} style={box} testID="bottle-row">{content}</Tappable>;
}

/** DLN BottlePace: the bottle plan card while a bottle is open. */
function BottlePlan({ bottle, now, open, onDone, onHoldDone, onFinishIn, onStartNew, why }: Props & { open: OpenBottle }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const [burst, setBurst] = useState<{ id: number; x: number; y: number } | null>(null);
  const [btn, setBtn] = useState({ w: 0, h: 0 });
  const t0 = now.getTime();
  const s = bottleState(open, t0, bottle.loggedMl);
  const span = Math.round((open.by - open.start) / MIN);
  const pick: FinishChoice = open.byAuto ? 'plan' : (FINISH_CHOICES.find((c) => c === span) ?? 'plan');
  const words = bottleStepWords(t, fmt, open, s, t0);
  const doneCount = s.steps.filter((x) => x.done).length;
  const drank = () => {
    if (!words) return;
    onDone(s.targetMl);
    setBurst((b) => ({ id: (b?.id ?? 0) + 1, x: btn.w / 2, y: btn.h / 2 }));
  };
  return (
    <Card testID="bottle-plan">
      <View style={styles.top} accessibilityLabel={t('waterScreen.bottlePlan.label')}>
        <BigBottle left={s.leftMl / (open.size || 1)} size={open.size} />
        <View style={styles.side} accessibilityLiveRegion="polite">
          <View style={styles.left} accessible accessibilityLabel={t('waterScreen.bottle.leftOf', { left: fmt(s.leftMl), size: fmt(open.size) })}>
            <KitText size="heading" role="display" tabular>{fmt(s.leftMl)}</KitText>
            <KitText size="label" tone="text2">{t('waterScreen.bottlePlan.leftMl')}</KitText>
            <KitText size="label" tone="text3">{t('waterScreen.bottlePlan.ofSize', { size: fmt(open.size) })}</KitText>
          </View>
          {!words ? (
            <View style={styles.main}>
              <KitText size="caption" role="bodySemi" tone="text2">{t('waterScreen.bottlePlan.label')}</KitText>
              {s.stopsEarly && !s.finished ? (
                <>
                  <KitText size="subhead" role="display">{t('waterScreen.bottle.enoughToday')}</KitText>
                  <KitText size="label" tone="text2">{t('waterScreen.bottle.enoughTodayHelp')}</KitText>
                </>
              ) : (
                <>
                  <KitText size="subhead" role="display">{t('waterScreen.bottle.allDone')}</KitText>
                  <KitText size="label" tone="text2">{t('waterScreen.bottlePlan.allDone')}</KitText>
                </>
              )}
              {(!s.stopsEarly || s.finished) && onStartNew ? <Button small variant="secondary" label={t('waterScreen.bottle.startNew')} onPress={onStartNew} testID="bottle-start-new" /> : null}
            </View>
          ) : (
            <>
              <View style={styles.main}>
                <KitText size="caption" role="bodySemi" tone="text2">{words.label}</KitText>
                <KitText size="subhead" role="display" tabular>{words.title}</KitText>
                <KitText size="label" tone="text2" tabular>{words.sub}</KitText>
                {words.catchUp && why ? <KitText size="caption" tone="text3">{why}</KitText> : null}
              </View>
              <View style={styles.go} onLayout={(e: LayoutChangeEvent) => setBtn({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
                {words.due && btn.w > 0 ? <DuePulse w={btn.w} h={btn.h} /> : null}
                {/* DLN .wr-pace-go: fills the side column; while due it turns the soft theme colour (.due). */}
                <Tappable
                  label={t('waterScreen.drankIt')}
                  hint={t('waterScreen.bottle.holdHint', { ml: s.targetMl })}
                  onPress={drank}
                  onLongPress={onHoldDone ? () => onHoldDone(s.targetMl) : undefined}
                  pressedStyle={{ backgroundColor: words.due ? colors.accentSoft : colors.surfacePress }}
                  style={[styles.goBtn, { backgroundColor: words.due ? colors.accentSoft : colors.surface2, borderRadius: radius.pill }]}
                  testID="bottle-done"
                >
                  <KitText role="bodyBold" tone={words.due ? 'accent' : 'text'} align="center">{t('waterScreen.drankIt')}</KitText>
                </Tappable>
                {burst ? <Glimmer key={burst.id} x={burst.x} y={burst.y} n={10} spread={40} onDone={() => setBurst(null)} /> : null}
              </View>
            </>
          )}
        </View>
      </View>
      <View style={styles.dots} accessible accessibilityLabel={t('waterScreen.bottle.stepsLabel', { done: doneCount, total: s.steps.length })}>
        {s.steps.map((x) => (
          <Dot key={x.i} color={x.done ? colors.water : x.at <= t0 + MIN ? colors.warn : colors.surface2} />
        ))}
      </View>
      {words ? (
        // DLN .wr-pace-by: one row that scrolls sideways; the picked chip is the soft theme colour with a theme border.
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.finishIn} accessibilityRole="radiogroup" accessibilityLabel={t('waterScreen.bottle.finishIn')} testID="bottle-finish-in">
          <KitText size="caption" tone="text2">{t('waterScreen.bottle.finishIn')}</KitText>
          {FINISH_CHOICES.map((c) => (
            <ByChip key={String(c)} on={c === pick} label={c === 'plan' ? t('waterScreen.bottle.byPlan') : t('waterScreen.bottle.byHours', { h: fmt(c / 60) })} onPress={() => { if (c !== pick) onFinishIn(open, c); }} testID={`bottle-by-${c}`} />
          ))}
        </ScrollView>
      ) : null}
    </Card>
  );
}

/** One "Finish in" choice. Picked: soft theme colour, theme border and a check (so it never relies on colour alone). */
function ByChip({ on, label, onPress, testID }: { on: boolean; label: string; onPress: () => void; testID: string }) {
  const { colors, radius } = useTheme();
  return (
    <Tappable label={label} role="radio" state={{ checked: on }} hapticKind="tap" onPress={onPress} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.byChip, { borderRadius: radius.pill, backgroundColor: on ? colors.accentSoft : colors.surface2, borderColor: on ? colors.accent : 'transparent' }]} testID={testID}>
      {on ? <Check size={kitSize.iconSm} color={colors.accent} /> : null}
      <KitText size="label" role="bodySemi" tone={on ? 'accent' : 'text'} tabular>{label}</KitText>
    </Tappable>
  );
}

/** A pace dot: its colour fades in 220 ms when a step is reached or comes due (DLN .wr-pace-dots i). */
function Dot({ color }: { color: string }) {
  const { radius } = useTheme();
  const moving = useMotionEnabled();
  const c = useSharedValue(color);
  useEffect(() => { c.set(moving ? withTiming(color, { duration: motion.base, easing: motion.ease }) : color); }, [c, color, moving]);
  const style = useAnimatedStyle(() => ({ backgroundColor: c.get() }));
  return <Animated.View style={[styles.dot, { borderRadius: radius.pill }, style]} />;
}

/** DLN wr-due: while the step is due, a soft ring grows out of "Drank it" and fades, every 1.8 s. Still with motion off. */
function DuePulse({ w, h }: { w: number; h: number }) {
  const { colors, radius } = useTheme();
  const moving = useMotionEnabled();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!moving) { cancelAnimation(p); p.set(0); return undefined; }
    p.set(withRepeat(withTiming(1, { duration: DUE_MS, easing: motion.ease }), -1, false));
    return () => cancelAnimation(p);
  }, [moving, p]);
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return { opacity: moving ? 1 - v : 0, transform: [{ scaleX: 1 + (DUE_RING * 2 * v) / w }, { scaleY: 1 + (DUE_RING * 2 * v) / h }] };
  });
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.accentSoft, borderRadius: radius.pill }, style]} />;
}
const DUE_MS = 1800;
/** The ring grows 12 px out (--sp-3). */
const DUE_RING = 12;

const styles = StyleSheet.create({
  col: { gap: 8 },
  undo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  side: { flex: 1, gap: 12, minWidth: 0 },
  left: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 4 },
  main: { gap: 4 },
  go: { alignSelf: 'stretch' },
  goBtn: { minHeight: kitSize.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: kitSize.tap + 24, paddingVertical: 12, paddingHorizontal: 16 },
  badge: { width: kitSize.tap, height: kitSize.tap, alignItems: 'center', justifyContent: 'center' },
  rowMain: { flex: 1, minWidth: 0 },
  byChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: kitSize.tap, paddingHorizontal: 16, borderWidth: 1 },
  dots: { flexDirection: 'row', gap: 4, marginTop: 12 },
  dot: { flex: 1, height: 8 },
  finishIn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 },
});
