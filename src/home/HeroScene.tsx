// The Home hero's landscape with Daily Log Next's scene motion (14-home-hero-css.css "motion in the scene"):
// twinkling stars at dusk and night, fireflies on Forest nights, drifting mist (Forest) and clouds (Himalaya),
// and on Volcano the lava glow, rising smoke and embers. The still parts are SvgXml layers; the moving parts
// sit between them at their old depth and run on the UI thread.
// Motion stops (the plain old picture, as DLN shows under reduced motion) when the phone asks for reduced
// motion or battery saver is on, and the clock pauses while Home is not the open tab or the app is in the background.
import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { C } from '../dln/design/jsPalette';
import { useMotionEnabled } from '../theme/motion';
import { heroLayers, heroScene, layerXml, type HeroFx, type HeroPart, type HeroTheme } from './hero';
import { driftX, emberAt, ffAt, glowAt, HERO_FX_PERIOD, pathCmds, scaledPath, smokeAt, twOpacity } from './heroFx';

const ACircle = Animated.createAnimatedComponent(Circle);
const AEllipse = Animated.createAnimatedComponent(Ellipse);
const APath = Animated.createAnimatedComponent(Path);
const ARect = Animated.createAnimatedComponent(Rect);

/** The clock runs ahead this far in one go (two days); it never needs to wrap while someone looks. */
const CLOCK_SPAN_S = 2 * 24 * 3600;

type T = SharedValue<number>;

function Star({ f, time }: { f: Extract<HeroFx, { k: 'tw' }>; time: T }) {
  const props = useAnimatedProps(() => ({ opacity: twOpacity(time.get(), f.delay) }));
  return <ACircle cx={f.cx} cy={f.cy} r={f.r} fill={C.c_fff} animatedProps={props} />;
}

function Firefly({ f, time }: { f: Extract<HeroFx, { k: 'ff' }>; time: T }) {
  const props = useAnimatedProps(() => {
    const a = ffAt(time.get(), f.delay);
    return { cx: f.cx + a.dx, cy: f.cy + a.dy, opacity: a.opacity };
  });
  return <ACircle r={1.6} fill={C.c_ffe98a} animatedProps={props} />;
}

function Mist({ f, time, grad }: { f: Extract<HeroFx, { k: 'mist' }>; time: T; grad: string }) {
  const props = useAnimatedProps(() => ({ x: f.x + driftX(time.get(), HERO_FX_PERIOD.mist, 0) }));
  return <ARect y={f.y} width={f.w} height={f.h} fill={`url(#${grad})`} animatedProps={props} />;
}

function Cloud({ f, time }: { f: Extract<HeroFx, { k: 'cloud' }>; time: T }) {
  const props = useAnimatedProps(() => ({ cx: f.cx + driftX(time.get(), HERO_FX_PERIOD.cloud, f.delay) }));
  return <AEllipse cy={f.cy} rx={f.rx} ry={f.ry} fill={C.c_fff} opacity={f.opacity} animatedProps={props} />;
}

function GlowEllipse({ f, time, grad }: { f: Extract<HeroFx, { k: 'glowE' }>; time: T; grad: string }) {
  const props = useAnimatedProps(() => {
    const g = glowAt(time.get(), 0);
    return { rx: f.rx * g.scale, ry: f.ry * g.scale, opacity: g.opacity };
  });
  return <AEllipse cx={f.cx} cy={f.cy} fill={`url(#${grad})`} animatedProps={props} />;
}

function GlowPath({ f, time }: { f: Extract<HeroFx, { k: 'glowP' }>; time: T }) {
  const cmds = useMemo(() => pathCmds(f.d), [f.d]);
  const pts = f.pts;
  const props = useAnimatedProps(() => {
    const g = glowAt(time.get(), f.delay);
    return { d: scaledPath(pts, cmds, g.scale), strokeWidth: f.width * g.scale, opacity: g.opacity };
  });
  return <APath d={f.d} stroke={f.stroke} fill="none" strokeLinecap="round" animatedProps={props} />;
}

function Smoke({ f, time }: { f: Extract<HeroFx, { k: 'smoke' }>; time: T }) {
  const props = useAnimatedProps(() => {
    const a = smokeAt(time.get(), f.delay);
    return { cx: f.cx + a.dx, cy: f.cy + a.dy, r: f.r * a.scale, opacity: a.opacity };
  });
  return <ACircle fill={C.c_6a5a5e} animatedProps={props} />;
}

function Ember({ f, time }: { f: Extract<HeroFx, { k: 'ember' }>; time: T }) {
  const props = useAnimatedProps(() => {
    const a = emberAt(time.get(), f.delay);
    return { cx: f.cx + a.dx, cy: f.cy + a.dy, opacity: a.opacity };
  });
  return <ACircle r={1.3} fill={C.c_ffb35a} animatedProps={props} />;
}

function Fx({ f, time, id }: { f: HeroFx; time: T; id: string }) {
  switch (f.k) {
    case 'tw': return <Star f={f} time={time} />;
    case 'ff': return <Firefly f={f} time={time} />;
    case 'mist': return <Mist f={f} time={time} grad={`${id}m`} />;
    case 'cloud': return <Cloud f={f} time={time} />;
    case 'glowE': return <GlowEllipse f={f} time={time} grad={`${id}l`} />;
    case 'glowP': return <GlowPath f={f} time={time} />;
    case 'smoke': return <Smoke f={f} time={time} />;
    case 'ember': return <Ember f={f} time={time} />;
  }
}

/** The landscape behind the hero. `active`: Home is the open tab and the app is in front. */
export const HeroScene = memo(function HeroScene({ th, pt, active }: { th: HeroTheme; pt: HeroPart; active: boolean }) {
  const animate = useMotionEnabled();
  const time = useSharedValue(0);
  const run = animate && active;
  useEffect(() => {
    if (!run) {
      cancelAnimation(time);
      return;
    }
    const from = time.get();
    time.set(withTiming(from + CLOCK_SPAN_S, { duration: CLOCK_SPAN_S * 1000, easing: Easing.linear }));
    return () => cancelAnimation(time);
  }, [run, time]);
  const xml = useMemo(() => (animate ? '' : heroScene(th, pt)), [animate, th, pt]);
  const layers = useMemo(() => (animate ? heroLayers(th, pt) : []), [animate, th, pt]);
  const id = `fx${th}${pt}`;

  if (!animate) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="home-hero-scene-still">
        <SvgXml xml={xml} width="100%" height="100%" />
      </View>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="home-hero-scene">
      {layers.map((l, i) =>
        l.kind === 'svg' ? (
          <SvgXml key={i} xml={layerXml(th, pt, l.body)} width="100%" height="100%" style={StyleSheet.absoluteFill} />
        ) : (
          <Svg key={i} viewBox="0 0 400 250" preserveAspectRatio="xMidYMax slice" width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={C.c_fff} stopOpacity={0} />
                <Stop offset="0.5" stopColor={C.c_fff} stopOpacity={0.22} />
                <Stop offset="1" stopColor={C.c_fff} stopOpacity={0} />
              </LinearGradient>
              <RadialGradient id={`${id}l`}>
                <Stop offset="0" stopColor={C.c_ffb347} stopOpacity={0.95} />
                <Stop offset="0.5" stopColor={C.c_ff6a2a} stopOpacity={0.45} />
                <Stop offset="1" stopColor={C.c_ff4a1a} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {l.fx.map((f, j) => <Fx key={j} f={f} time={time} id={id} />)}
          </Svg>
        ),
      )}
    </View>
  );
});
