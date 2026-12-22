// Daily Log Next's lock pad (r4-lock .lk-dots and .lk-pad): 4 round dots that fill with the accent colour, and a
// 3 x 4 pad of pill keys on the surface colour with a soft shadow, filling the 320 px column, 12 apart.
// Each key vibrates and shrinks a little; a wrong PIN shakes the dots (with reduced motion: no move, only the message).
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable } from '../components/kit';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { PIN_LENGTH } from '../logic/pinLock';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
/** --sp-4: each dot, and the space between them. */
const DOT = 16;
/** Daily Log Next's key height (min-height 64px). */
const KEY_H = 64;
/** The pad dims while a wait runs (.lk-wait). */
const WAIT_OPACITY = 0.45;
/** Where the dots go on a wrong PIN (translateX in dp, --sp-2 each way). */
export const SHAKE = [-8, 8, -8, 8, 0] as const;

type Props = { value: string; onChange: (next: string) => void; disabled?: boolean; /** A wait after wrong tries: the pad dims. */ waiting?: boolean; shake: number };

/** Daily Log Next's delete key: a backspace outline with an x (its own svg). */
function Backspace({ color }: { color: string }) {
  return (
    <Svg width={size.iconMd} height={size.iconMd} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M21 5H9l-6 7 6 7h12z" />
      <Path d="M13 9l4 6M17 9l-4 6" />
    </Svg>
  );
}

export function PinPad({ value, onChange, disabled, waiting, shake }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const animate = useMotionEnabled();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shake || !animate) return;
    // Daily Log Next's r4-shake: -8, 8, -8, 8, 0 over --dur-slow (380 ms), each fifth eased with --ease-out.
    const step = (to: number) => withTiming(to, { duration: motion.slow / SHAKE.length, easing: motion.ease });
    x.set(withSequence(...SHAKE.map(step)));
  }, [animate, shake, x]);
  const dotsStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const press = (k: (typeof KEYS)[number]) => onChange(k === 'del' ? value.slice(0, -1) : (value + k).slice(0, PIN_LENGTH));

  return (
    <View style={styles.wrap}>
      <Animated.View accessible accessibilityLabel={t('lock.dots', { n: value.length, total: PIN_LENGTH })} style={[styles.dots, dotsStyle]}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => {
          const on = i < value.length;
          return <View key={i} style={[styles.dot, { borderRadius: radius.pill }, on ? [styles.on, { backgroundColor: colors.accent }] : { borderWidth: size.focus, borderColor: colors.text3 }]} />;
        })}
      </Animated.View>
      <View style={[styles.pad, waiting ? styles.wait : null]}>
        {KEYS.map((k, i) => k === '' ? <View key={`gap-${i}`} style={styles.cell} importantForAccessibility="no" /> : (
          <View key={k} style={styles.cell}>
            <Tappable
              testID={`pin-key-${k}`}
              label={k === 'del' ? t('lock.delete') : k}
              onPress={() => press(k)}
              disabled={disabled || (k === 'del' && !value)}
              hapticKind="tick"
              style={[styles.key, { borderRadius: radius.pill, backgroundColor: colors.surface }, theme.shadow(1)]}
              pressedStyle={{ backgroundColor: colors.surfacePress }}
            >
              {k === 'del' ? <Backspace color={colors.text} /> : <KitText size="title" role="displayBold">{k}</KitText>}
            </Tappable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', alignItems: 'center', gap: 16 },
  dots: { flexDirection: 'row', gap: DOT, height: DOT },
  dot: { width: DOT, height: DOT },
  on: { transform: [{ scale: 1.1 }] },
  // Three columns 12 apart: each cell takes a third of the width less its share of the two gaps.
  pad: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 12 },
  cell: { width: '30%', flexGrow: 1 },
  key: { minHeight: KEY_H, alignItems: 'center', justifyContent: 'center' },
  wait: { opacity: WAIT_OPACITY },
});
