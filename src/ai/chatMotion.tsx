// The AI page's motion, with Daily Log Next's timings (src/features/ai/ai.css there): messages and cards rise,
// the AI's words come in one by one, and a thin line counts down the undo time. With reduced motion or battery
// saver nothing moves: each piece shows its end frame at once (Daily Log Next sets these animations to none).
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { KitText } from '../components/kit';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';

/** r2Rise on a message: 320 ms ease-out. */
export const MSG_RISE_MS = 320;
/** r2Rise on a card or a list of cards: 500 ms ease-out. */
export const CARD_RISE_MS = 500;
/** r2Word: each word 420 ms ease-out, 26 ms apart, the last no later than 900 ms. */
export const WORD_MS = 420;
export const WORD_STEP_MS = 26;
export const WORD_MAX_DELAY_MS = 900;
/** CSS ease-in-out, for the breathing loops. */
export const easeInOut = Easing.bezier(0.42, 0, 0.58, 1);

/**
 * The AI's words split for the reveal: one piece per word, each with its delay. Lines stay apart.
 * Delays count words across lines, like Daily Log Next's fadeWords.
 */
export function revealWords(text: string): { word: string; delay: number }[][] {
  let i = 0;
  return String(text).split('\n').map((ln) => ln.split(/\s+/).filter(Boolean).map((word) => ({ word, delay: Math.min(i++ * WORD_STEP_MS, WORD_MAX_DELAY_MS) })));
}

/** How long the whole reveal takes, so the page can go back to plain text after it. */
export function revealMs(text: string): number {
  const lines = revealWords(text);
  const last = lines.flat().pop();
  return last ? last.delay + WORD_MS : 0;
}

/** Rises in once: from 12 px lower, scale 0.98 and see-through, to rest (r2Rise). */
export function Rise({ ms, children, style, testID }: { ms: number; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const moving = useMotionEnabled();
  const [play] = useState(moving);
  const k = useSharedValue(play ? 0 : 1);
  useEffect(() => {
    if (!play) return;
    k.set(withTiming(1, { duration: ms, easing: motion.ease }));
    return () => cancelAnimation(k);
  }, [k, ms, play]);
  const st = useAnimatedStyle(() => {
    const v = k.get();
    return { opacity: v, transform: [{ translateY: (1 - v) * 12 }, { scale: 0.98 + 0.02 * v }] };
  });
  return <Animated.View style={[style, st]} testID={testID}>{children}</Animated.View>;
}

function Word({ word, delay }: { word: string; delay: number }) {
  const k = useSharedValue(0);
  useEffect(() => {
    k.set(withDelay(delay, withTiming(1, { duration: WORD_MS, easing: motion.ease })));
    return () => cancelAnimation(k);
  }, [delay, k]);
  const st = useAnimatedStyle(() => ({ opacity: k.get(), transform: [{ translateY: (1 - k.get()) * 4 }] }));
  return (
    <Animated.View style={st}>
      <KitText>{`${word} `}</KitText>
    </Animated.View>
  );
}

/**
 * The AI's words. A new answer comes in word by word (r2Word, without the blur React Native cannot draw), then
 * turns back into plain text. Screen readers get the whole sentence at once.
 */
export function RevealText({ text, reveal }: { text: string; reveal: boolean }) {
  const moving = useMotionEnabled();
  const [playing, setPlaying] = useState(reveal && moving && !!text.trim());
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => setPlaying(false), revealMs(text));
    return () => clearTimeout(id);
    // The reveal runs once, for the words the answer came with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!playing || !moving) return <KitText>{text}</KitText>;
  return (
    <View accessible accessibilityLabel={text} accessibilityRole="text" testID="chat-reveal">
      {revealWords(text).map((line, li) => (
        <View key={li} style={styles.line} importantForAccessibility="no-hide-descendants">
          {line.map((w, wi) => <Word key={wi} word={w.word} delay={w.delay} />)}
        </View>
      ))}
    </View>
  );
}

/** r2Shrink: a 4 px accent line under a saved card that shrinks to nothing as the undo time runs out. */
export function UndoLine({ until }: { until: number }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const [left] = useState(() => Math.max(0, until - Date.now()));
  const k = useSharedValue(1);
  useEffect(() => {
    if (!moving) return;
    k.set(withTiming(0, { duration: left, easing: Easing.linear }));
    return () => cancelAnimation(k);
  }, [k, left, moving]);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: k.get() }] }));
  return <Animated.View pointerEvents="none" style={[styles.undo, { backgroundColor: colors.accent, transformOrigin: 'left' }, st]} testID="chat-undo-line" />;
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap' },
  undo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 },
});
