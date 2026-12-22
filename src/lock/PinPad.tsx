// Daily Log's lock pad: 4 dots and a round 3 x 4 number pad on the dark lock screen.
// Each key vibrates and shrinks a little; a wrong PIN shakes the dots (with reduced motion: no move, only the message).
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Glyph, KitText, Tappable } from '../components/kit';
import { useTheme, type Palette } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { PIN_LENGTH } from '../logic/pinLock';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;
const KEY = 64;
const DOT = 14;
/** Where the dots go on a wrong PIN (translateX in dp, --sp-2 each way). */
export const SHAKE = [-8, 8, -8, 8, 0] as const;

type Props = { value: string; onChange: (next: string) => void; disabled?: boolean; shake: number; paper: keyof Palette };

export function PinPad({ value, onChange, disabled, shake, paper }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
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
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[styles.dot, { borderColor: colors[paper], backgroundColor: i < value.length ? colors[paper] : 'transparent', borderRadius: radius.pill }]} />
        ))}
      </Animated.View>
      <View style={styles.pad}>
        {KEYS.map((k, i) => k === '' ? <View key={`gap-${i}`} style={styles.gap} importantForAccessibility="no" /> : (
          <Tappable
            key={k}
            testID={`pin-key-${k}`}
            label={k === 'del' ? t('lock.delete') : k}
            onPress={() => press(k)}
            disabled={disabled || (k === 'del' && !value)}
            hapticKind="tick"
            style={[styles.key, { borderRadius: radius.pill, borderColor: colors.line }]}
            pressedStyle={{ backgroundColor: colors.accent }}
          >
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: colors[paper], borderRadius: radius.pill }]} />
            {k === 'del' ? <Glyph name="caret-left" size={size.iconMd} color={colors[paper]} weight="fill" /> : <KitText size="title" role="displayBold" tone={paper}>{k}</KitText>}
          </Tappable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 32 },
  dots: { flexDirection: 'row', gap: 20 },
  dot: { width: DOT, height: DOT, borderWidth: 2 },
  pad: { width: KEY * 3 + 16 * 2, flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center' },
  key: { width: KEY, height: KEY, alignItems: 'center', justifyContent: 'center', borderWidth: 1, overflow: 'hidden' },
  // The empty place left of 0 keeps the grid; it has no border, so it does not look like a key.
  gap: { width: KEY, height: KEY },
  fill: { opacity: 0.12 },
});
