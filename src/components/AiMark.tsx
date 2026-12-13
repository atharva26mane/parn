import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { C } from '../dln/design/jsPalette';
import { size as sizes } from '../theme/tokens';
import { useMotionEnabled } from '../theme/motion';

// Daily Log Next's AI mark (.ai-mark): a colour ring that turns slowly around a dark circle with a white spark.
// React Native has no conic gradient, so the ring is a soft gradient of the same four colours that turns.
const SPIN_MS = 6000;

export function AiMark({ size = sizes.tap }: { size?: number }) {
  const moving = useMotionEnabled();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!moving) return;
    turn.value = withRepeat(withTiming(360, { duration: SPIN_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [moving, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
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
        <Svg width={core * 0.56} height={core * 0.56} viewBox="0 0 24 24">
          <Path d="M12 1.5c.5 4.9 2.6 7.6 7.5 8.6v.8c-4.9 1-7 3.7-7.5 8.6h-.8c-.5-4.9-2.6-7.6-7.5-8.6v-.8c4.9-1 7-3.7 7.5-8.6z" fill={C.c_ffffff} />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ core: { position: 'absolute', top: 3, left: 3, alignItems: 'center', justifyContent: 'center' } });
