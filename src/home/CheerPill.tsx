// The to-do cheer and sparkles (Daily Log Next features/today/effects.ts `glimmer` and `cheer`, CSS .glim and .hx-cheer).
// Sparkles: 22 pieces (every third a 4-point star) fly out from a point over 900 ms and fade after 70%. The cheer pill
// drops in from 20 px above, stays 2.6 s and goes. With reduced motion or battery saver there are no sparkles, and the
// pill just appears and goes without moving.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C } from '../dln/design/jsPalette';
import { CHEER_MS } from '../dln/todos/cheer';
import { Icons, KitText } from '../components/kit';
import { useTheme } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';

const GLIM_COLORS = [C.c_ffd27a, C.c_ff8a5c, C.c_7ee0c3, C.c_6aa8ff, C.c_c48bff, C.c_ffffff];
const GLIM_MS = 900;
const GLIM_EASE = Easing.bezier(0.15, 0.7, 0.3, 1);
/** A small burst on the ticked row, and a big one when the day's last to-do is done (Daily Log Next lib/home/hero.ts). */
export const SPARKLE_SMALL = { n: 16, spread: 46 } as const;
export const SPARKLE_BIG = { n: 34, spread: 120 } as const;
const STAR = 'M5 0 L6.2 3.8 L10 5 L6.2 6.2 L5 10 L3.8 6.2 L0 5 L3.8 3.8 Z';

type Piece = { dx: number; dy: number; rot: number; color: string; star: boolean; delay: number };

/** Each piece's random path, as Daily Log Next's glimmer works it out. */
export function glimPieces(n: number, spread: number, rand: () => number = Math.random): Piece[] {
  return Array.from({ length: n }, (_, i) => {
    const a = rand() * Math.PI * 2;
    const d = spread + rand() * spread;
    return { dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d - 30), rot: Math.round(rand() * 360 - 180), color: GLIM_COLORS[i % GLIM_COLORS.length], star: i % 3 === 0, delay: Math.round(rand() * 90) };
  });
}

function GlimPiece({ p, progress }: { p: Piece; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = progress.get();
    return {
      opacity: v < 0.7 ? 1 : 1 - (v - 0.7) / 0.3,
      transform: [{ translateX: p.dx * v }, { translateY: p.dy * v }, { scale: 0.4 + 0.6 * v }, { rotate: `${p.rot * v}deg` }],
    };
  });
  return (
    <Animated.View style={[p.star ? styles.star : [styles.dot, { backgroundColor: p.color }], style]}>
      {p.star ? <Svg width={10} height={10} viewBox="0 0 10 10"><Path d={STAR} fill={p.color} /></Svg> : null}
    </Animated.View>
  );
}

function OnePiece({ p }: { p: Piece }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withDelay(p.delay, withTiming(1, { duration: GLIM_MS, easing: GLIM_EASE })));
  }, [p.delay, progress]);
  return <GlimPiece p={p} progress={progress} />;
}

/**
 * A sparkle burst centred on where it is placed (put it in a zero-size box at the point). A new `burst` number starts a
 * new burst; 0 shows nothing. Takes no touches and is hidden from screen readers.
 */
export function Sparkles({ burst, n = SPARKLE_SMALL.n, spread = SPARKLE_SMALL.spread }: { burst: number; n?: number; spread?: number }) {
  const animate = useMotionEnabled();
  const pieces = useMemo(() => (burst ? glimPieces(n, spread) : []), [burst, n, spread]);
  const [live, setLive] = useState(0);
  useEffect(() => {
    if (!burst) return;
    const on = setTimeout(() => setLive(burst), 0);
    const off = setTimeout(() => setLive(0), GLIM_MS + 300);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [burst]);
  if (!animate || !burst || live !== burst) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.origin}>
      {pieces.map((p, i) => <OnePiece key={`${burst}-${i}`} p={p} />)}
    </View>
  );
}

const PILL_IN = Easing.bezier(0.2, 0.9, 0.25, 1.3);

/**
 * "All done for today. Nicely done." A new `shownAt` number shows it for 2.6 s. Placed by the parent (absolute, at the
 * top of what is in view). Screen readers hear it once.
 */
export function CheerPill({ shownAt, text, top = 0 }: { shownAt: number; text: string; top?: number }) {
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const [on, setOn] = useState(false);
  const y = useSharedValue(-20);
  const o = useSharedValue(0);
  const last = useRef(0);
  useEffect(() => {
    if (!shownAt || shownAt === last.current) return;
    last.current = shownAt;
    const show = setTimeout(() => setOn(true), 0);
    const hide = setTimeout(() => setOn(false), CHEER_MS);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, [shownAt]);
  useEffect(() => {
    if (!animate) {
      y.set(0);
      o.set(on ? 1 : 0);
      return;
    }
    y.set(withTiming(on ? 0 : -20, { duration: 380, easing: PILL_IN }));
    o.set(withTiming(on ? 1 : 0, { duration: 240 }));
  }, [on, animate, y, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }] }));
  if (!shownAt) return null;
  return (
    <View pointerEvents="none" style={[styles.pillWrap, { top }]}>
      <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite" accessibilityElementsHidden={!on} importantForAccessibility={on ? 'yes' : 'no-hide-descendants'} style={[styles.pill, { backgroundColor: C.c_111111, boxShadow: `0 10px 30px ${colors.overlay}` }, style]} testID="todo-cheer">
        <View style={styles.badge}>
          <Svg width={28} height={28} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="cheerFill" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={C.c_7ee0c3} />
                <Stop offset="1" stopColor={C.c_6aa8ff} />
              </LinearGradient>
            </Defs>
            <Rect width={28} height={28} rx={14} fill="url(#cheerFill)" />
          </Svg>
          <Icons.Check size={16} color={C.c_ffffff} />
        </View>
        <KitText role="bodyBold" style={{ color: C.c_ffffff }}>{text}</KitText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  origin: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  dot: { position: 'absolute', width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: 4 },
  star: { position: 'absolute', width: 10, height: 10, marginLeft: -5, marginTop: -5 },
  pillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20, elevation: 20 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 12, paddingRight: 18, borderRadius: 999, maxWidth: '100%' },
  badge: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
