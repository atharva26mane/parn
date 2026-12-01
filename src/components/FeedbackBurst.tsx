import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import * as Battery from 'expo-battery';
import * as Haptics from 'expo-haptics';
import { getDb } from '../db/expoDb';
import { getFeedbackEnabled } from '../lib/feedback';
import { useTheme } from '../theme';

async function isStatic(): Promise<boolean> {
  try {
    if (await Battery.isLowPowerModeEnabledAsync()) return true; // battery saver: no animation
  } catch { /* unknown: keep the animation */ }
  try {
    return await AccessibilityInfo.isReduceMotionEnabled();
  } catch {
    return false;
  }
}

/**
 * After any log: a short haptic and a small tick that pops in and fades. Off when the
 * "Animations and haptics" switch is off. In battery saver the tick appears but does not move.
 * `trigger` changes each time something is logged.
 */
export function FeedbackBurst({ userId, trigger }: { userId: string; trigger: number }) {
  const theme = useTheme();
  const [shown, setShown] = useState(false);
  const [scale] = useState(() => new Animated.Value(0.6));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (trigger === 0) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        if (!(await getFeedbackEnabled(await getDb(), userId))) return;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        const still = await isStatic();
        if (cancelled) return;
        setShown(true);
        if (still) {
          scale.setValue(1);
          opacity.setValue(1);
          timer = setTimeout(() => setShown(false), 700);
          return;
        }
        scale.setValue(0.6);
        opacity.setValue(0);
        Animated.sequence([
          Animated.parallel([
            Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
          ]),
          Animated.delay(250),
          Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
        ]).start(() => { if (!cancelled) setShown(false); });
      } catch { /* feedback must never break logging */ }
    })();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [trigger, userId, scale, opacity]);

  if (!shown) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.center}>
      <Animated.View style={[styles.badge, { backgroundColor: theme.colors.primary, opacity, transform: [{ scale }] }]}>
        <Text style={{ color: theme.colors.onPrimary, fontSize: 40, fontWeight: '800' }}>{'\u2713'}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
});
