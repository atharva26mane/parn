// The shore on Home (Daily Log Next ShoreScene, PR 42), Forest theme only: a full-width strip of sand under the
// week, its top fading into the page. The sea's edge rests higher as today's water grows, seven shells stand for the
// last seven days (a tap opens that day in History) and a crab plays DLN's 15 s story (timeline.ts). It never takes
// Home down: any error shows a short line in its place.
import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { getDb } from '../db';
import { Card, KitText, Tappable } from '../components/kit';
import { useMotionEnabled } from '../theme/motion';
import { useTheme } from '../theme';
import type { Shell } from '../water/walk';
import { sandArt, shellArt, shellTurn } from './art';
import { BODY, CRAB_BOX, CRAB_SCALE, crabPaths, HUMP } from './crab';
import { getShoreAnim, onShoreAnim, SHORE_C, SHORE_HEIGHT, tide } from './shore';
import {
  amp, crabAt, crabShadow, CYCLE, digPatch, edgeZ, exclaim, FAR_V, FLAT, grainAt, GRAINS, HALF_W, HOME, level, loopP, makeCam, project, restZ, RISE,
  SHELL_V, SHELL_X, shellCover, shellLook, shellRise, STILL_T, TIDE_MS, wetZ, zs, type Cam,
} from './timeline';

class ShoreGuard extends Component<{ children: ReactNode; label: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Card testID="home-shore-off"><KitText tone="text2">{this.props.label}</KitText></Card> : this.props.children;
  }
}

type ShoreProps = {
  userId: string;
  list: readonly Shell[];
  total: number;
  goal: number;
  /** Kept for Home; the strip has no sky of its own any more (DLN lets the page show through). */
  now?: Date;
  onOpenDay: (key: string) => void;
  /** False while Home is not the open tab, the app is in the background or the shore is scrolled off screen. */
  active?: boolean;
};

export function ShoreStrip(props: ShoreProps) {
  const { t } = useTranslation();
  return (
    <ShoreGuard label={t('shore.stopped')}>
      <ShoreInner {...props} />
    </ShoreGuard>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The clock runs 40 loops before it starts again, at a moment when the wave is in and its edge is under the fade. */
export const SPAN = CYCLE * 40;
/** Room above and below the sea's edge for its wobble. */
const PAD = 70;
/** Edge points across the strip, in world units (wider than the strip, because far away more of the sand shows). */
const EDGE_N = 32;
const EDGE_X = 8.5;

/** One frame of the story: the clock, where the loop is, the wave and the wet line. */
type Frame = { still: boolean; t: number; p: number; front: number; a: number; wet: number };

/** A small round dot as path commands (for sand grains). */
function dotPath(x: number, y: number, r: number): string {
  'worklet';
  const R = r.toFixed(1);
  return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${R} ${R} 0 1 0 ${(2 * r).toFixed(1)} 0a${R} ${R} 0 1 0 ${(-2 * r).toFixed(1)} 0`;
}

function ShoreInner({ userId, list, total, goal, onOpenDay, active = true }: ShoreProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { width: w } = useWindowDimensions();
  const H = SHORE_HEIGHT;
  const motion = useMotionEnabled();
  const [animOn, setAnimOn] = useState(true);
  useEffect(() => {
    let live = true;
    void getDb().then((db) => getShoreAnim(db, userId)).then((v) => { if (live) setAnimOn(v); }).catch(() => undefined);
    const off = onShoreAnim((v) => { if (live) setAnimOn(v); });
    return () => { live = false; off(); };
  }, [userId]);

  const pct = tide(total, goal);
  const frac = pct / 100;
  // Still with Reduce Motion, battery saver or the Settings switch off; paused while nobody can see the shore.
  const still = !(motion && animOn);
  const running = !still && active;

  const cam = useMemo(() => makeCam(w, H), [w, H]);
  const mid = project(cam, 0, 0, 0).s;
  const art = useMemo(() => sandArt(cam), [cam]);

  // The clock (seconds) runs on the UI thread from 0 to SPAN and over again. While the shore is out of sight it
  // stops and keeps its place in `offset`; it goes back to 0 when motion is turned off, as DLN restarts its clock
  // when animation comes back on.
  const clock = useSharedValue(0);
  const offset = useSharedValue(0);
  const stillV = useSharedValue(still ? 1 : 0);
  // DLN starts the tide at 0 and lets it rise to today's level; with nothing moving it shows the level at once.
  const tideV = useSharedValue(still ? frac : 0);
  useEffect(() => {
    stillV.set(still ? 1 : 0);
    if (still) {
      cancelAnimation(clock);
      clock.set(0);
      offset.set(0);
      return;
    }
    if (!active) return;
    clock.set(0);
    clock.set(withRepeat(withTiming(SPAN, { duration: SPAN * 1000, easing: Easing.linear }), -1, false));
    return () => {
      cancelAnimation(clock);
      offset.set((offset.get() + clock.get()) % SPAN);
      clock.set(0);
    };
  }, [still, active, clock, offset, stillV]);
  useEffect(() => {
    tideV.set(still ? frac : withTiming(frac, { duration: TIDE_MS, easing: Easing.out(Easing.exp) }));
  }, [frac, still, tideV]);

  const frame = useDerivedValue<Frame>(() => {
    const isStill = stillV.get() === 1;
    const time = isStill ? STILL_T : (offset.get() + clock.get()) % SPAN;
    const p = isStill ? -1 : loopP(time);
    const lv = isStill ? 0 : level(p);
    const rest = restZ(cam, tideV.get());
    const front = rest + (zs(cam, FAR_V) - rest) * lv;
    return { still: isStill, t: time, p, front, a: amp(lv), wet: isStill ? rest : wetZ(cam, rest, p) };
  });

  // The sea's edge across the strip, relative to where it crosses the middle (the sea layer moves with that point).
  const edge = useDerivedValue(() => {
    const f = frame.value;
    const fy = project(cam, 0, 0, f.front).y;
    let line = '';
    let lace = '';
    let waves = '';
    for (let i = 0; i <= EDGE_N; i++) {
      const x = -EDGE_X + (2 * EDGE_X * i) / EDGE_N;
      const q = project(cam, x, 0, edgeZ(f.front, f.a, x, f.t));
      const y = q.y - fy + PAD;
      const cmd = i ? 'L' : 'M';
      line += `${cmd}${q.x.toFixed(1)} ${y.toFixed(1)}`;
      lace += `${cmd}${q.x.toFixed(1)} ${(y + 0.45 * FLAT * q.s).toFixed(1)}`;
    }
    // DLN's wave lines: crests of sin(d * 7 - t * 0.7), drawn from 0.5 to 2.2 units out into the sea
    const turn = Math.PI * 2;
    const first = ((((Math.PI / 2 + f.t * 0.7) % turn) + turn) % turn) / 7;
    for (let d = first; d < 2.2; d += turn / 7) {
      if (d < 0.5) continue;
      for (let i = 0; i <= EDGE_N; i++) {
        const x = -EDGE_X + (2 * EDGE_X * i) / EDGE_N;
        const q = project(cam, x, 0, edgeZ(f.front, f.a, x, f.t) + d);
        waves += `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${(q.y - fy + PAD).toFixed(1)}`;
      }
    }
    return { fy, line, lace, waves };
  });

  const seaStyle = useAnimatedStyle(() => ({ transform: [{ translateY: edge.value.fy - PAD }] }));
  const seaBody = useAnimatedProps(() => ({ d: `${edge.value.line}L${w + 40} ${H + 2 * PAD}L-40 ${H + 2 * PAD}Z` }));
  const seaFoam = useAnimatedProps(() => ({ d: edge.value.line }));
  const seaLace = useAnimatedProps(() => ({ d: edge.value.lace }));
  const seaWaves = useAnimatedProps(() => ({ d: edge.value.waves || 'M0 0' }));

  // Wet sand: a soft band from 0.15 units above DLN's wet line to 0.9 below it, then solid.
  const wetBand = 1.05 * FLAT * mid;
  const wetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: project(cam, 0, 0, frame.value.wet - 0.15).y }] }));

  const hole = project(cam, HOME.x, 0, zs(cam, HOME.v));
  const digStyle = useAnimatedStyle(() => ({ opacity: frame.value.still ? 0 : digPatch(frame.value.p) }));

  // Sand thrown up while the crab digs, in DLN's two colours.
  const grains = useDerivedValue(() => {
    const f = frame.value;
    let light = '';
    let dark = '';
    if (!f.still) {
      for (let i = 0; i < GRAINS.length; i++) {
        const g = GRAINS[i];
        const at = grainAt(cam, g, f.p);
        if (!at) continue;
        const q = project(cam, at.x, at.y, at.z);
        if (g.dark) dark += dotPath(q.x, q.y, g.r * q.s);
        else light += dotPath(q.x, q.y, g.r * q.s);
      }
    }
    return { light: light || 'M0 0', dark: dark || 'M0 0' };
  });
  const lightGrains = useAnimatedProps(() => ({ d: grains.value.light }));
  const darkGrains = useAnimatedProps(() => ({ d: grains.value.dark }));

  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const dayName = (wd: number) => new Date(2024, 0, 7 + wd).toLocaleDateString(i18n.language, { weekday: 'short' });
  const slots = useMemo(
    () => SHELL_X.map((sx, i) => {
      const x = sx * HALF_W * 0.95;
      const z = zs(cam, SHELL_V[i]);
      const at = project(cam, x, 0, z);
      return { x, z, px: at.x, py: at.y, s: at.s, art: shellArt(shellTurn(i)) };
    }),
    [cam],
  );

  return (
    <View style={[styles.wrap, { width: w, height: H }]} testID="home-shore" accessibilityLabel={t('shore.label', { pct })}>
      <Svg width={w} height={H} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sand" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={SHORE_C.sandTop} />
            <Stop offset="1" stopColor={SHORE_C.sandBottom} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={H} fill="url(#sand)" />
        {art.patches.map((p, i) => <Ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={SHORE_C.ripple} opacity={0.16} />)}
        <Path d={art.ripples} stroke={SHORE_C.ripple} strokeWidth={1.2} fill="none" opacity={0.35} />
        <Path d={art.dark} fill={SHORE_C.speck} opacity={0.3} />
        <Path d={art.light} fill={SHORE_C.light} opacity={0.6} />
      </Svg>

      <Animated.View pointerEvents="none" style={[styles.layer, { height: H + wetBand }, wetStyle]}>
        <Svg width={w} height={H + wetBand}>
          <Defs>
            <LinearGradient id="wet" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={SHORE_C.wet} stopOpacity={0} />
              <Stop offset="1" stopColor={SHORE_C.wet} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={wetBand} fill="url(#wet)" />
          <Rect x={0} y={wetBand - 0.5} width={w} height={H + 1} fill={SHORE_C.wet} />
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.abs, { left: hole.x - 0.9 * hole.s, top: hole.y - 0.9 * FLAT * hole.s }, digStyle]}>
        <Blob w={1.8 * hole.s} h={1.8 * FLAT * hole.s} color={SHORE_C.dig} id="dig" />
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.layer, { height: H + 2 * PAD }, seaStyle]}>
        <Svg width={w} height={H + 2 * PAD}>
          <Defs>
            {/* DLN: shallow and 35% see-through at the edge, 93% by 2.2 units in, deep by 4 units */}
            <LinearGradient id="sea" x1="0" y1={PAD} x2="0" y2={PAD + 4 * FLAT * mid} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={SHORE_C.shallow} stopOpacity={0.35} />
              <Stop offset="0.55" stopColor={SHORE_C.mid} stopOpacity={0.93} />
              <Stop offset="1" stopColor={SHORE_C.deep} stopOpacity={0.93} />
            </LinearGradient>
          </Defs>
          <AnimatedPath d="M0 0" animatedProps={seaBody} fill="url(#sea)" testID="home-shore-sea" />
          <AnimatedPath d="M0 0" animatedProps={seaWaves} fill="none" stroke={SHORE_C.foam} strokeWidth={1.4} opacity={0.28} />
          <AnimatedPath d="M0 0" animatedProps={seaLace} fill="none" stroke={SHORE_C.foam} strokeWidth={2.4} strokeDasharray="2 7" strokeLinecap="round" opacity={0.5} />
          <AnimatedPath d="M0 0" animatedProps={seaFoam} fill="none" stroke={SHORE_C.foam} strokeWidth={0.3 * FLAT * mid} strokeLinejoin="round" opacity={0.85} />
        </Svg>
      </Animated.View>

      {list.map((s, i) => (
        <ShellView key={s.key} i={i} slot={slots[i]} cap={s.met ? 1 : 0.5} label={dayName(s.weekday)} frame={frame} />
      ))}

      <CrabView frame={frame} cam={cam} running={running} />

      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={w} height={H}>
          <AnimatedPath d="M0 0" animatedProps={lightGrains} fill={SHORE_C.sandTop} />
          <AnimatedPath d="M0 0" animatedProps={darkGrains} fill={SHORE_C.speck} />
        </Svg>
      </View>

      {/* DLN: the strip's top 34% fades into the page */}
      <View pointerEvents="none" style={styles.fade}>
        <Svg width={w} height={H * 0.34}>
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.bg} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={H * 0.34} fill="url(#fade)" />
        </Svg>
      </View>

      {list.map((s, i) => {
        const slot = slots[i];
        const size = Math.max(44, 1.1 * slot.s);
        const note = s.empty ? t('waterScreen.shore.nothing') : s.met ? t('waterScreen.shore.met', { ml: fmt(s.ml) }) : t('waterScreen.shore.ml', { ml: fmt(s.ml) });
        return (
          <Tappable
            key={s.key}
            label={`${dayName(s.weekday)}, ${note}`}
            hint={t('waterScreen.shore.hint')}
            onPress={() => onOpenDay(s.key)}
            style={[styles.abs, { left: slot.px - size / 2, top: slot.py - 0.25 * slot.s - size / 2, width: size, height: size }]}
            testID={`home-shell-${s.key}`}
          >
            <View />
          </Tappable>
        );
      })}
    </View>
  );
}

/** DLN's soft round shadow (a radial fade), as a flat ellipse on the sand. */
function Blob({ w, h, color, id }: { w: number; h: number; color: string; id: string }) {
  return (
    <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0.05" stopColor={color} stopOpacity={0.5} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

type Slot = { x: number; z: number; px: number; py: number; s: number; art: ReturnType<typeof shellArt> };

/** One day's shell: rises out of the sand in turn, hides under the wave, and is half see-through on a day the goal was missed. */
function ShellView({ i, slot, cap, label, frame }: { i: number; slot: Slot; cap: number; label: string; frame: SharedValue<Frame> }) {
  const k = (slot.s * 0.68) / 100; // px per shell unit when fully risen
  const box = 170 * k;
  const look = useDerivedValue(() => {
    const f = frame.value;
    const rise = f.still ? 1 : shellRise(f.p, i);
    const cover = shellCover(slot.z, edgeZ(f.front, f.a, slot.x, f.t));
    return shellLook(rise, cover, cap);
  });
  const shellStyle = useAnimatedStyle(() => {
    const l = look.value;
    return { opacity: l.opacity, transform: [{ translateY: -l.sink * RISE * slot.s }, { scale: l.scale / 0.68 }] };
  });
  const shadowStyle = useAnimatedStyle(() => ({ opacity: look.value.shadow }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: look.value.label }));
  const sw = 1.4 * slot.s;
  const sh = 1.4 * FLAT * slot.s;
  const below = 0.12 * slot.s;
  const fs = Math.max(10, 0.3 * slot.s);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`shore-shell-art-${i}`}>
      <Animated.View style={[styles.abs, { left: slot.px + 0.05 * slot.s - sw / 2, top: slot.py - 0.2 * FLAT * slot.s - sh / 2 }, shadowStyle]}>
        <Blob w={sw} h={sh} color={SHORE_C.shadow} id={`shadow${i}`} />
      </Animated.View>
      {/* the sand hides the part of a rising shell that is still under it */}
      <View style={[styles.clip, { left: slot.px - box / 2, top: slot.py - box / 2, width: box, height: box / 2 + below }]}>
        <Animated.View style={[{ width: box, height: box }, shellStyle]}>
          <Svg width={box} height={box} viewBox="-85 -85 170 170">
            <Defs>
              <RadialGradient id={`shell${i}`} cx="0" cy="0" rx="80" ry="80" fx="0" fy="0" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={SHORE_C.shellHinge} />
                <Stop offset="0.35" stopColor={SHORE_C.shell} />
                <Stop offset="1" stopColor={SHORE_C.shellRim} />
              </RadialGradient>
            </Defs>
            <Path d={slot.art.ears} fill={SHORE_C.shellEar} />
            <Path d={slot.art.outline} fill={`url(#shell${i})`} stroke={SHORE_C.shellStripe} strokeWidth={1.2} strokeOpacity={0.5} />
            <Path d={slot.art.stripes} fill={SHORE_C.shellStripe} opacity={0.55} />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={[styles.abs, { left: slot.px - 40, top: slot.py + 0.3 * slot.s - fs / 2, width: 80, height: fs + 6 }, labelStyle]}>
        <Svg width={80} height={fs + 6}>
          <SvgText x={40} y={fs} fontSize={fs} fontWeight="700" textAnchor="middle" stroke={SHORE_C.labelEdge} strokeWidth={3} strokeLinejoin="round" fill={SHORE_C.labelEdge}>{label}</SvgText>
          <SvgText x={40} y={fs} fontSize={fs} fontWeight="700" textAnchor="middle" fill={SHORE_C.label}>{label}</SvgText>
        </Svg>
      </Animated.View>
    </View>
  );
}

const HIDDEN = { thigh: 'M0 0', shin: 'M0 0', knee: 'M0 0', upper: 'M0 0', fore: 'M0 0', palm: 'M0 0', finger: 'M0 0', stalk: 'M0 0', eye: 'M0 0', shine: 'M0 0' };

/** DLN's crab, drawn flat: still body and hump, legs, claws and eyes that move each frame, a shadow and a "!". */
function CrabView({ frame, cam, running }: { frame: SharedValue<Frame>; cam: Cam; running: boolean }) {
  const s = project(cam, HOME.x, 0, zs(cam, HOME.v)).s; // px per world unit near the hole
  const k = (s * CRAB_SCALE) / 100; // px per crab unit
  const boxW = CRAB_BOX.w * k;
  const boxH = CRAB_BOX.h * k;
  const above = -CRAB_BOX.y * k + 0.7 * s;
  const below = 0.3 * s;

  const crab = useDerivedValue(() => {
    const f = frame.value;
    const c = crabAt(cam, f.still ? -1 : f.p, f.t);
    const g = project(cam, c.x, 0, c.z);
    return { ...c, gx: g.x, gy: g.y, bang: !f.still && exclaim(c, f.p) };
  });
  const parts = useDerivedValue(() => {
    const c = crab.value;
    if (!c.vis) return HIDDEN;
    return crabPaths(frame.value.t, c.sway, c.swing, c.up, c.scared);
  });
  const outer = useAnimatedStyle(() => {
    const c = crab.value;
    return { opacity: c.vis ? 1 : 0, transform: [{ translateX: c.gx }, { translateY: c.gy }] };
  });
  // DLN rotation.z = sway * 0.5 (the y turn is in crabPaths); RN turns clockwise, three.js the other way.
  const body = useAnimatedStyle(() => {
    const c = crab.value;
    return { transform: [{ translateY: -c.y * RISE * s }, { rotate: `${-c.sway * 0.5}rad` }] };
  });
  const shadow = useAnimatedStyle(() => ({ opacity: crabShadow(crab.value.y) }));
  const bang = useAnimatedStyle(() => {
    const c = crab.value;
    return { opacity: c.bang ? 1 : 0, transform: [{ translateY: -(1.9 + c.y) * RISE * s }] };
  });
  const thigh = useAnimatedProps(() => ({ d: parts.value.thigh }));
  const shin = useAnimatedProps(() => ({ d: parts.value.shin }));
  const knee = useAnimatedProps(() => ({ d: parts.value.knee }));
  const upper = useAnimatedProps(() => ({ d: parts.value.upper }));
  const fore = useAnimatedProps(() => ({ d: parts.value.fore }));
  const palm = useAnimatedProps(() => ({ d: parts.value.palm }));
  const finger = useAnimatedProps(() => ({ d: parts.value.finger }));
  const stalk = useAnimatedProps(() => ({ d: parts.value.stalk }));
  const eye = useAnimatedProps(() => ({ d: parts.value.eye }));
  const shine = useAnimatedProps(() => ({ d: parts.value.shine }));
  const bw = 1.7 * s;
  const bh = 1.7 * FLAT * s;
  const fs = 0.5 * s;

  return (
    <Animated.View pointerEvents="none" style={[styles.crabAt, outer]} testID="home-crab-story" nativeID={running ? 'shore-moving' : 'shore-still'}>
      <Animated.View style={[styles.abs, { left: -bw / 2, top: 0.05 * FLAT * s - bh / 2 }, shadow]}>
        <Blob w={bw} h={bh} color={SHORE_C.shadow} id="crabShadow" />
      </Animated.View>
      {/* the sand hides the crab below its surface while it digs */}
      <View style={[styles.clip, { left: -boxW / 2, top: -above, width: boxW, height: above + below }]}>
        <Animated.View style={[styles.abs, { left: 0, top: above + CRAB_BOX.y * k, width: boxW, height: boxH }, body]}>
          <Svg width={boxW} height={boxH} viewBox={`${CRAB_BOX.x} ${CRAB_BOX.y} ${CRAB_BOX.w} ${CRAB_BOX.h}`}>
            <Defs>
              <RadialGradient id="crabBody" cx="0" cy={BODY.cy - 18} rx={BODY.rx * 1.05} ry={BODY.ry * 1.3} fx="0" fy={BODY.cy - 18} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={SHORE_C.crabDark} />
                <Stop offset="0.55" stopColor={SHORE_C.crab} />
                <Stop offset="1" stopColor={SHORE_C.crabEdge} />
              </RadialGradient>
            </Defs>
            <AnimatedPath d="M0 0" animatedProps={thigh} stroke={SHORE_C.crabLeg} strokeWidth={8} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={shin} stroke={SHORE_C.crabShin} strokeWidth={5.5} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={knee} fill={SHORE_C.crabDark} />
            <Ellipse cx={0} cy={BODY.cy + 6} rx={BODY.rx * 0.96} ry={BODY.ry * 0.95} fill={SHORE_C.crabBelly} />
            <Ellipse cx={0} cy={BODY.cy} rx={BODY.rx} ry={BODY.ry} fill="url(#crabBody)" />
            <Ellipse cx={0} cy={HUMP.cy} rx={HUMP.rx} ry={HUMP.ry} fill={SHORE_C.crabDark} opacity={0.55} />
            <AnimatedPath d="M0 0" animatedProps={upper} stroke={SHORE_C.crabLeg} strokeWidth={9} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={fore} stroke={SHORE_C.crabShin} strokeWidth={8} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={palm} fill={SHORE_C.crabShin} />
            <AnimatedPath d="M0 0" animatedProps={finger} stroke={SHORE_C.crabShin} strokeWidth={10} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={stalk} stroke={SHORE_C.crabDark} strokeWidth={5} strokeLinecap="round" fill="none" />
            <AnimatedPath d="M0 0" animatedProps={eye} fill={SHORE_C.eye} />
            <AnimatedPath d="M0 0" animatedProps={shine} fill={SHORE_C.shine} />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={[styles.abs, { left: -fs, top: -fs, width: fs * 2, height: fs * 2 }, bang]}>
        <Svg width={fs * 2} height={fs * 2}>
          <SvgText x={fs} y={fs * 1.35} fontSize={fs * 1.1} fontWeight="700" textAnchor="middle" stroke={SHORE_C.labelEdge} strokeWidth={3} strokeLinejoin="round" fill={SHORE_C.labelEdge}>!</SvgText>
          <SvgText x={fs} y={fs * 1.35} fontSize={fs * 1.1} fontWeight="700" textAnchor="middle" fill={SHORE_C.label}>!</SvgText>
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // DLN .hx-shore: margin 0 -16px (Home's page padding), no card and no corners.
  wrap: { marginHorizontal: -16, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, right: 0, top: 0 },
  abs: { position: 'absolute' },
  clip: { position: 'absolute', overflow: 'hidden' },
  crabAt: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible' },
  fade: { position: 'absolute', left: 0, top: 0 },
});
