import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable } from '../components/kit';
import { C } from '../dln/design/jsPalette';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme/core';
import { frames, motion, useMotionEnabled } from '../theme/motion';
import { CRAB_BOOT_QUIET_MS, CRAB_BUBBLE_MS, CRAB_HAPPY_MS, CRAB_MOTION, crabClaw, crabMood, type CrabMood } from './crab';
import { FX } from './fxPalette';

type Props = {
  total: number;
  goal: number;
  wakeAt: Date | null;
  sleepAt: Date | null;
  behind: boolean;
  next: { at: Date; ml: number; now: boolean } | null;
  /** Goes up when the goal celebration asks the crab to hop. */
  hop?: number;
  /** Goes up each time the Water tab opens again: the party dance plays again, as when DLN draws the view again. */
  replay?: number;
};

const W = 58;
const H = 46;
const VB = '0 0 60 46';
/** The crab's own colours, from Daily Log Next's .pal styles; the same in every theme there too. */
const BODY = C.c_c98a5e;
const STALK = C.c_a66f49;
const EYE_LINE = C.c_5b4636;
const INK = C.c_2c2622;
const EYE = C.c_ffffff;
const inOut = Easing.inOut(Easing.ease);
/** DLN palSay: the bubble grows from 0.92 and fades in over 220 ms. */
const sayEase = Easing.bezier(0.23, 1, 0.32, 1);
/** A point of the 60 x 46 drawing, in % of the box, for a transform origin. */
const at = (x: number, y: number) => `${((x / 60) * 100).toFixed(1)}% ${((y / 46) * 100).toFixed(1)}%`;
const EYES_AT = at(30, 12);
const CLAW_L_AT = at(19, 28);
const CLAW_R_AT = at(41, 28);

/**
 * Daily Log Next's crab pal on the tank: asleep at night (breathing, a "z" floating up), dancing when the goal is
 * reached, happy for a few seconds after a sip, sleepy and bobbing when you are behind, blinking now and then.
 * Tap it and it hops and says how the day is going. Everything stands still with motion off.
 */
export function Crab({ total, goal, wakeAt, sleepAt, behind, next, hop = 0, replay = 0 }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const moving = useMotionEnabled();
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const [happyUntil, setHappyUntil] = useState(0);
  const [say, setSay] = useState<{ text: string; n: number } | null>(null);
  const last = useRef<number | null>(null);
  const [bootAt] = useState(() => Date.now());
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

  const m = useCrabMotion(mood, moving, replay);
  const playHop = m.hop;
  const hopSeen = useRef(hop);
  useEffect(() => {
    if (hop === hopSeen.current) return;
    hopSeen.current = hop;
    playHop(mood === 'party');
  }, [hop, mood, playHop]);
  const tap = () => {
    setSay((s) => ({ text: line, n: (s?.n ?? 0) + 1 }));
    playHop(mood === 'party');
  };
  return (
    <>
      <Tappable label={t('waterScreen.crab.label', { line })} onPress={tap} pressScale={1} style={styles.pal} testID="water-crab">
        <CrabPicture mood={mood} m={m} />
      </Tappable>
      {say ? (
        <SayBubble key={say.n} moving={moving} style={[styles.say, { backgroundColor: colors.surface, borderRadius: radius.md }, theme.shadow(2)]}>
          <KitText size="label" role="bodySemi">{say.text}</KitText>
        </SayBubble>
      ) : null}
    </>
  );
}

function SayBubble({ moving, style, children }: { moving: boolean; style: StyleProp<ViewStyle>; children: ReactNode }) {
  const p = useSharedValue(moving ? 0 : 1);
  useEffect(() => {
    if (moving) p.set(withTiming(1, { duration: motion.base, easing: sayEase }));
  }, [moving, p]);
  const anim = useAnimatedStyle(() => ({ opacity: p.get(), transformOrigin: '100% 30%', transform: [{ scale: 0.92 + 0.08 * p.get() }] }));
  return (
    <Animated.View style={[style, anim]} pointerEvents="none" accessibilityLiveRegion="polite">
      {children}
    </Animated.View>
  );
}

type CrabMotion = ReturnType<typeof useCrabMotion>;

/** The crab's loops (DLN palBlink, palBob, palBreathe, palZ, palDance), its hop and its claws, as animated styles. */
function useCrabMotion(mood: CrabMood, moving: boolean, replay: number) {
  const blink = useSharedValue(0);
  const loop = useSharedValue(0);
  const z = useSharedValue(0);
  const dance = useSharedValue(0);
  const dancing = useSharedValue(0);
  const hopP = useSharedValue(1);
  const claw = useSharedValue(crabClaw(mood));

  useEffect(() => {
    claw.set(moving ? withTiming(crabClaw(mood), { duration: CRAB_MOTION.clawMs, easing: motion.easeSpring }) : crabClaw(mood));
  }, [claw, mood, moving]);

  useEffect(() => {
    const all = [blink, loop, z, dance, dancing];
    all.forEach((v) => { cancelAnimation(v); v.set(0); });
    if (!moving) return undefined;
    if (mood === 'ok') blink.set(withRepeat(withTiming(1, { duration: CRAB_MOTION.blinkMs, easing: Easing.linear }), -1, false));
    if (mood === 'sleepy') loop.set(withRepeat(withTiming(1, { duration: CRAB_MOTION.bobMs / 2, easing: inOut }), -1, true));
    if (mood === 'asleep') {
      loop.set(withRepeat(withTiming(1, { duration: CRAB_MOTION.breatheMs / 2, easing: inOut }), -1, true));
      z.set(withRepeat(withTiming(1, { duration: CRAB_MOTION.zMs, easing: inOut }), -1, false));
    }
    if (mood === 'party') {
      dancing.set(withSequence(withTiming(1, { duration: 0 }), withDelay(CRAB_MOTION.danceMs * CRAB_MOTION.danceTimes, withTiming(0, { duration: 0 }))));
      dance.set(withRepeat(withTiming(1, { duration: CRAB_MOTION.danceMs, easing: inOut }), CRAB_MOTION.danceTimes, true));
    }
    return () => all.forEach((v) => cancelAnimation(v));
  }, [blink, dance, dancing, loop, mood, moving, replay, z]);

  /** DLN palHop: up 12 px and turned 6° at 40%, 600 ms ease-spring. A party crab dances again after it. */
  const hop = (party: boolean) => {
    if (!moving) return;
    hopP.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: CRAB_MOTION.hopMs, easing: motion.easeSpring })));
    if (party) {
      const danceFor = CRAB_MOTION.danceMs * CRAB_MOTION.danceTimes;
      dancing.set(withSequence(withTiming(0, { duration: 0 }), withDelay(CRAB_MOTION.hopMs, withTiming(1, { duration: 0 })), withDelay(danceFor, withTiming(0, { duration: 0 }))));
      dance.set(withSequence(withTiming(0, { duration: 0 }), withDelay(CRAB_MOTION.hopMs, withRepeat(withTiming(1, { duration: CRAB_MOTION.danceMs, easing: inOut }), CRAB_MOTION.danceTimes, true))));
    }
  };

  const sleepy = mood === 'sleepy';
  const asleep = mood === 'asleep';
  const body = useAnimatedStyle(() => {
    const h = hopP.get();
    const l = loop.get();
    const on = dancing.get() > 0.5;
    const d = dance.get();
    const y = frames(h, [0, 0.4, 1], [0, -12, 0]) + (sleepy ? 2 * l : 0) + (on ? -2 * d : 0);
    const r = frames(h, [0, 0.4, 1], [0, -6, 0]) + (sleepy ? -3 * l : 0) + (on ? -8 + 16 * d : 0);
    return { transformOrigin: '50% 100%', transform: [{ translateY: y }, { rotate: `${r}deg` }, { scaleY: asleep ? 1 - 0.05 * l : 1 }] };
  });
  const eyes = useAnimatedStyle(() => ({ transformOrigin: EYES_AT, transform: [{ scaleY: frames(blink.get(), [0, 0.94, 0.96, 1], [1, 1, 0.1, 1]) }] }));
  const zz = useAnimatedStyle(() => {
    if (!moving) return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }] };
    const p = z.get();
    return { opacity: frames(p, [0, 0.3, 1], [0, 1, 0]), transform: [{ translateX: 6 * p }, { translateY: 4 - 14 * p }] };
  });
  const clawL = useAnimatedStyle(() => ({ transformOrigin: CLAW_L_AT, transform: [{ rotate: `${claw.get()}deg` }] }));
  const clawR = useAnimatedStyle(() => ({ transformOrigin: CLAW_R_AT, transform: [{ rotate: `${-claw.get()}deg` }] }));
  return { body, eyes, zz, clawL, clawR, hop };
}

/** One layer of the drawing, the size of the whole crab. */
function Layer({ style, children }: { style?: ComponentProps<typeof Animated.View>['style']; children: ReactNode }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width={W} height={H} viewBox={VB}>{children}</Svg>
    </Animated.View>
  );
}

function CrabPicture({ mood, m }: { mood: CrabMood; m: CrabMotion }) {
  const joy = mood === 'happy' || mood === 'party';
  return (
    <Animated.View style={[styles.picture, m.body]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`water-crab-${mood}`}>
      <Layer>
        <Path d="M18 34 L11 40 M20 37 L15 44 M42 34 L49 40 M40 37 L45 44" stroke={BODY} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      </Layer>
      <Layer style={m.clawL}>
        <Path d="M17 28 C9 27 5 20 8 14 C10 16 12 18 15 18 C13 14 14 11 16 10 C19 14 20 22 17 28Z" fill={BODY} />
      </Layer>
      <Layer style={m.clawR}>
        <Path d="M43 28 C51 27 55 20 52 14 C50 16 48 18 45 18 C47 14 46 11 44 10 C41 14 40 22 43 28Z" fill={BODY} />
      </Layer>
      <Layer>
        <Ellipse cx={30} cy={31} rx={15} ry={10} fill={BODY} />
        <Path d="M25 23 L24 14 M35 23 L36 14" stroke={STALK} strokeWidth={2} strokeLinecap="round" />
        {mood === 'asleep' ? <Path d="M21 12.5 Q24 14.5 27 12.5 M33 12.5 Q36 14.5 39 12.5" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
        {joy ? <Path d="M21 13 Q24 9 27 13 M33 13 Q36 9 39 13" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
        {mood === 'sleepy' ? <Ellipse cx={30} cy={33} rx={2.2} ry={2.6} fill={FX.crabMouth} />
          : mood !== 'asleep' ? <Path d="M26 32 Q30 35.5 34 32" stroke={INK} strokeWidth={1.6} strokeLinecap="round" fill="none" /> : null}
      </Layer>
      {mood === 'ok' || mood === 'sleepy' ? (
        <Layer style={mood === 'ok' ? m.eyes : undefined}>
          <Circle cx={24} cy={12} r={3.6} fill={EYE} stroke={EYE_LINE} strokeWidth={0.8} />
          <Circle cx={24.4} cy={12.4} r={1.7} fill={INK} />
          <Circle cx={36} cy={12} r={3.6} fill={EYE} stroke={EYE_LINE} strokeWidth={0.8} />
          <Circle cx={36.4} cy={12.4} r={1.7} fill={INK} />
          {mood === 'sleepy' ? <Path d="M20.4 12 A3.6 3.6 0 0 1 27.6 12Z M32.4 12 A3.6 3.6 0 0 1 39.6 12Z" fill={BODY} /> : null}
        </Layer>
      ) : null}
      {mood === 'asleep' ? (
        <Layer style={m.zz}>
          <Path d="M44 3 h6 l-6 6 h6" stroke={FX.crabZ} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Layer>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pal: { position: 'absolute', top: 12, right: 8, minWidth: W, minHeight: H, alignItems: 'center', justifyContent: 'center' },
  picture: { width: W, height: H },
  say: { position: 'absolute', top: 12, right: 72, maxWidth: 210, paddingHorizontal: 12, paddingVertical: 8 },
});
