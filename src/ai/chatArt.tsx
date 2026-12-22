// The pictures inside the AI page's cards, from Daily Log Next (src/features/ai/assets.svg.tsx):
// the water glass and the ring to the day's goal, the reminder clock, the pill, and the small ring mark
// beside the AI's words. Picture colours are the same in every theme, like Daily Log Next's.
// Their motion is Daily Log Next's (ai.css): the water rises and waves, the clock hands turn to the time, the pill
// tumbles in, the bell rings, a to-do drops in, meal chips pop and plan steps slide in along their line. Each plays
// once, when the card first shows; with reduced motion or battery saver each shows its end frame.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { KitText } from '../components/kit';
import { C } from '../dln/design/jsPalette';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';

/** Card dot colour by kind (Daily Log Next's COL). */
export const CARD_COL: Record<string, string> = {
  water: C.c_5bb8ff,
  food: C.c_ffb35c,
  todo: C.c_9d8cff,
  reminder: C.c_ff8a7a,
  supplement: C.c_4fd1a5,
  activity: C.c_4fd1a5,
  sleep: C.c_9d8cff,
  feel: C.c_ff8a7a,
  note: C.c_c9cbd1,
  entry: C.c_c9cbd1,
  change: C.c_c9cbd1,
};

const GLASS = 'M7 5h46l-5 67a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z';
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedLine = Animated.createAnimatedComponent(Line);
/** .v3-liq and .v3-p: 1.3 s ease-out. */
const FILL_MS = 1300;
/** r2Wave: the water's top slides one wave (40 px) in 2.4 s, on a loop. */
const WAVE_MS = 2400;
const WAVE_PX = 40;
/** .v3-clock hands: 1.2 s ease-out. */
const CLOCK_MS = 1200;
/** r2Tumble: 900 ms ease-spring. */
const PILL_MS = 900;
/** r2Ring: 1 s, after 0.8 s. */
const BELL_MS = 1000;
const BELL_DELAY_MS = 800;
/** r2Drop: 700 ms ease-spring. */
const DROP_MS = 700;
/** r2Pop2 on meal chips: 420 ms ease-spring, 0.12 s then 0.08 s apart. */
const CHIP_MS = 420;
const chipDelay = (i: number) => 120 + i * 80;
/** r2Grow on the plan line: 1.4 s ease-out. r2Slide on each step: 450 ms ease-out, 0.2 s then 0.14 s apart. */
const LINE_MS = 1400;
const STEP_MS = 450;
const stepDelay = (i: number) => 200 + i * 140;

/** The water glass: water rises to `level` (0 to 1) of the day's goal, and its top waves. */
export function Glass({ level, from }: { level: number; from: number }) {
  const moving = useMotionEnabled();
  const y = (v: number) => 70 - 62 * Math.max(0, Math.min(1, v));
  const top = useSharedValue(moving ? y(from) + 8 : y(level));
  const wave = useSharedValue(0);
  useEffect(() => {
    top.set(moving ? withTiming(y(level), { duration: FILL_MS, easing: motion.ease }) : y(level));
  }, [level, moving, top]);
  useEffect(() => {
    if (!moving) {
      wave.set(0);
      return;
    }
    wave.set(withRepeat(withTiming(-WAVE_PX, { duration: WAVE_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(wave);
  }, [moving, wave]);
  const props = useAnimatedProps(() => ({ transform: [{ translateY: top.get() }] }));
  const waveProps = useAnimatedProps(() => ({ transform: [{ translateX: wave.get() }] }));
  return (
    <Svg width={54} height={72} viewBox="0 0 60 80">
      <Defs>
        <ClipPath id="chatGlass">
          <Path d={GLASS} />
        </ClipPath>
        <LinearGradient id="chatWater" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.c_9ad6ff} />
          <Stop offset="1" stopColor={C.c_2f7fe0} />
        </LinearGradient>
      </Defs>
      <G clipPath="url(#chatGlass)">
        <AnimatedG animatedProps={props}>
          <AnimatedG animatedProps={waveProps}>
            <Path d="M0 4 Q10 -2 20 4 T40 4 T60 4 T80 4 T100 4 V90 H0z" fill="url(#chatWater)" />
          </AnimatedG>
        </AnimatedG>
      </G>
      <Path d={GLASS} fill="none" stroke={C.c_a0aab9} strokeOpacity={0.55} strokeWidth={2} />
    </Svg>
  );
}

const RING_R = 27;
const RING_C = 2 * Math.PI * RING_R;

/** The ring to the day's goal; it fills from `from` to `to` (0 to 1). */
export function GoalRing({ from, to }: { from: number; to: number }) {
  const moving = useMotionEnabled();
  const off = (v: number) => RING_C * (1 - Math.max(0, Math.min(1, v)));
  const dash = useSharedValue(moving ? off(from) : off(to));
  useEffect(() => {
    dash.set(moving ? withTiming(off(to), { duration: FILL_MS, easing: motion.ease }) : off(to));
  }, [to, moving, dash]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: dash.get() }));
  return (
    <Svg width={66} height={66} viewBox="0 0 66 66">
      <G rotation={-90} origin="33, 33">
        <Circle cx={33} cy={33} r={RING_R} fill="none" stroke={C.c_96a0af} strokeOpacity={0.18} strokeWidth={6} />
        <AnimatedCircle cx={33} cy={33} r={RING_R} fill="none" stroke={C.c_5bb8ff} strokeWidth={6} strokeLinecap="round" strokeDasharray={RING_C.toFixed(1)} animatedProps={props} />
      </G>
    </Svg>
  );
}

/** One clock hand from the middle, `len` long, pointing at `deg` (0 is 12 o'clock). */
function hand(deg: number, len: number) {
  'worklet';
  const r = (deg * Math.PI) / 180;
  return { x2: 50 + len * Math.sin(r), y2: 50 - len * Math.cos(r) };
}

/** A reminder's clock; its hands turn from 12 to the time when the card first shows. */
export function ReminderClock({ time, play = false }: { time: string; play?: boolean }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  const h = m ? Number(m[1]) : 9;
  const mi = m ? Number(m[2]) : 0;
  const ha = (h % 12) * 30 + mi * 0.5;
  const ma = mi * 6;
  const [turn] = useState(play && moving);
  const k = useSharedValue(turn ? 0 : 1);
  useEffect(() => {
    if (!turn) return;
    k.set(withTiming(1, { duration: CLOCK_MS, easing: motion.ease }));
    return () => cancelAnimation(k);
  }, [k, turn]);
  const hourProps = useAnimatedProps(() => hand(ha * k.get(), 21));
  const minProps = useAnimatedProps(() => hand(ma * k.get(), 32));
  const hEnd = hand(ha, 21);
  const mEnd = hand(ma, 32);
  return (
    <Svg width={78} height={78} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={45} fill={C.c_ff8a7a} fillOpacity={0.1} stroke={C.c_ff8a7a} strokeOpacity={0.55} strokeWidth={2.5} />
      {Array.from({ length: 12 }, (_, i) => (
        <Line key={i} x1={50} y1={10} x2={50} y2={i % 3 ? 14 : 17} stroke={C.c_a0aab9} strokeOpacity={0.6} strokeWidth={i % 3 ? 1.5 : 2.5} rotation={i * 30} origin="50, 50" />
      ))}
      <AnimatedLine x1={50} y1={50} x2={hEnd.x2} y2={hEnd.y2} stroke={colors.text} strokeWidth={4.5} strokeLinecap="round" animatedProps={hourProps} />
      <AnimatedLine x1={50} y1={50} x2={mEnd.x2} y2={mEnd.y2} stroke={C.c_ff8a7a} strokeWidth={3} strokeLinecap="round" animatedProps={minProps} />
      <Circle cx={50} cy={50} r={4} fill={colors.text} />
    </Svg>
  );
}

/** One play-once value from 0 to 1, or 1 at once with no motion. The choice is made when the card first shows. */
function useOnce(play: boolean, ms: number, easing: typeof motion.ease, delay = 0) {
  const moving = useMotionEnabled();
  const [run] = useState(play && moving);
  const k = useSharedValue(run ? 0 : 1);
  useEffect(() => {
    if (!run) return;
    k.set(withDelay(delay, withTiming(1, { duration: ms, easing })));
    return () => cancelAnimation(k);
  }, [delay, easing, k, ms, run]);
  return k;
}

/** The pill tumbles in: from turned back, small and see-through, to rest (r2Tumble). */
export function PillTumble({ play, children }: { play: boolean; children: ReactNode }) {
  const k = useOnce(play, PILL_MS, motion.easeSpring);
  // The pill is drawn turned -35°; it starts at -140°, so the box turns from -105° to 0.
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, k.get()), transform: [{ rotate: `${-105 * (1 - k.get())}deg` }, { scale: 0.4 + 0.6 * k.get() }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** The bell beside a reminder's time rings once, from its top (r2Ring: 18°, -14°, 9°, -5°, rest). */
export function BellRing({ play, children }: { play: boolean; children: ReactNode }) {
  const moving = useMotionEnabled();
  const [run] = useState(play && moving);
  const r = useSharedValue(0);
  useEffect(() => {
    if (!run) return;
    const step = BELL_MS / 5;
    const to = (v: number) => withTiming(v, { duration: step, easing: Easing.linear });
    r.set(withDelay(BELL_DELAY_MS, withSequence(to(18), to(-14), to(9), to(-5), to(0))));
    return () => cancelAnimation(r);
  }, [r, run]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.get()}deg` }] }));
  return <Animated.View style={[{ transformOrigin: 'top' }, st]}>{children}</Animated.View>;
}

/** A to-do drops in from above (r2Drop: 32 px up, scale 0.96, see-through). */
export function TodoDrop({ play, children, style }: { play: boolean; children: ReactNode; style?: object }) {
  const k = useOnce(play, DROP_MS, motion.easeSpring);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, k.get()), transform: [{ translateY: -32 * (1 - k.get()) }, { scale: 0.96 + 0.04 * k.get() }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A meal chip pops in (r2Pop2: from scale 0.6 and see-through), each a little after the one before. */
export function ChipPop({ play, i, children }: { play: boolean; i: number; children: ReactNode }) {
  const k = useOnce(play, CHIP_MS, motion.easeSpring, chipDelay(i));
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, k.get()), transform: [{ scale: 0.6 + 0.4 * k.get() }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

function Step({ play, i, text, color }: { play: boolean; i: number; text: string; color: string }) {
  const { colors, radius } = useTheme();
  const k = useOnce(play, STEP_MS, motion.ease, stepDelay(i));
  const st = useAnimatedStyle(() => ({ opacity: k.get(), transform: [{ translateX: -8 * (1 - k.get()) }] }));
  return (
    <Animated.View style={[styles.step, st]}>
      <View style={[styles.stepDot, { borderColor: color, backgroundColor: colors.surface, borderRadius: radius.pill }]} />
      <KitText size="subhead" style={styles.stepText}>{text}</KitText>
    </Animated.View>
  );
}

/** A plan's steps on a timeline: the line grows down from the top, then each step slides in. */
export function PlanSteps({ steps, play, color }: { steps: string[]; play: boolean; color: string }) {
  const { radius } = useTheme();
  const k = useOnce(play, LINE_MS, motion.ease);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleY: k.get() }] }));
  return (
    <View style={styles.steps} accessibilityRole="list" testID="chat-plan-steps">
      <Animated.View style={[styles.stepLine, { backgroundColor: color, borderRadius: radius.pill, transformOrigin: 'top' }, line]} />
      {steps.map((x, i) => <Step key={i} i={i} text={x} play={play} color={color} />)}
    </View>
  );
}

/** The pill on a medicine card. */
export function PillArt() {
  return (
    <Svg width={46} height={46} viewBox="0 0 64 64">
      <G rotation={-35} origin="32, 32">
        <Rect x={8} y={22} width={48} height={20} rx={10} fill={C.c_e8fff6} />
        <Path d="M32 22h14a10 10 0 0 1 0 20H32z" fill={C.c_4fd1a5} />
        <Rect x={13} y={25} width={13} height={4} rx={2} fill={C.c_ffffff} />
      </G>
    </Svg>
  );
}

const MARK = 24;
const SPIN_MS = 6000;
const THINK_MS = 1100;

/** The small colour ring beside the AI's words; it turns fast while the AI thinks. */
export function RingMark({ thinking }: { thinking?: boolean }) {
  const moving = useMotionEnabled();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!moving) return;
    turn.set(0);
    turn.set(withRepeat(withTiming(360, { duration: thinking ? THINK_MS : SPIN_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [moving, thinking, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, spin]}>
        <Svg width={MARK} height={MARK} viewBox="0 0 24 24">
          <Defs>
            <LinearGradient id="chatRing" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={C.c_7ee0c3} />
              <Stop offset="0.35" stopColor={C.c_6aa8ff} />
              <Stop offset="0.65" stopColor={C.c_c48bff} />
              <Stop offset="1" stopColor={C.c_ffb36b} />
            </LinearGradient>
          </Defs>
          <Circle cx={12} cy={12} r={10} fill="none" stroke="url(#chatRing)" strokeWidth={3} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: MARK, height: MARK },
  steps: { marginTop: 12, marginBottom: 4, paddingLeft: 24 },
  stepLine: { position: 'absolute', left: 4, top: 12, bottom: 12, width: 2, opacity: 0.5 },
  step: { paddingVertical: 8 },
  stepDot: { position: 'absolute', left: -24, top: 12, width: 12, height: 12, borderWidth: 2 },
  stepText: { flexShrink: 1 },
});
