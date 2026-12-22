// The weather layers of the past-day sky (DLN Scene.tsx WxLayers and 01-main.css .wx-*): rain drops (every other one
// for drizzle), snow flakes, a fog veil and a storm flash. They only show for the weather sky's current kind. With
// reduced motion or battery saver the drops and flakes stand still where they are and the flash stays off.
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { dropsFor, flashAt, FLASH, FLASH_S, FOG, loopAt, makeDrops, RAIN, SNOW, snowAt, type Drop } from './sky';
import type { WxKind } from './wx';

type Props = { kind: WxKind | null; width: number; clock: SharedValue<number>; animate: boolean };

/** The same drops every time (seeded), made once. */
const drops = makeDrops();

export const WxLayers = memo(function WxLayers({ kind, width, clock, animate }: Props) {
  if (!kind || kind === 'clear' || kind === 'cloud') return null;
  const rain = dropsFor(kind, drops.rain);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`wx-${kind}`}>
      {rain.map((d, i) => <RainDrop key={i} d={d} width={width} clock={clock} />)}
      {kind === 'snow' ? drops.snow.map((d, i) => <Flake key={i} d={d} width={width} clock={clock} />) : null}
      {kind === 'fog' ? (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" testID="wx-fog">
          <Defs>
            <LinearGradient id="wxFog" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={FOG.top} />
              <Stop offset={1} stopColor={FOG.bottom} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width="100%" height="100%" fill="url(#wxFog)" />
        </Svg>
      ) : null}
      {kind === 'storm' && animate ? <Flash clock={clock} /> : null}
    </View>
  );
});

function RainDrop({ d, width, clock }: { d: Drop; width: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = loopAt(clock.get(), d.dur, d.delay);
    return { transform: [{ translateX: RAIN.drift * p }, { translateY: RAIN.fall * p }, { rotate: `${RAIN.angle}deg` }] };
  });
  return <Animated.View style={[styles.drop, { left: (d.left / 100) * width, top: RAIN.from, width: RAIN.width, height: RAIN.height, backgroundColor: RAIN.bottom }, style]} />;
}

function Flake({ d, width, clock }: { d: Drop; width: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const at = snowAt(loopAt(clock.get(), d.dur, d.delay));
    return { transform: [{ translateX: at.x }, { translateY: at.y }] };
  });
  return <Animated.View style={[styles.drop, { left: (d.left / 100) * width, top: SNOW.from, width: SNOW.size, height: SNOW.size, borderRadius: SNOW.size / 2, backgroundColor: SNOW.color, opacity: SNOW.opacity }, style]} />;
}

function Flash({ clock }: { clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: flashAt(loopAt(clock.get(), FLASH_S)) }));
  return <Animated.View testID="wx-flash" style={[StyleSheet.absoluteFill, { backgroundColor: FLASH }, style]} />;
}

const styles = StyleSheet.create({
  drop: { position: 'absolute' },
});
