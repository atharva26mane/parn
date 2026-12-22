import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedProps, useAnimatedReaction, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { Accelerometer } from 'expo-sensors';
import { FX } from './fxPalette';
import { EMPTY_PATHS, newSim, nextTilt, shakePush, simPlop, simPush, simRipple, simStep, tiltFromAccel, type SimPaths, type SimState } from './liveWater';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** The phone's tilt is read about 12 times a second: enough for the water's spring, light on the battery. */
const TILT_EVERY_MS = 80;

type Props = {
  width: number;
  height: number;
  /** Where the water's top sits, DLN --drop in % (0 full, 100 empty, 120 below the tank). */
  drop: number;
  /** The water body and the darker back wave (water soft and water, or good soft and good once the goal is reached). */
  fill: string;
  wave: string;
  /** Moves only while the Water tab is in front, the app is open and motion is on. Stops on its last frame otherwise. */
  running: boolean;
  /** Bumped by a tap on the water, with where it landed (x in px). */
  taps: SharedValue<{ x: number; n: number }>;
  /** Bumped when water is logged. */
  plops: SharedValue<number>;
};

/**
 * Daily Log Next's live water in the tank: 44 springy columns drawn as SVG paths each frame on the UI thread. It
 * tilts with the phone (accelerometer, only while running), ripples where you tap, splashes when water is logged,
 * sloshes when you shake the phone, and has foam and rising bubbles.
 */
export function LiveWater({ width, height, drop, fill, wave, running, taps, plops }: Props) {
  const [first] = useState(newSim);
  const sim = useSharedValue<SimState>(first);
  const size = useSharedValue({ w: width, h: height });
  const target = useSharedValue(drop / 100);
  const tilt = useSharedValue(0);
  const paths = useSharedValue<SimPaths>(EMPTY_PATHS);

  useEffect(() => { size.set({ w: width, h: height }); }, [size, width, height]);
  useEffect(() => { target.set(drop / 100); }, [target, drop]);

  const frame = useFrameCallback((info) => {
    'worklet';
    const dt = info.timeSincePreviousFrame == null ? 1 : Math.min(2.2, info.timeSincePreviousFrame / 16.7);
    const { w, h } = size.get();
    if (!(w > 0) || !(h > 0)) return;
    // The state object lives on the UI thread; each frame changes it in place.
    paths.set(simStep(sim.get(), dt, info.timestamp / 1000, w, h, target.get(), tilt.get()));
  }, false);
  useEffect(() => {
    frame.setActive(running);
    return () => frame.setActive(false);
  }, [frame, running]);

  // The phone's tilt and shakes, only while the water moves.
  useEffect(() => {
    if (!running) return undefined;
    let last: { x: number; z: number } | null = null;
    let sub: { remove: () => void } | null = null;
    try {
      Accelerometer.setUpdateInterval(TILT_EVERY_MS);
      sub = Accelerometer.addListener(({ x, z }) => {
        const t = nextTilt(tilt.get(), tiltFromAccel(x));
        if (t !== null) tilt.set(t);
        const p = shakePush(last, x, z);
        last = { x, z };
        if (p) {
          const w = size.get().w;
          sim.modify((s) => { 'worklet'; simPush(s, p.dx, p.dy, w); return s; }, false);
        }
      });
    } catch {
      sub = null;
    }
    return () => { sub?.remove(); };
  }, [running, sim, size, tilt]);

  // A tap on the water ripples it there; water logged splashes it (DLN SIM.ripple and SIM.plop).
  useAnimatedReaction(() => taps.get().n, (n, prev) => {
    if (prev != null && n !== prev) simRipple(sim.get(), taps.get().x, size.get().w);
  });
  useAnimatedReaction(() => plops.get(), (n, prev) => {
    if (prev != null && n !== prev) simPlop(sim.get(), size.get().w);
  });

  const back = useAnimatedProps(() => ({ d: paths.get().back || 'M0 0' }));
  const front = useAnimatedProps(() => ({ d: paths.get().front || 'M0 0' }));
  const line = useAnimatedProps(() => ({ d: paths.get().line || 'M0 0' }));
  const foam = useAnimatedProps(() => ({ d: paths.get().foam || 'M0 0', fillOpacity: paths.get().foamA }));
  const band = useAnimatedProps(() => ({ d: paths.get().band || 'M0 0', fillOpacity: paths.get().bandA }));
  const bubbles = useAnimatedProps(() => ({ d: paths.get().bubbles || 'M0 0' }));
  const drops = useAnimatedProps(() => ({ d: paths.get().drops || 'M0 0' }));

  if (!(width > 0) || !(height > 0)) return null;
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="water-live">
      <AnimatedPath animatedProps={back} fill={wave} fillOpacity={0.75} />
      <AnimatedPath animatedProps={front} fill={fill} />
      <AnimatedPath animatedProps={line} fill="none" stroke={FX.simLine} strokeWidth={2} strokeLinejoin="round" />
      <AnimatedPath animatedProps={band} fill={FX.simWhite(1)} />
      <AnimatedPath animatedProps={foam} fill={FX.simWhite(1)} />
      <AnimatedPath animatedProps={bubbles} fill={FX.simBubble} />
      <AnimatedPath animatedProps={drops} fill={wave} />
    </Svg>
  );
}
