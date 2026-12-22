// The painted backdrop of a past day, per theme, from Daily Log Next's past-day page (Scene.tsx, 01-main.css):
// - Forest: the day sky (or the weather sky's colours), drifting clouds, two birds, the weather layers and the
//   cherry tree photo, dimmed and misted by the weather.
// - Himalaya: the tall mountain picture with twinkling stars, drifting clouds, birds and the rooftop kite.
// - Volcano: the three volcano pictures with lava that breathes, crater smoke, the core and mould glows and embers.
// Colours and timings live in ../weather/sky.ts. With reduced motion or battery saver everything stands still.
// Left out (no RN equivalent without a new package): CSS blend modes, the lava shimmer, the tree's wind and petals.
import { memo, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import type { ThemeName } from '../theme/palettes';
import {
  BIRD_OPACITY, BIRD_PATH, BIRD_STROKE, birdAt, BIRDS, birdsShow, breatheAt, CLOUD_PATH, CLOUDS, emberAt, forestSky, HM, HM_BIRD_PATHS, HM_BIRDS,
  HM_CLOUDS, HM_DRIFT, HM_FLY, HM_STARS, KITE_SVG, loopAt, puffAt, pulseAt, TREE_FOG, TREE_MAX_W, TREE_RATIO, TREE_VEIL, treeWeather, twinkleAt, VOL,
} from '../weather/sky';
import { useSkyClock } from '../weather/useSkyClock';
import { WxLayers } from '../weather/WxLayers';
import type { WxKind } from '../weather/wx';

const AnimatedImage = Animated.createAnimatedComponent(Image);

const IMG = {
  tree: require('../../assets/theme/tree-cherry.webp'),
  hmTop: require('../../assets/theme/hm-top.webp'),
  hmBot: require('../../assets/theme/hm-bot.webp'),
  top: require('../../assets/theme/top.webp'),
  mid: require('../../assets/theme/mid.webp'),
  bot: require('../../assets/theme/bot.webp'),
  topMask: require('../../assets/theme/top-mask.png'),
  midMask: require('../../assets/theme/mid-mask.png'),
  botMask: require('../../assets/theme/bot-mask.png'),
};

type Props = {
  name: ThemeName;
  /** Page width. */
  width: number;
  /** Forest: where the tree's foot is (the bottom of the sky), from the top of the page. */
  treeBottom: number;
  /** The page colour under the Forest tree. */
  ground: string;
  /** The weather sky's kind, or null when it is off (Forest only, as in DLN). */
  kind: WxKind | null;
  animate: boolean;
};

/** Forest: the tree photo's size on this width (DLN .tod-box, at most 600 wide). */
export function treeSize(width: number): { w: number; h: number } {
  const w = Math.min(width, TREE_MAX_W);
  return { w, h: Math.round(w * TREE_RATIO) };
}

/** How tall the past-day page should at least be, so the whole picture shows (DLN #main-screen min-height). */
export function pageMinHeight(name: ThemeName, width: number): number {
  if (name === 'himalaya') return Math.round(width * HM.pageRatio + HM.pageExtra);
  if (name === 'volcano') return Math.round(width * VOL.pageRatio);
  return 0;
}

/** Room at the end of the page so the bottom picture shows (DLN .theme-end); none on Forest. */
export function pageEnd(name: ThemeName, width: number): number {
  if (name === 'himalaya') return Math.round(width * HM.endRatio);
  if (name === 'volcano') return Math.round(width * VOL.endRatio);
  return 0;
}

/** The space left under the header so the picture shows through (DLN keeps .forest's height). */
export function sceneGap(name: ThemeName, width: number): number {
  if (name === 'himalaya') return HM.gap;
  if (name === 'volcano') return VOL.gap;
  return treeSize(width).h;
}

export const PastDayBackdrop = memo(function PastDayBackdrop(p: Props) {
  const clock = useSkyClock(p.animate);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`past-backdrop-${p.name}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {p.name === 'himalaya' ? <Himalaya width={p.width} clock={clock} /> : p.name === 'volcano' ? <Volcano width={p.width} clock={clock} /> : <Forest {...p} clock={clock} />}
    </View>
  );
});

// ---------- Forest ----------

function Forest({ width, treeBottom, ground, kind, animate, clock }: Props & { clock: SharedValue<number> }) {
  const sky = forestSky(kind);
  const tree = treeSize(width);
  const tw = treeWeather(kind);
  const treeTop = treeBottom - tree.h;
  return (
    <View style={[styles.sky, { height: Math.max(0, treeBottom) }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="pdSky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={sky.top} />
            <Stop offset={1} stopColor={sky.bottom} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#pdSky)" />
      </Svg>
      {CLOUDS.map((c, i) => <Cloud key={i} c={c} color={sky.cloud} width={width} clock={clock} animate={animate} />)}
      {birdsShow(kind) ? BIRDS.map((b, i) => <Bird key={i} b={b} width={width} clock={clock} />) : null}
      <WxLayers kind={kind} width={width} clock={clock} animate={animate} />
      <View style={[styles.abs, { top: treeTop, left: (width - tree.w) / 2, width: tree.w, height: tree.h }]} testID="past-tree">
        <Image source={IMG.tree} style={styles.fill} resizeMode="stretch" />
        {tw.veil ? <View style={[StyleSheet.absoluteFill, { backgroundColor: TREE_VEIL, opacity: tw.veil }]} /> : null}
        <View style={[styles.abs, styles.treeFog, { opacity: tw.fog }]} testID="past-tree-fog">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="pdFog" x1="0" y1="0" x2="0" y2="1">
                <Stop offset={0} stopColor={TREE_FOG} stopOpacity={0} />
                <Stop offset={0.55} stopColor={TREE_FOG} stopOpacity={1} />
                <Stop offset={1} stopColor={TREE_FOG} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width="100%" height="100%" fill="url(#pdFog)" />
          </Svg>
        </View>
        <View style={[styles.abs, styles.treeBase]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="pdBase" x1="0" y1="0" x2="0" y2="1">
                <Stop offset={0} stopColor={ground} stopOpacity={0} />
                <Stop offset={1} stopColor={ground} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width="100%" height="100%" fill="url(#pdBase)" />
          </Svg>
        </View>
      </View>
    </View>
  );
}

function Cloud({ c, color, width, clock, animate }: { c: (typeof CLOUDS)[number]; color: string; width: number; clock: SharedValue<number>; animate: boolean }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: animate ? -200 + (width + 400) * loopAt(clock.get(), c.dur, c.delay) : width * c.still }] }));
  return (
    <Animated.View style={[styles.abs, { top: c.top, left: 0, width: c.width, height: (c.width * 50) / 120, opacity: c.opacity }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 120 50"><Path d={CLOUD_PATH} fill={color} /></Svg>
    </Animated.View>
  );
}

function Bird({ b, width, clock }: { b: (typeof BIRDS)[number]; width: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const at = birdAt(loopAt(clock.get(), b.dur, b.delay), width);
    return { transform: [{ translateX: at.x }, { translateY: at.y }] };
  });
  return (
    <Animated.View style={[styles.abs, { top: b.top, left: 0, width: b.width, height: (b.width * 12) / 26, opacity: BIRD_OPACITY }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 26 12"><Path d={BIRD_PATH} stroke={BIRD_STROKE} strokeWidth={1.8} fill="none" /></Svg>
    </Animated.View>
  );
}

// ---------- Himalaya ----------

function Himalaya({ width, clock }: { width: number; clock: SharedValue<number> }) {
  const topH = Math.round(width * HM.topRatio);
  const botH = Math.round(width * HM.botRatio);
  return (
    <View style={styles.column}>
      <View style={{ width, height: topH }}>
        <Image source={IMG.hmTop} style={styles.fill} resizeMode="stretch" />
        {HM_STARS.map((s, i) => <Star key={i} s={s} width={width} height={topH} clock={clock} />)}
        {HM_CLOUDS.map((c, i) => <HmCloud key={i} c={c} width={width} height={topH} clock={clock} />)}
        <HmBirds width={width} height={topH} clock={clock} />
      </View>
      <View style={[styles.grow, { backgroundColor: HM.fill }]} />
      <View style={{ width, height: botH }}>
        <Image source={IMG.hmBot} style={styles.fill} resizeMode="stretch" />
        <SvgXml xml={KITE_SVG} width="100%" height="100%" style={StyleSheet.absoluteFill} />
      </View>
    </View>
  );
}

function Star({ s, width, height, clock }: { s: (typeof HM_STARS)[number]; width: number; height: number; clock: SharedValue<number> }) {
  const [left, top, delay, dur] = s;
  const style = useAnimatedStyle(() => {
    const k = twinkleAt(loopAt(clock.get(), dur, delay));
    return { opacity: k.opacity, transform: [{ scale: k.scale }] };
  });
  return <Animated.View style={[styles.star, { left: (left / 100) * width - 1.5, top: (top / 100) * height - 1.5, backgroundColor: HM.star }, style]} />;
}

function HmCloud({ c, width, height, clock }: { c: (typeof HM_CLOUDS)[number]; width: number; height: number; clock: SharedValue<number> }) {
  const cw = (c.width / 100) * width;
  const ch = height * 0.032;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: cw * (HM_DRIFT.from + (HM_DRIFT.to - HM_DRIFT.from) * loopAt(clock.get(), c.dur, c.delay)) }] }));
  return (
    <Animated.View style={[styles.abs, { left: 0, top: (c.top / 100) * height, width: cw, height: ch, opacity: c.opacity }, style]}>
      <Glow inner={HM.cloud} outer={HM.cloud} outerOpacity={0} id={`hmc${c.dur}`} />
    </Animated.View>
  );
}

function HmBirds({ width, height, clock }: { width: number; height: number; clock: SharedValue<number> }) {
  const bw = (HM_BIRDS.width / 100) * width;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: bw * (HM_FLY.from + (HM_FLY.to - HM_FLY.from) * loopAt(clock.get(), HM_BIRDS.dur)) }] }));
  return (
    <Animated.View style={[styles.abs, { left: 0, top: (HM_BIRDS.top / 100) * height, width: bw, height: (bw * 24) / 60 }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 60 24">
        {HM_BIRD_PATHS.map((d) => <Path key={d} d={d} stroke={HM.bird} strokeWidth={1.6} strokeLinecap="round" fill="none" />)}
      </Svg>
    </Animated.View>
  );
}

// ---------- Volcano ----------

function Volcano({ width, clock }: { width: number; clock: SharedValue<number> }) {
  const topH = Math.round(width * VOL.topRatio);
  const botH = Math.round(width * VOL.botRatio);
  // The middle picture stretches to fill the page, so its height is only known once it is laid out.
  const [midH, setMidH] = useState(Math.round(width * VOL.midRatio));
  return (
    <View style={styles.column}>
      <Tile pic={IMG.top} mask={IMG.topMask} style={{ width, height: topH }} clock={clock}>
        {[0, -2.3, -4.6].map((d) => <Puff key={d} delay={d} width={width} height={topH} clock={clock} />)}
      </Tile>
      <Tile pic={IMG.mid} mask={IMG.midMask} style={[styles.grow, { width }]} clock={clock} onHeight={setMidH}>
        <PulseGlow g={VOL.core} id="core" width={width} height={midH} clock={clock} />
      </Tile>
      <Tile pic={IMG.bot} mask={IMG.botMask} style={{ width, height: botH }} clock={clock}>
        <PulseGlow g={VOL.mold} id="mold" width={width} height={botH} clock={clock} />
        {VOL.embers.map((e) => <Ember key={e.left} left={e.left} delay={e.delay} height={botH} width={width} clock={clock} />)}
      </Tile>
    </View>
  );
}

/** One volcano picture with its lava glow: the lava mask tinted orange, breathing (DLN .lv-glow lvBreathe 3.2 s). */
function Tile({ pic, mask, style, clock, onHeight, children }: { pic: number; mask: number; style: object; clock: SharedValue<number>; onHeight?: (h: number) => void; children?: ReactNode }) {
  const glow = useAnimatedStyle(() => ({ opacity: breatheAt(loopAt(clock.get(), VOL.breatheS)) }));
  return (
    <View style={[styles.tile, style]} onLayout={onHeight ? (e) => onHeight(Math.round(e.nativeEvent.layout.height)) : undefined}>
      <Image source={pic} style={styles.fill} resizeMode="stretch" />
      <AnimatedImage source={mask} style={[StyleSheet.absoluteFill, styles.fill, { tintColor: VOL.lava }, glow]} resizeMode="stretch" />
      {children}
    </View>
  );
}

function Puff({ delay, width, height, clock }: { delay: number; width: number; height: number; clock: SharedValue<number> }) {
  const size = (VOL.puffAt.width / 100) * width;
  const style = useAnimatedStyle(() => {
    const k = puffAt(loopAt(clock.get(), VOL.puffS, delay));
    return { opacity: k.opacity, transform: [{ translateX: k.dx * width }, { translateY: k.dy * size }, { scale: k.scale }] };
  });
  return (
    <Animated.View style={[styles.abs, { left: (VOL.puffAt.left / 100) * width - size / 2, top: (VOL.puffAt.top / 100) * height - size / 2, width: size, height: size }, style]}>
      <Glow inner={VOL.puff} outer={VOL.puff} outerOpacity={0} id={`puff${delay}`} />
    </Animated.View>
  );
}

function PulseGlow({ g, id, width, height, clock }: { g: typeof VOL.core | typeof VOL.mold; id: string; width: number; height: number; clock: SharedValue<number> }) {
  const w = (g.width / 100) * width;
  const h = w / g.ratio;
  const style = useAnimatedStyle(() => {
    const k = pulseAt(loopAt(clock.get(), g.dur));
    return { opacity: k.opacity, transform: [{ scale: k.scale }] };
  });
  return (
    <Animated.View style={[styles.abs, { left: (g.left / 100) * width - w / 2, top: (g.top / 100) * height - h / 2, width: w, height: h }, style]}>
      <Glow inner={g.inner} outer={g.outer} outerOpacity={1} mid id={id} />
    </Animated.View>
  );
}

function Ember({ left, delay, width, height, clock }: { left: number; delay: number; width: number; height: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const k = emberAt(loopAt(clock.get(), VOL.emberS, delay));
    return { opacity: k.opacity, transform: [{ translateX: k.dx }, { translateY: k.dy }] };
  });
  return <Animated.View style={[styles.ember, { left: (left / 100) * width, top: (VOL.mold.top / 100) * height, backgroundColor: VOL.ember, shadowColor: VOL.emberGlow }, style]} />;
}

/** A soft round glow: `inner` in the middle fading out (CSS radial-gradient closest-side). */
function Glow({ inner, outer, outerOpacity, mid, id }: { inner: string; outer: string; outerOpacity: number; mid?: boolean; id: string }) {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        {mid ? (
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={0} stopColor={inner} />
            <Stop offset={0.6} stopColor={outer} stopOpacity={outerOpacity} />
            <Stop offset={1} stopColor={outer} stopOpacity={0} />
          </RadialGradient>
        ) : (
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={0} stopColor={inner} />
            <Stop offset={0.7} stopColor={outer} stopOpacity={0} />
          </RadialGradient>
        )}
      </Defs>
      <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  fill: { width: '100%', height: '100%' },
  grow: { flex: 1 },
  column: { flex: 1, flexDirection: 'column' },
  sky: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  tile: { position: 'relative', overflow: 'hidden' },
  treeFog: { left: 0, right: 0, top: '40%', height: '36%' },
  treeBase: { left: 0, right: 0, bottom: 0, height: '13%' },
  star: { position: 'absolute', width: 3, height: 3, borderRadius: 2 },
  ember: { position: 'absolute', width: 4, height: 4, borderRadius: 2, shadowOpacity: 1, shadowRadius: 7, elevation: 2 },
});
