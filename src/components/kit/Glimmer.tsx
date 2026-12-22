import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';
import { C } from '../../dln/design/jsPalette';
import { motion, useMotionEnabled } from '../../theme/motion';

/** DLN glimmer's colours: gold, coral, mint, blue, violet, white. */
export const GLIMMER_COLORS = [C.c_ffd27a, C.c_ff8a5c, C.c_7ee0c3, C.c_6aa8ff, C.c_c48bff, C.c_ffffff];
/** DLN removes the pieces 1.2 s after the burst. */
export const GLIMMER_LIFE_MS = 1200;

export type GlimmerPiece = { star: boolean; color: string; dx: number; dy: number; rot: number; delay: number };

/** The pieces of one burst, as DLN's glimmer(): random angle, distance spread..2*spread, a 30 px upward bias, every third a star. */
export function glimmerPieces(n: number, spread: number, colors: readonly string[] = GLIMMER_COLORS, rand: () => number = Math.random): GlimmerPiece[] {
  return Array.from({ length: n }, (_, i) => {
    const a = rand() * Math.PI * 2;
    const d = spread + rand() * spread;
    return {
      star: i % 3 === 0,
      color: colors[i % colors.length],
      dx: Math.round(Math.cos(a) * d),
      dy: Math.round(Math.sin(a) * d - 30),
      rot: Math.round(rand() * 360 - 180),
      delay: Math.round(rand() * 90),
    };
  });
}

/**
 * DLN's celebration sparkles (glimmer): small dots and 4-point stars fly out from (x, y), grow from 0.4 to 1, turn,
 * and fade after 70% of 900 ms. Mount it with a new key for each burst; onDone runs after 1.2 s.
 * x and y are in the parent's coordinates. With motion off nothing is drawn (as in DLN), and onDone still runs.
 */
export function Glimmer({ x, y, n = 22, spread = 70, colors, onDone }: { x: number; y: number; n?: number; spread?: number; colors?: readonly string[]; onDone?: () => void }) {
  const animate = useMotionEnabled();
  // The burst keeps its pieces for its whole life.
  const [pieces] = useState(() => glimmerPieces(n, spread, colors));
  useEffect(() => {
    const t = setTimeout(() => onDone?.(), animate ? GLIMMER_LIFE_MS : 0);
    return () => clearTimeout(t);
    // One burst per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!animate) return null;
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.origin, { left: x, top: y }]}>
      {pieces.map((p, i) => <Piece key={i} piece={p} />)}
    </View>
  );
}

const DOT = 8;
const STAR = 10;
const STAR_POINTS = '5,0 6.2,3.8 10,5 6.2,6.2 5,10 3.8,6.2 0,5 3.8,3.8';

function Piece({ piece }: { piece: GlimmerPiece }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(piece.delay, withTiming(1, { duration: motion.glimmer, easing: motion.glimEase })));
  }, [p, piece.delay]);
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return {
      opacity: v < 0.7 ? 1 : Math.max(0, 1 - (v - 0.7) / 0.3),
      transform: [{ translateX: piece.dx * v }, { translateY: piece.dy * v }, { scale: 0.4 + 0.6 * v }, { rotate: `${piece.rot * v}deg` }],
    };
  });
  const s = piece.star ? STAR : DOT;
  return (
    <Animated.View style={[styles.piece, { width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2 }, style]}>
      {piece.star ? (
        <Svg width={STAR} height={STAR} viewBox="0 0 10 10"><Polygon points={STAR_POINTS} fill={piece.color} /></Svg>
      ) : (
        <View style={[styles.dot, { backgroundColor: piece.color, borderRadius: DOT / 2 }]} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  origin: { position: 'absolute', width: 0, height: 0 },
  piece: { position: 'absolute', left: 0, top: 0 },
  dot: { width: DOT, height: DOT },
});
