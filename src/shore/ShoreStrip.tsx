// The shore on Home (Daily Log Next ShoreScene, PR 42), Forest theme only: sky by the time of day, pines, the sea
// at today's tide, seven shells for the last seven days (a tap opens that day in History) and a crab that digs up,
// walks and dances at the goal. It never takes Home down: any error shows a short line in its place.
import { Component, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { getDb } from '../db';
import { Card, KitText, Tappable } from '../components/kit';
import { useMotionEnabled } from '../theme/motion';
import { useTheme } from '../theme';
import { mix, sky, skyT, type Shell } from '../water/walk';
import { crabMood, getShoreAnim, SHORE_C, onShoreAnim, SAND_Y, seaY, shellX, SHORE_H, SHORE_W, tide } from './shore';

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
  now: Date;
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

const PINES: [number, number][] = [[20, 46], [52, 34], [88, 52], [270, 40], [300, 56], [334, 38]];
const SHELL = 'M0 -9 C-7 -8 -10 -2 -8 4 C-6 8 -3 9 0 9 C3 9 6 8 8 4 C10 -2 7 -8 0 -9Z';

function ShoreInner({ userId, list, total, goal, now, onOpenDay, active = true }: ShoreProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius, dark } = useTheme();
  const { width: winW } = useWindowDimensions();
  const motion = useMotionEnabled();
  const [animOn, setAnimOn] = useState(true);
  useEffect(() => {
    let live = true;
    void getDb().then((db) => getShoreAnim(db, userId)).then((v) => { if (live) setAnimOn(v); }).catch(() => undefined);
    const off = onShoreAnim((v) => { if (live) setAnimOn(v); });
    return () => { live = false; off(); };
  }, [userId]);

  const w = Math.max(240, winW - 32);
  const scale = w / SHORE_W;
  const h = SHORE_H * scale;
  const pct = tide(total, goal);
  const sea = seaY(pct);
  const mood = crabMood(pct);
  const min = now.getHours() * 60 + now.getMinutes() + (now.getHours() < 4 ? 1440 : 0);
  const [top, bottom] = sky(skyT(min));
  // Nothing moves with Reduce Motion, battery saver, the Settings switch off, or when nobody can see the shore.
  const animate = motion && animOn && active;

  // The crab: walks left and right, dances at the goal, and peeks from the sand before any water.
  const x = useSharedValue(0);
  const rot = useSharedValue(0);
  const dy = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(x);
    cancelAnimation(rot);
    cancelAnimation(dy);
    x.value = 0;
    rot.value = 0;
    dy.value = mood === 'dig' ? 8 : 0;
    if (!animate) return;
    if (mood === 'walk') x.value = withRepeat(withSequence(withTiming(40, { duration: 2400, easing: Easing.inOut(Easing.quad) }), withTiming(-40, { duration: 2400, easing: Easing.inOut(Easing.quad) })), -1, true);
    if (mood === 'dance') {
      rot.value = withRepeat(withSequence(withTiming(-14, { duration: 260 }), withTiming(14, { duration: 260 })), -1, true);
      dy.value = withRepeat(withSequence(withTiming(-6, { duration: 260 }), withTiming(0, { duration: 260 })), -1, true);
    }
    if (mood === 'dig') dy.value = withRepeat(withSequence(withTiming(2, { duration: 900 }), withTiming(8, { duration: 900 })), -1, true);
  }, [animate, mood, x, rot, dy]);
  const crabStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: dy.value }, { rotate: `${rot.value}deg` }] }));

  const sand = dark ? SHORE_C.sandNight : SHORE_C.sand;
  const seaTop = mix(colors.water, SHORE_C.foam, 0.25);
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const dayName = (wd: number) => new Date(2024, 0, 7 + wd).toLocaleDateString(i18n.language, { weekday: 'short' });

  return (
    <View style={[styles.wrap, { height: h, borderRadius: radius.card }]} testID="home-shore" accessibilityLabel={t('shore.label', { pct })}>
      <Svg width={w} height={h} viewBox={`0 0 ${SHORE_W} ${SHORE_H}`}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
          <LinearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={seaTop} />
            <Stop offset="1" stopColor={colors.water} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={SHORE_W} height={SHORE_H} fill="url(#sky)" />
        <G opacity={0.9}>
          {PINES.map(([px, ph]) => (
            <Path key={px} d={`M${px} ${SEA_TOPLINE - ph} L${px + ph * 0.3} ${SEA_TOPLINE} L${px - ph * 0.3} ${SEA_TOPLINE} Z`} fill={colors.accent} />
          ))}
        </G>
        <Path d={`M0 ${sea} Q${SHORE_W * 0.25} ${sea - 5} ${SHORE_W * 0.5} ${sea} T${SHORE_W} ${sea} L${SHORE_W} ${SAND_Y + 6} L0 ${SAND_Y + 6} Z`} fill="url(#sea)" testID="home-shore-sea" />
        <Path d={`M0 ${SAND_Y} Q${SHORE_W * 0.3} ${SAND_Y - 8} ${SHORE_W * 0.6} ${SAND_Y - 2} T${SHORE_W} ${SAND_Y - 4} L${SHORE_W} ${SHORE_H} L0 ${SHORE_H} Z`} fill={sand} />
        {list.map((s, i) => (
          <G key={s.key} transform={`translate(${shellX(i)} ${SAND_Y + 24})`} opacity={s.empty ? 0.45 : 1}>
            <Path d={SHELL} fill={s.met ? SHORE_C.shellMet : SHORE_C.shell} stroke={s.today ? colors.accent : SHORE_C.shellEdge} strokeWidth={s.today ? 2 : 1} />
          </G>
        ))}
      </Svg>
      {list.map((s, i) => {
        const note = s.empty ? t('waterScreen.shore.nothing') : s.met ? t('waterScreen.shore.met', { ml: fmt(s.ml) }) : t('waterScreen.shore.ml', { ml: fmt(s.ml) });
        return (
          <Tappable
            key={s.key}
            label={`${dayName(s.weekday)}, ${note}`}
            hint={t('waterScreen.shore.hint')}
            onPress={() => onOpenDay(s.key)}
            style={[styles.hit, { left: (shellX(i) - 18) * scale, top: (SAND_Y + 6) * scale, width: 36 * scale, height: 36 * scale }]}
            testID={`home-shell-${s.key}`}
          >
            <View />
          </Tappable>
        );
      })}
      <Animated.View pointerEvents="none" style={[styles.crab, { left: (SHORE_W / 2 - 16) * scale, top: (SAND_Y - 12) * scale }, crabStyle]} testID={`home-crab-${mood}`} nativeID={animate ? 'shore-moving' : 'shore-still'}>
        <Svg width={32 * scale} height={22 * scale} viewBox="0 0 32 22">
          <Ellipse cx={16} cy={14} rx={10} ry={7} fill={SHORE_C.crab} />
          <Path d="M6 12 L1 8 M26 12 L31 8 M8 18 L3 21 M24 18 L29 21" stroke={SHORE_C.crab} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={12} cy={5} r={2.5} fill={SHORE_C.eye} />
          <Circle cx={20} cy={5} r={2.5} fill={SHORE_C.eye} />
          <Circle cx={12} cy={5} r={1.2} fill={SHORE_C.pupil} />
          <Circle cx={20} cy={5} r={1.2} fill={SHORE_C.pupil} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** The line the pines stand on, just above high tide. */
const SEA_TOPLINE = 66;

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  hit: { position: 'absolute' },
  crab: { position: 'absolute' },
});
