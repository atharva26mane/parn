import { useEffect, useImperativeHandle, useRef, useState, type ComponentProps, type Ref } from 'react';
import { StyleSheet, View, type HostInstance, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { KitText, Tappable } from '../components/kit';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { pourCommits, pourMl, pourTicked, POUR_HOLD_MS } from './pour';
import { hms, minClock, sinceLast, type Ghost } from './tankText';
import { Crab } from './Crab';
import { countUpMs, dropPct, GOAL_DROPS, POUR_DROPS, type DropOpts } from './fx';
import { LiveWater } from './LiveWater';
import { DEF_Q } from './quickButtons';
import { power2Out, SplashBurst, TankWaves } from './WaterFx';
import { useCountUp } from './useLive';

/** The four default quick amounts (each one can be changed by holding it). */
export const QUICK_ML = DEF_Q;

/** What the Water screen can ask of the tank: its part of the goal celebration. */
export type TankApi = {
  /** Warm drops from the number, a small bump of the card and a crab hop; `onNumber` gets the number's centre on screen. */
  celebrate: (onNumber: (x: number, y: number) => void) => void;
};

type Props = {
  total: number;
  goal: number;
  onLog: (ml: number, how: 'pour' | 'quick') => void;
  /** Today's drinks, for "Since last water". Left out on a past day. */
  since?: readonly { at: Date }[];
  /** The race against your best day of the last 30. */
  ghost?: Ghost | null;
  /** The crab pal at the top right. Left out on a past day. */
  crab?: Omit<ComponentProps<typeof Crab>, 'total' | 'goal' | 'hop' | 'replay'>;
  /** The four quick amounts, per user on this phone. */
  quick?: readonly number[];
  /** A quick button held down: change it. */
  onHoldQuick?: (index: number) => void;
  /** The live water may move: the Water tab is in front and the app is open. */
  live?: boolean;
  /** Goes up on each visit to the Water tab. */
  replay?: number;
  api?: Ref<TankApi>;
};

/** DLN's quick button springs back with GSAP back.out(3). */
const backOut = typeof Easing.back === 'function' ? Easing.out(Easing.back(3)) : motion.easeSpring;
const SPRING_MS = 350;
/** DLN pulse(): the number grows to 1.03 and back, 120 ms each way. The goal bump: the card to 1.01, 180 ms each way. */
const PULSE_MS = 120;
const BUMP_MS = 180;
/** DLN .pour-tip: about 150 px wide, 70 px above the finger and at least 8 px inside the card. */
const TIP_W = 150;
const TIP_UP = 70;
/** Taps here are the crab's, not the water's. */
const CRAB_BOX = { w: 72, h: 64 };

type Burst = { id: number; x: number; y: number; n: number; opts: DropOpts };

/**
 * Daily Log Next's water card: today's total over live water that fills toward the goal, what is left, the time
 * since the last drink, the race against your best day, and the four quick amounts (hold one to change it). Hold the
 * card, then drag up to pour (a tick every 50 ml, let go to log), or tap a quick amount.
 */
export function Tank({ total, goal, onLog, since, ghost, crab, quick = DEF_Q, onHoldQuick, live = true, replay = 0, api }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const moving = useMotionEnabled();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [pour, setPour] = useState<{ ml: number; x: number; y: number } | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [hop, setHop] = useState(0);
  const poured = useSharedValue(0);
  const quickRow = useSharedValue({ x: 0, y: 0 });
  const chips = useRef<{ x: number; y: number; w: number }[]>([]);
  const numberBox = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const numberRef = useRef<HostInstance>(null);
  const taps = useSharedValue({ x: 0, n: 0 });
  const plops = useSharedValue(0);
  const done = goal > 0 && total >= goal;
  const pouring = pour != null;
  const drop = dropPct(total, pour?.ml ?? 0, goal);
  const running = moving && live && box.w > 0;

  // The plain water under the waves: its top moves over 1.4 s (DLN .tank-fill), quickly while pouring.
  const top = useSharedValue(1.2);
  useEffect(() => {
    const to = drop / 100;
    top.set(moving ? withTiming(to, { duration: pouring ? motion.fast : motion.fillMs, easing: motion.ease }) : to);
  }, [drop, moving, pouring, top]);
  const h = box.h;
  const fill = useAnimatedStyle(() => ({ transform: [{ translateY: top.get() * h }] }));

  // The number counts up and pulses on a log; the whole card bumps when the goal is reached.
  const shown = useCountUp(total, moving, countUpMs);
  const pulse = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const bump = useSharedValue(1);
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.get() }] }));
  const yoyo = (v: SharedValue<number>, to: number, ms: number) => {
    if (moving) v.set(withSequence(withTiming(1, { duration: 0 }), withTiming(to, { duration: ms, easing: power2Out }), withTiming(1, { duration: ms, easing: power2Out })));
  };
  const splash = (x: number, y: number, n: number, opts: DropOpts) => {
    if (moving) setBursts((b) => [...b, { id: Date.now() + Math.random(), x, y, n, opts }]);
  };

  useImperativeHandle(api, () => ({
    celebrate: (onNumber: (x: number, y: number) => void) => {
      setHop((n) => n + 1);
      yoyo(bump, 1.01, BUMP_MS);
      const nb = numberBox.current;
      splash(nb.x + nb.w / 2, nb.y + nb.h / 2, 22, GOAL_DROPS);
      numberRef.current?.measureInWindow((x, y, w, hh) => onNumber(x + w / 2, y + hh / 2));
    },
  }));

  const begin = (x: number, y: number) => { poured.set(0); setPour({ ml: 0, x: x || 0, y: y || 0 }); haptic.press(); };
  const move = (up: number, x: number, y: number) => {
    const ml = pourMl(up, box.h);
    if (pourTicked(poured.get(), ml)) haptic.tick();
    poured.set(ml);
    setPour({ ml, x: x || 0, y: y || 0 });
  };
  const finish = (commit: boolean) => {
    const ml = poured.get();
    poured.set(0);
    setPour(null);
    if (commit && pourCommits(ml)) {
      // DLN pour(tank): drops from the top of the card, and the number pulses.
      splash(box.w / 2, 0, 7, POUR_DROPS);
      yoyo(pulse, 1.03, PULSE_MS);
      onLog(ml, 'pour');
    }
  };
  /** A touch on the water (not on a quick button or the crab) ripples it where the finger is. */
  const ripple = (x: number, y: number) => {
    const row = quickRow.get();
    if (row.y > 0 && y >= row.y) return;
    if (crab && x > box.w - CRAB_BOX.w && y < CRAB_BOX.h) return;
    taps.set({ x, n: taps.get().n + 1 });
  };
  const pan = Gesture.Pan()
    .activateAfterLongPress(POUR_HOLD_MS)
    .withTestId('water-pour')
    .onStart((e) => { runOnJS(begin)(e.x, e.y); })
    .onUpdate((e) => { runOnJS(move)(-e.translationY, e.x, e.y); })
    .onEnd((_e, ok) => { runOnJS(finish)(ok); })
    .onFinalize((_e, ok) => { if (!ok) runOnJS(finish)(false); });
  const touch = Gesture.Tap().onBegin((e) => { runOnJS(ripple)(e.x, e.y); });
  const gesture = Gesture.Simultaneous(pan, touch);

  const tapQuick = (i: number, ml: number) => {
    const c = chips.current[i];
    const row = quickRow.get();
    if (c) splash(row.x + c.x + c.w / 2, row.y + c.y, 7, POUR_DROPS);
    yoyo(pulse, 1.03, PULSE_MS);
    plops.set(plops.get() + 1);
    onLog(ml, 'quick');
  };

  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const value = pour ? total + pour.ml : shown;
  const fillC = done ? colors.goodSoft : colors.waterSoft;
  const waveC = done ? colors.good : colors.water;
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        testID="water-tank"
        accessibilityLabel={t('waterScreen.tankLabel', { total: fmt(total), goal: fmt(goal) })}
        accessibilityHint={t('waterScreen.pourHint')}
        onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={[styles.tank, { backgroundColor: colors.surface, borderRadius: radius.xl, borderColor: pouring ? colors.water : 'transparent' }, theme.shadow(2), bumpStyle]}
      >
        {box.h > 0 ? (
          // With the live water running, this plain water hides under it (DLN .tank.sim .tank-fill).
          <Animated.View pointerEvents="none" style={[styles.fill, { height: box.h, opacity: running ? 0 : 1 }, fill]} testID="water-fill">
            <TankWaves width={box.w} wave={waveC} fill={fillC} moving={moving && !running} />
            <View style={[styles.body, { backgroundColor: fillC }]} />
          </Animated.View>
        ) : null}
        {moving ? <LiveWater width={box.w} height={box.h} drop={drop} fill={fillC} wave={waveC} running={running} taps={taps} plops={plops} /> : null}
        <KitText size="label" role="bodySemi" tone="text2" style={styles.lab}>{t('home.waterToday')}</KitText>
        <Animated.View
          ref={numberRef}
          onLayout={(e: LayoutChangeEvent) => { numberBox.current = { x: e.nativeEvent.layout.x, y: e.nativeEvent.layout.y, w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}
          style={[styles.valueRow, pulseStyle]}
          accessible
          accessibilityRole="summary"
          accessibilityLabel={`${fmt(pour ? total + pour.ml : total)} ${t('home.ml')}`}
        >
          <KitText size="hero" role="display" tabular tone={pouring ? 'water' : 'text'}>{fmt(value)}</KitText>
          <KitText size="subhead" role="bodyBold" tone="text2">{t('home.ml')}</KitText>
        </Animated.View>
        <KitText tone={done ? 'text' : 'text2'} role={done ? 'bodyBold' : 'bodySemi'} tabular style={styles.sub}>{done ? t('waterScreen.tank.reached', { goal }) : t('waterScreen.tank.toGo', { left: goal - total, goal })}</KitText>
        {since !== undefined ? <Since drinks={since} /> : null}
        {ghost ? <KitText size="label" role="bodyMedium" tone="text2">{ghostText(t, ghost, fmt)}</KitText> : null}
        {crab && !pouring ? <Crab total={total} goal={goal} hop={hop} replay={replay} {...crab} /> : null}
        {pour ? (
          <View pointerEvents="none" style={[styles.tip, { backgroundColor: colors.accent, borderRadius: radius.pill, top: Math.max(8, pour.y - TIP_UP), left: Math.max(8, Math.min(box.w - TIP_W, pour.x - TIP_UP)) }]}>
            <KitText role="bodyBold" tone="onAccent" tabular>{pour.ml >= 10 ? t('waterScreen.pourAmount', { ml: fmt(pour.ml) }) : t('waterScreen.pourStart')}</KitText>
          </View>
        ) : null}
        <View style={styles.quick} onLayout={(e: LayoutChangeEvent) => quickRow.set({ x: e.nativeEvent.layout.x, y: e.nativeEvent.layout.y })}>
          {quick.map((ml, i) => (
            <QuickButton
              key={i}
              label={`+${fmt(ml)}`}
              a11y={t('waterScreen.quick.label', { ml: fmt(ml) })}
              onPress={() => tapQuick(i, ml)}
              onHold={onHoldQuick ? () => onHoldQuick(i) : undefined}
              onLayout={(x, y, w) => { chips.current[i] = { x, y, w }; }}
              testID={`water-quick-${ml}`}
            />
          ))}
        </View>
        {bursts.map((b) => (
          <SplashBurst key={b.id} x={b.x} y={b.y} n={b.n} opts={b.opts} onDone={() => setBursts((list) => list.filter((x) => x.id !== b.id))} />
        ))}
      </Animated.View>
    </GestureDetector>
  );
}

/** One quick amount: a tap adds it (the button springs back from 0.92), a hold opens "Change this button". */
function QuickButton({ label, a11y, onPress, onHold, onLayout, testID }: { label: string; a11y: string; onPress: () => void; onHold?: () => void; onLayout: (x: number, y: number, w: number) => void; testID: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const moving = useMotionEnabled();
  const s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Animated.View style={[styles.qWrap, style]} onLayout={(e: LayoutChangeEvent) => onLayout(e.nativeEvent.layout.x, e.nativeEvent.layout.y, e.nativeEvent.layout.width)}>
      <Tappable
        testID={testID}
        label={a11y}
        onPress={() => {
          if (moving) s.set(withSequence(withTiming(0.92, { duration: 0 }), withTiming(1, { duration: SPRING_MS, easing: backOut })));
          onPress();
        }}
        onLongPress={onHold}
        pressedStyle={{ backgroundColor: colors.surface2 }}
        style={[styles.qBtn, { backgroundColor: colors.surface, borderColor: colors.cardEdge, borderRadius: radius.pill }, theme.shadow(1)]}
      >
        <KitText role="bodyBold" tabular align="center">{label}</KitText>
      </Tappable>
    </Animated.View>
  );
}

/** "Since last water 01:38:00", redrawn every second; "No water logged yet today" before the first drink. */
function Since({ drinks }: { drinks: readonly { at: Date }[] }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = sinceLast(drinks, now);
  const text = s === null ? t('waterScreen.tank.none') : t('waterScreen.tank.since', { time: s < 0 ? '--:--:--' : hms(s) });
  return <KitText size="label" role="bodyMedium" tone="text2" tabular>{text}</KitText>;
}

function ghostText(t: TFunction, g: Ghost, fmt: (n: number) => string): string {
  switch (g.code) {
    case 'started': return t('waterScreen.ghost.started', { time: minClock(g.min) });
    case 'doneAt': return t('waterScreen.ghost.doneAt', { time: minClock(g.min) });
    case 'doneHad': return t('waterScreen.ghost.doneHad', { ml: fmt(g.ml) });
    case 'ahead': return t('waterScreen.ghost.ahead', { ml: fmt(g.ml) });
    case 'behind': return t('waterScreen.ghost.behind', { ml: fmt(g.ml) });
    default: return t('waterScreen.ghost.even');
  }
}

const styles = StyleSheet.create({
  tank: { padding: 16, paddingTop: 20, gap: 4, overflow: 'hidden', borderWidth: 2 },
  fill: { position: 'absolute', left: 0, right: 0, top: 0 },
  body: { position: 'absolute', top: 12, left: 0, right: 0, bottom: 0 },
  lab: { marginRight: CRAB_BOX.w },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap', alignSelf: 'flex-start' },
  // DLN .tank-sub: 8 px under the number (the column already has 4).
  sub: { marginTop: 4 },
  tip: { position: 'absolute', width: TIP_W, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  quick: { flexDirection: 'row', gap: 8, marginTop: 16 },
  qWrap: { flex: 1 },
  // DLN .quick-btn: a pill on the surface with a soft shadow and the faint card edge, bold 16.
  qBtn: { minHeight: size.tap, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1 },
});
