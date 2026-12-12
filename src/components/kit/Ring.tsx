import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme, type Palette } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A goal ring that fills from 0 to pct (0 to 1). A met goal is shown by a full ring and a check, never by colour alone. */
export function Ring({ pct, size = 120, stroke = 12, color = 'accent', track = 'surfaceAlt', label, children }: { pct: number; size?: number; stroke?: number; color?: keyof Palette; track?: keyof Palette; label?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  const animate = useMotionEnabled();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const target = Math.max(0, Math.min(1, pct));
  const progress = useSharedValue(animate ? 0 : target);
  useEffect(() => { progress.value = animate ? withTiming(target, { duration: motion.ring, easing: motion.ease }) : target; }, [animate, progress, target]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
  return (
    <View accessible={!!label} accessibilityRole={label ? 'progressbar' : undefined} accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors[track]} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={colors[color]} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={animatedProps} />
      </Svg>
      {children}
    </View>
  );
}
