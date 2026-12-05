import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion, useMotionEnabled, useTheme } from '../../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
type Props = { progress: number; size?: number; stroke?: number; children?: ReactNode; accessibilityLabel: string };
/** Progress ring (0-1). Fills in 700 ms; static when motion is off. Children sit in the middle. */
export function HeroRing({ progress, size = 236, stroke = 16, children, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const clamped = Math.max(0, Math.min(1, progress));
  useEffect(() => { p.set(animate ? withTiming(clamped, { duration: motion.ring, easing: motion.ease }) : clamped); }, [clamped, animate, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.primarySoft} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={colors.primary} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} animatedProps={props} fill="none" />
      </Svg>
      {children}
    </View>
  );
}
