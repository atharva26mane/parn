import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { runOnJS } from 'react-native-reanimated';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme/core';
import { useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { KitText } from './KitText';
import { approach, colorAt, face, liftStops, MOOD_STEPS, outline, pathFrom, toT, VIEWBOX } from './moodShape';

/** The five theme colours the shape moves through, low to high, as in Daily Log. */
function useStops(): string[] {
  const { colors, dark } = useTheme();
  return useMemo(() => liftStops([colors.catSleep, colors.catMood, colors.water, colors.good, colors.warn], dark), [colors, dark]);
}

/**
 * Daily Log's mood shape: one outline that morphs from a heavy blob (1) to a sun (5), with a face.
 * It glides to a new value and breathes gently; both stop when motion is off (Reduce Motion or battery saver).
 */
export function MoodShape({ value, width = size.moodArt, label }: { value: number; width?: number; label?: string }) {
  const { colors } = useTheme();
  const stops = useStops();
  const motion = useMotionEnabled();
  const [frame, setFrame] = useState({ shown: value, ph: 0 });
  const target = useRef(value);
  useEffect(() => { target.current = value; }, [value]);
  useEffect(() => {
    if (!motion) return;
    let raf = 0;
    const loop = () => {
      setFrame((f) => ({ shown: approach(f.shown, target.current), ph: f.ph + 0.035 }));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [motion]);
  const shown = motion ? frame.shown : value;
  const t = toT(shown);
  const body = useMemo(() => pathFrom(outline(t, motion ? frame.ph : 0)), [t, motion, frame.ph]);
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
