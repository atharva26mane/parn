import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';
import { FX } from './fxPalette';
import { fireflies, fireflyAt, FIREFLY_LIFE_MS, splashDrops, type DropOpts, type Firefly, type SplashDrop } from './fx';

/** GSAP power2.out, used by DLN's drops and count-up. */
export const power2Out = Easing.out(Easing.quad);

// ---------- the tank's two waves ----------

const WAVE_BACK = 'M0 11 Q50 2 100 11 T200 11 T300 11 T400 11 V22 H0Z';
const WAVE_FRONT = 'M0 11 Q50 0 100 11 T200 11 T300 11 T400 11 V22 H0Z';
/** DLN .wave: 24 px tall, 200% wide, the front 8 px above the water's top and drifting in 7 s, the back 14 px in 11 s, reversed. */
const WAVE_H = 24;

function Wave({ width, top, d, color, ms, reverse, moving }: { width: number; top: number; d: string; color: string; ms: number; reverse: boolean; moving: boolean }) {
  const x = useSharedValue(reverse ? -width : 0);
  useEffect(() => {
    if (!moving || !(width > 0)) { cancelAnimation(x); x.set(reverse ? -width : 0); return undefined; }
    x.set(reverse ? -width : 0);
    x.set(withRepeat(withTiming(reverse ? 0 : -width, { duration: ms, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [moving, ms, reverse, width, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <Animated.View style={[styles.wave, { top, width: width * 2 }, style]}>
      <Svg width={width * 2} height={WAVE_H} viewBox="0 0 400 22" preserveAspectRatio="none">
        <Path d={d} fill={color} />
      </Svg>
    </Animated.View>
  );
}

/**
 * DLN TankWaves on top of the plain water (shown when the live water is not running, for example with motion off,
 * where they stand still). Two 200%-wide waves drift sideways: the front in 7 s, the back in 11 s the other way.
 */
export function TankWaves({ width, wave, fill, moving }: { width: number; wave: string; fill: string; moving: boolean }) {
  return (
    <>
      <Wave width={width} top={-14} d={WAVE_BACK} color={fill} ms={11000} reverse moving={moving} />
      <Wave width={width} top={-8} d={WAVE_FRONT} color={wave} ms={7000} reverse={false} moving={moving} />
    </>
  );
}

// ---------- splash drops ----------

function Drop({ d, warm }: { d: SplashDrop; warm: boolean }) {
  const { name } = useTheme();
  const p = useSharedValue(0);
  const o = useSharedValue(1);
  useEffect(() => {
    p.set(withTiming(1, { duration: d.dur, easing: power2Out }));
    o.set(withDelay(d.fadeAt, withTiming(0, { duration: 250 })));
  }, [d, o, p]);
  const style = useAnimatedStyle(() => {
    const q = p.get();
    return { opacity: o.get(), transform: [{ translateX: d.dx * q }, { translateY: d.dy * q }, { scale: 0.4 + (d.scale - 0.4) * q }, { rotate: `${d.rot * q}deg` }] };
  });
  const volcano = name === 'volcano';
  return (
    <Animated.View style={[styles.drop, style]}>
      <Svg width={12} height={15} viewBox="0 0 12 15">
        <Ellipse cx={6} cy={7.5} rx={4.5} ry={6} fill={warm ? FX.dropWarm : volcano ? FX.dropVolcano : FX.drop} stroke={volcano ? FX.dropEdgeVolcano : FX.dropEdge} strokeWidth={1.5} />
      </Svg>
    </Animated.View>
  );
}

/**
 * DLN drops(): a burst of water drops from (x, y) in the parent's coordinates. Draws nothing with motion off.
 * `onDone` runs once every drop is gone.
 */
export function SplashBurst({ x, y, n, opts, onDone }: { x: number; y: number; n: number; opts: DropOpts; onDone?: () => void }) {
  const moving = useMotionEnabled();
  const [drops] = useState(() => splashDrops(n, opts));
  useEffect(() => {
    const id = setTimeout(() => onDone?.(), moving ? 900 : 0);
    return () => clearTimeout(id);
    // Only once per burst.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!moving) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.origin, { left: x, top: y }]}>
      {drops.map((d, i) => <Drop key={i} d={d} warm={d.warm} />)}
    </View>
  );
}

// ---------- fireflies ----------

function Fly({ f }: { f: Firefly }) {
  const { radius } = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(f.delay, withTiming(1, { duration: f.dur, easing: Easing.bezier(0.2, 0.7, 0.3, 1) })));
  }, [f, p]);
  const style = useAnimatedStyle(() => {
    const k = fireflyAt(f, p.get());
    return { opacity: k.opacity, transform: [{ translateX: f.x + k.x }, { translateY: f.y + k.y }, { scale: k.scale }] };
  });
  return (
    <Animated.View style={[styles.fly, style]}>
      <View style={[styles.glow, { borderRadius: radius.pill, backgroundColor: FX.fireflyGlow }]} />
      <View style={[styles.dot, { borderRadius: radius.pill, backgroundColor: FX.firefly }]} />
    </Animated.View>
  );
}

/** DLN fireflies(): 30 glowing dots rise from (x, y) for about 4 s, over the whole screen. Nothing with motion off. */
export function Fireflies({ x, y, onDone }: { x: number; y: number; onDone?: () => void }) {
  const moving = useMotionEnabled();
  const [list] = useState(() => fireflies(30));
  useEffect(() => {
    const id = setTimeout(() => onDone?.(), moving ? FIREFLY_LIFE_MS : 0);
    return () => clearTimeout(id);
    // Only once per celebration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!moving) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} testID="water-fireflies">
      <View style={[styles.origin, { left: x, top: y }]}>
        {list.map((f, i) => <Fly key={i} f={f} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { position: 'absolute', left: 0, height: WAVE_H },
  origin: { position: 'absolute', width: 0, height: 0 },
  drop: { position: 'absolute', left: -6, top: -8, width: 12, height: 15 },
  fly: { position: 'absolute', left: -12, top: -12, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 24, height: 24, opacity: 0.55 },
  dot: { width: 7, height: 7 },
});
