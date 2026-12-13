import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable } from '../components/kit';
import { C } from '../dln/design/jsPalette';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { CRAB_BOOT_QUIET_MS, CRAB_BUBBLE_MS, CRAB_HAPPY_MS, crabMood, type CrabMood } from './crab';

type Props = {
  total: number;
  goal: number;
  wakeAt: Date | null;
  sleepAt: Date | null;
  behind: boolean;
  next: { at: Date; ml: number; now: boolean } | null;
};

const W = 58;
const H = 46;
/** The crab's own colours, from Daily Log Next's .pal styles; the same in every theme there too. */
const BODY = C.c_c98a5e;
const STALK = C.c_a66f49;
const EYE_LINE = C.c_5b4636;
const INK = C.c_2c2622;
const EYE = C.c_ffffff;

/**
 * Daily Log Next's crab pal on the tank: asleep at night, dancing when the goal is reached, happy for a few seconds
 * after a sip, sleepy when you are behind. Tap it and it hops and says how the day is going.
 */
export function Crab({ total, goal, wakeAt, sleepAt, behind, next }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const moving = useMotionEnabled();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const [happyUntil, setHappyUntil] = useState(0);
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const last = useRef<number | null>(null);
  const [bootAt] = useState(() => Date.now());
  const hop = useSharedValue(0);
  useEffect(() => {
    if (last.current !== null && total > last.current && Date.now() - bootAt > CRAB_BOOT_QUIET_MS) setHappyUntil(Date.now() + CRAB_HAPPY_MS);
    last.current = total;
  }, [total, bootAt]);
  useEffect(() => {
    if (happyUntil <= Date.now()) return;
    const id = setTimeout(() => setHappyUntil(0), happyUntil - Date.now());
    return () => clearTimeout(id);
  }, [happyUntil]);
  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), CRAB_BUBBLE_MS);
    return () => clearTimeout(id);
  }, [say]);
  const mood = crabMood({ now: new Date(), total, goal, wakeAt, sleepAt, behind, happyUntil });
  const nx = next ? (next.now ? t('waterScreen.crab.nextNow', { ml: fmt(next.ml) }) : t('waterScreen.crab.nextAt', { ml: fmt(next.ml), time: formatTime(next.at) })) : '';
  const line =
    mood === 'asleep' ? t('waterScreen.crab.asleep')
      : mood === 'party' ? t('waterScreen.crab.party', { ml: fmt(total) })
        : mood === 'happy' ? t('waterScreen.crab.happy')
          : mood === 'sleepy' ? (nx ? t('waterScreen.crab.sleepyNext', { next: nx }) : t('waterScreen.crab.sleepy'))
            : nx ? t('waterScreen.crab.okNext', { ml: fmt(total), next: nx }) : t('waterScreen.crab.ok', { ml: fmt(total), left: fmt(Math.max(0, goal - total)) });
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: hop.get() }] }));
  const tap = () => {
    setSay((s) => ({ text: line, n: (s?.n ?? 0) + 1 }));
    if (moving) hop.set(withSequence(withTiming(-6, { duration: motion.fast, easing: motion.ease }), withSpring(0, motion.spring)));
  };
  return (
    <>
      <Tappable label={t('waterScreen.crab.label', { line })} onPress={tap} pressScale={1} style={styles.pal} testID="water-crab">
        <Animated.View style={hopStyle}>
          <CrabPicture mood={mood} />
        </Animated.View>
      </Tappable>
      {say ? (
        <Animated.View key={say.n} entering={moving ? FadeIn.duration(motion.fast) : undefined} exiting={moving ? FadeOut.duration(motion.fast) : undefined} style={[styles.say, { backgroundColor: colors.surface, borderRadius: radius.md }, theme.shadow(2)]} pointerEvents="none" accessibilityLiveRegion="polite">
          <KitText size="label" role="bodySemi">{say.text}</KitText>
        </Animated.View>
      ) : null}
    </>
  );
}

function CrabPicture({ mood }: { mood: CrabMood }) {
  const joy = mood === 'happy' || mood === 'party';
  const claw = joy ? 28 : mood === 'sleepy' ? -22 : 0;
  return (
    <Svg width={W} height={H} viewBox="0 0 60 46">
      <Path d="M18 34 L11 40 M20 37 L15 44 M42 34 L49 40 M40 37 L45 44" stroke={BODY} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      <Path d="M17 28 C9 27 5 20 8 14 C10 16 12 18 15 18 C13 14 14 11 16 10 C19 14 20 22 17 28Z" fill={BODY} rotation={claw} origin="17, 28" />
      <Path d="M43 28 C51 27 55 20 52 14 C50 16 48 18 45 18 C47 14 46 11 44 10 C41 14 40 22 43 28Z" fill={BODY} rotation={-claw} origin="43, 28" />
      <Ellipse cx={30} cy={31} rx={15} ry={10} fill={BODY} />
      <Path d="M25 23 L24 14 M35 23 L36 14" stroke={STALK} strokeWidth={2} strokeLinecap="round" />
      {mood === 'ok' || mood === 'sleepy' ? (
        <>
          <Circle cx={24} cy={12} r={3.6} fill={EYE} stroke={EYE_LINE} strokeWidth={0.8} />
          <Circle cx={24.4} cy={12.4} r={1.7} fill={INK} />
          <Circle cx={36} cy={12} r={3.6} fill={EYE} stroke={EYE_LINE} strokeWidth={0.8} />
          <Circle cx={36.4} cy={12.4} r={1.7} fill={INK} />
        </>
      ) : null}
      {mood === 'sleepy' ? <Path d="M20.4 12 A3.6 3.6 0 0 1 27.6 12Z M32.4 12 A3.6 3.6 0 0 1 39.6 12Z" fill={BODY} /> : null}
      {mood === 'asleep' ? <Path d="M21 12.5 Q24 14.5 27 12.5 M33 12.5 Q36 14.5 39 12.5" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
      {joy ? <Path d="M21 13 Q24 9 27 13 M33 13 Q36 9 39 13" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
      {mood === 'sleepy' ? <Ellipse cx={30} cy={33} rx={2.2} ry={2.6} fill={INK} />
        : mood !== 'asleep' ? <Path d="M26 32 Q30 35.5 34 32" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
      {mood === 'asleep' ? <Path d="M44 3 h6 l-6 6 h6" stroke={INK} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  pal: { position: 'absolute', top: 12, right: 8, minWidth: W, minHeight: H, alignItems: 'center', justifyContent: 'center' },
  say: { position: 'absolute', top: 12, right: 72, maxWidth: 210, paddingHorizontal: 12, paddingVertical: 8 },
});
