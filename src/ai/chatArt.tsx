// The pictures inside the AI page's cards, from Daily Log Next (src/features/ai/assets.svg.tsx):
// the water glass and the ring to the day's goal, the reminder clock, the pill, and the small ring mark
// beside the AI's words. Picture colours are the same in every theme, like Daily Log Next's.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C } from '../dln/design/jsPalette';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';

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
const FILL_MS = 1300;

/** The water glass: water rises to `level` (0 to 1) of the day's goal. */
export function Glass({ level, from }: { level: number; from: number }) {
  const moving = useMotionEnabled();
  const y = (v: number) => 70 - 62 * Math.max(0, Math.min(1, v));
  const top = useSharedValue(moving ? y(from) + 8 : y(level));
  useEffect(() => {
    top.set(moving ? withTiming(y(level), { duration: FILL_MS, easing: Easing.out(Easing.cubic) }) : y(level));
  }, [level, moving, top]);
  const props = useAnimatedProps(() => ({ transform: [{ translateY: top.get() }] }));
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
          <Path d="M0 4 Q10 -2 20 4 T40 4 T60 4 T80 4 T100 4 V90 H0z" fill="url(#chatWater)" />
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
    dash.set(moving ? withTiming(off(to), { duration: FILL_MS, easing: Easing.out(Easing.cubic) }) : off(to));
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

/** A reminder's clock with its hands at the time. */
export function ReminderClock({ time }: { time: string }) {
  const { colors } = useTheme();
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  const h = m ? Number(m[1]) : 9;
  const mi = m ? Number(m[2]) : 0;
  const ha = (h % 12) * 30 + mi * 0.5;
  const ma = mi * 6;
  return (
    <Svg width={78} height={78} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={45} fill={C.c_ff8a7a} fillOpacity={0.1} stroke={C.c_ff8a7a} strokeOpacity={0.55} strokeWidth={2.5} />
      {Array.from({ length: 12 }, (_, i) => (
        <Line key={i} x1={50} y1={10} x2={50} y2={i % 3 ? 14 : 17} stroke={C.c_a0aab9} strokeOpacity={0.6} strokeWidth={i % 3 ? 1.5 : 2.5} rotation={i * 30} origin="50, 50" />
      ))}
      <Line x1={50} y1={50} x2={50} y2={29} stroke={colors.text} strokeWidth={4.5} strokeLinecap="round" rotation={ha} origin="50, 50" />
      <Line x1={50} y1={50} x2={50} y2={18} stroke={C.c_ff8a7a} strokeWidth={3} strokeLinecap="round" rotation={ma} origin="50, 50" />
      <Circle cx={50} cy={50} r={4} fill={colors.text} />
    </Svg>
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

const styles = StyleSheet.create({ mark: { width: MARK, height: MARK } });
