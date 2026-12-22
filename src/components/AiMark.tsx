import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { C } from '../dln/design/jsPalette';
import { size as sizes } from '../theme/tokens';
import { useMotionEnabled } from '../theme/motion';

// Daily Log Next's AI mark (.ai-mark): a colour ring that turns slowly around a dark circle with a white spark.
// React Native has no conic gradient, so the ring is a soft gradient of the same four colours that turns.
// amSpin: the ring turns in 6 s, in 1.1 s while the AI thinks. amBreath: the spark breathes (scale 0.86 to 1,
// turning 0 to 45°) every 3.2 s, ease-in-out. Both stand still with reduced motion, battery saver, or when `active` is off.
const SPIN_MS = 6000;
const THINK_MS = 1100;
const BREATH_MS = 3200;
const easeInOut = Easing.bezier(0.42, 0, 0.58, 1);

export function AiMark({ size = sizes.tap, thinking = false, active = true }: { size?: number; thinking?: boolean; active?: boolean }) {
  const moving = useMotionEnabled() && active;
  const turn = useSharedValue(0);
  const breath = useSharedValue(0);
  useEffect(() => {
    if (!moving) return;
    turn.set(turn.get() % 360);
    turn.set(withRepeat(withTiming(turn.get() + 360, { duration: thinking ? THINK_MS : SPIN_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [moving, thinking, turn]);
  useEffect(() => {
    if (!moving) return;
    breath.set(0);
    breath.set(withRepeat(withTiming(1, { duration: BREATH_MS / 2, easing: easeInOut }), -1, true));
    return () => cancelAnimation(breath);
  }, [moving, breath]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  // Still, the spark rests at full size and upright, as Daily Log Next draws it with no animation.
  const spark = useAnimatedStyle(() => (moving ? { transform: [{ scale: 0.86 + 0.14 * breath.get() }, { rotate: `${45 * breath.get()}deg` }] } : { transform: [{ scale: 1 }, { rotate: '0deg' }] }), [moving]);
  const core = size - 6;
  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, spin]}>
        <Svg width={size} height={size} viewBox="0 0 44 44">
          <Defs>
            <LinearGradient id="aiRing" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={C.c_7ee0c3} />
              <Stop offset="0.35" stopColor={C.c_6aa8ff} />
              <Stop offset="0.65" stopColor={C.c_c48bff} />
              <Stop offset="1" stopColor={C.c_ffb36b} />
            </LinearGradient>
          </Defs>
          <Circle cx="22" cy="22" r="22" fill="url(#aiRing)" />
        </Svg>
      </Animated.View>
      <View style={[styles.core, { width: core, height: core, borderRadius: core / 2, backgroundColor: C.c_111111 }]}>
        <Animated.View style={spark}>
          <Svg width={core * 0.56} height={core * 0.56} viewBox="0 0 24 24">
            <Path d="M12 1.5c.5 4.9 2.6 7.6 7.5 8.6v.8c-4.9 1-7 3.7-7.5 8.6h-.8c-.5-4.9-2.6-7.6-7.5-8.6v-.8c4.9-1 7-3.7 7.5-8.6z" fill={C.c_ffffff} />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ core: { position: 'absolute', top: 3, left: 3, alignItems: 'center', justifyContent: 'center' } });
