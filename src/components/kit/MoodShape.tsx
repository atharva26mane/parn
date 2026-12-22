import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { colorAt, face, liftStops, MOOD_STEPS, outline, pathFrom, toT, VIEWBOX } from './moodShape';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** The five theme colours the shape moves through, low to high, as in Daily Log. */
function useStops(): string[] {
  const { colors, dark } = useTheme();
  return useMemo(() => liftStops([colors.catSleep, colors.catMood, colors.water, colors.good, colors.warn], dark), [colors, dark]);
}

// DLN moves the shown value 22% closer each frame (about 340 ms to settle) and adds 0.035 to the breathing phase
// each frame (2.1 per second). Here both run on the UI thread. The breathing loop is 40 pi long, where both the
// breath (sin ph) and the rays (cos 0.15 ph) come back to their start, so the loop has no jump.
const GLIDE = { duration: 340, easing: Easing.out(Easing.cubic) };
const BREATH_LOOP = 40 * Math.PI;
const BREATH_MS = Math.round((BREATH_LOOP / (0.035 * 60)) * 1000);

/**
 * Daily Log's mood shape: one outline that morphs from a heavy blob (1) to a sun (5), with a face.
 * It glides to a new value and breathes gently; both stop when motion is off (Reduce Motion or battery saver).
 */
export function MoodShape({ value, width = size.moodArt, label }: { value: number; width?: number; label?: string }) {
  const moving = useMotionEnabled();
  return moving ? <MovingMoodShape value={value} width={width} label={label} /> : <StillMoodShape value={value} width={width} label={label} />;
}

function StillMoodShape({ value, width, label }: { value: number; width: number; label?: string }) {
  const { colors } = useTheme();
  const stops = useStops();
  const t = toT(value);
  const body = useMemo(() => pathFrom(outline(t, 0)), [t]);
  const f = useMemo(() => face(t), [t]);
  return (
    <Svg width={width} height={width} viewBox={VIEWBOX} accessibilityRole="image" accessibilityLabel={label}>
      <Path d={body} fill={colorAt(stops, t)} />
      <G fill="none" stroke={colors.text} strokeLinecap="round" strokeLinejoin="round" strokeWidth={0.045}>
        {f.brows.map((d) => <Path key={d.slice(0, 8)} d={d} />)}
        {f.eyes.map((e) => <Ellipse key={e.cx} cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} fill={colors.text} stroke="none" opacity={f.eyeOpacity} />)}
        {f.arcs.map((d, i) => <Path key={`arc${i}`} d={d} opacity={f.arcOpacity} />)}
        <Path d={f.mouth} />
      </G>
    </Svg>
  );
}

const NO_PATH = 'M0 0';

/** The moving shape: the outline and face are worked out on the UI thread every frame, so React does not re-render. */
function MovingMoodShape({ value, width, label }: { value: number; width: number; label?: string }) {
  const { colors } = useTheme();
  const stops = useStops();
  const shown = useSharedValue(value);
  const ph = useSharedValue(0);
  useEffect(() => { shown.set(withTiming(value, GLIDE)); }, [shown, value]);
  useEffect(() => {
    ph.set(withRepeat(withTiming(BREATH_LOOP, { duration: BREATH_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(ph);
  }, [ph]);
  const body = useAnimatedProps(() => {
    const t = toT(shown.get());
    return { d: pathFrom(outline(t, ph.get())), fill: colorAt(stops, t) };
  });
  const brow = (i: number) => () => {
    'worklet';
    const b = face(toT(shown.get())).brows;
    return { d: b[i] ?? NO_PATH, opacity: b.length ? 1 : 0 };
  };
  const eye = (i: number) => () => {
    'worklet';
    const f = face(toT(shown.get()));
    const e = f.eyes[i];
    return { cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry, opacity: f.eyeOpacity };
  };
  const arc = (i: number) => () => {
    'worklet';
    const f = face(toT(shown.get()));
    return { d: f.arcs[i], opacity: f.arcOpacity };
  };
  const brow0 = useAnimatedProps(brow(0));
  const brow1 = useAnimatedProps(brow(1));
  const eye0 = useAnimatedProps(eye(0));
  const eye1 = useAnimatedProps(eye(1));
  const arc0 = useAnimatedProps(arc(0));
  const arc1 = useAnimatedProps(arc(1));
  const mouth = useAnimatedProps(() => ({ d: face(toT(shown.get())).mouth }));
  return (
    <Svg width={width} height={width} viewBox={VIEWBOX} accessibilityRole="image" accessibilityLabel={label}>
      <AnimatedPath animatedProps={body} />
      <G fill="none" stroke={colors.text} strokeLinecap="round" strokeLinejoin="round" strokeWidth={0.045}>
        <AnimatedPath animatedProps={brow0} />
        <AnimatedPath animatedProps={brow1} />
        <AnimatedEllipse animatedProps={eye0} fill={colors.text} stroke="none" />
        <AnimatedEllipse animatedProps={eye1} fill={colors.text} stroke="none" />
        <AnimatedPath animatedProps={arc0} />
        <AnimatedPath animatedProps={arc1} />
        <AnimatedPath animatedProps={mouth} />
      </G>
    </Svg>
  );
}

const clamp = (v: number) => Math.max(1, Math.min(MOOD_STEPS, v));

/**
 * Shape, label and a 1 to 5 slider on a gradient of the same colours. The shape follows the finger;
 * each new step gives a haptic tick and onChange, and letting go snaps to the step with a tap.
 */
export function MoodPicker({ value, onChange, labels, ends, label, testID }: { value: number; onChange: (v: number) => void; labels: string[]; ends?: [string, string]; label: string; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const stops = useStops();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [live, setLive] = useState<number | null>(null);
  const step = Math.round(clamp(value));
  const shown = live ?? step;
  const at = (x: number) => (width > 0 ? clamp(1 + (Math.max(0, Math.min(width, x)) / width) * (MOOD_STEPS - 1)) : step);
  const move = (x: number) => {
    const v = at(x);
    setLive(v);
    const s = Math.round(v);
    if (s !== step) { haptic.tick(); onChange(s); }
  };
  const release = () => { setLive(null); haptic.tap(); };
  const pan = Gesture.Pan().minDistance(0)
    .onBegin((e) => { runOnJS(move)(e.x); })
    .onUpdate((e) => { runOnJS(move)(e.x); })
    .onFinalize(() => { runOnJS(release)(); });
  const set = (v: number) => { const n = Math.round(clamp(v)); if (n !== step) { haptic.tick(); onChange(n); } };
  const art = Math.min(size.moodArt, Math.round(screen.width * 0.64));
  const words = ends ?? [labels[0], labels[labels.length - 1]];
  const thumbX = width ? ((shown - 1) / (MOOD_STEPS - 1)) * width - size.moodThumb / 2 : 0;
  return (
    <View style={styles.wrap}>
      <MoodShape value={shown} width={art} label={labels[step - 1]} />
      <View accessibilityLiveRegion="polite">
        <KitText size="title" role="bodyBold" align="center">{labels[step - 1]}</KitText>
      </View>
      <View style={styles.range}>
        <GestureDetector gesture={pan}>
          <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 1, max: MOOD_STEPS, now: step, text: labels[step - 1] }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(step + (e.nativeEvent.actionName === 'increment' ? 1 : -1))} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={styles.hit}>
            <View style={[styles.track, { borderRadius: radius.pill }]}>
              <Svg width="100%" height={size.moodTrack}>
                <Defs>
                  <LinearGradient id="moodTrack" x1="0" y1="0" x2="1" y2="0">
                    {stops.map((c, i) => <Stop key={c + i} offset={i / (stops.length - 1)} stopColor={c} />)}
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width="100%" height={size.moodTrack} fill="url(#moodTrack)" />
              </Svg>
            </View>
            <View style={[styles.thumb, { backgroundColor: colors.surface, borderRadius: radius.pill, transform: [{ translateX: thumbX }] }, theme.shadow(2)]} />
          </View>
        </GestureDetector>
        <View style={styles.ends}>
          <KitText size="caption" tone="text3" style={styles.upper}>{words[0]}</KitText>
          <KitText size="caption" tone="text3" style={styles.upper} align="right">{words[1]}</KitText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12 },
  range: { alignSelf: 'stretch', gap: 8 },
  hit: { height: size.tap, justifyContent: 'center' },
  track: { height: size.moodTrack, overflow: 'hidden' },
  thumb: { position: 'absolute', left: 0, width: size.moodThumb, height: size.moodThumb },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  upper: { textTransform: 'uppercase' },
});
